import { describe, it, expect } from 'vitest';
import { generateDivisional, validateDivisional, teamBreakdown, mulberry32, spacingErrors } from '../lib/schedule';
import { seasonAnalytics, optimalLineup } from '../lib/analytics';
import { proveStatus, simulate, scenario, type OTeam, type Played, type Remaining } from '../lib/odds';
import { replay, makeSchedule, distribution, type WTeam } from '../lib/whatif';
import { normalize, tradeTree, flatten, production, type TreeCtx } from '../lib/moves';
import WEEKS from '../data/snapshot/weeks2026.json';
import type { Game } from '../lib/model';
import type { STransaction } from '../lib/sleeper';

const D1 = ['K', 'L', 'A', 'C', 'J'], D2 = ['CR', 'R', 'KK', 'F', 'JT']; // 2026 seed order

describe('C2 schedule generator', () => {
  it('generates valid 14-week schedules for many seeds (70 games, 5 per week, 8/2/4, spacing ≥ 3, Rivalry Week)', () => {
    for (let s = 1; s <= 40; s++) {
      const sch = generateDivisional(D1, D2, mulberry32(s));
      expect(sch).not.toBeNull();
      expect(validateDivisional(sch!, D1, D2)).toEqual([]);
      for (const b of teamBreakdown(sch!, D1, D2)) expect([b.division, b.rivalry, b.other]).toEqual([8, 2, 4]);
    }
  });
  it('pairs all five matching seeds in Week 1', () => {
    const sch = generateDivisional(D1, D2, mulberry32(7))!;
    const w1 = sch[0].map(([a, b]) => [a, b].sort().join('-')).sort();
    expect(w1).toEqual(D1.map((t, i) => [t, D2[i]].sort().join('-')).sort());
  });
  it('respects a stricter spacing interpretation when configured', () => {
    const sch = generateDivisional(D1, D2, mulberry32(3), { minGap: 4 });
    expect(sch && spacingErrors(sch, { minGap: 4 })).toEqual([]);
  });
  it('rerolls give different schedules', () => {
    const a = JSON.stringify(generateDivisional(D1, D2, mulberry32(1))), b = JSON.stringify(generateDivisional(D1, D2, mulberry32(2)));
    expect(a).not.toBe(b);
  });
  it('validator reports problems in the real 2026 schedule format (played before C2 took effect)', () => {
    const map: Record<number, string> = { 7: 'K', 8: 'L', 1: 'A', 5: 'C', 3: 'J', 10: 'CR', 2: 'R', 4: 'KK', 9: 'F', 6: 'JT' };
    const W = WEEKS as Record<string, { roster_id: number; matchup_id: number }[]>;
    const sch = Object.keys(W).sort((a, b) => +a - +b).map((w) => { const by: Record<number, string[]> = {}; W[w].forEach((m) => (by[m.matchup_id] ??= []).push(map[m.roster_id])); return Object.values(by).map((p) => [p[0], p[1]] as [string, string]); });
    const errs = validateDivisional(sch, D1, D2, { minGap: 3 }, false);
    expect(sch).toHaveLength(14);
    expect(sch.every((w) => w.length === 5)).toBe(true);
    // Structure check only: one game per team per week holds in real data
    expect(errs.filter((e) => e.includes('not playing exactly once'))).toEqual([]);
  });
});

const G = (week: number, a: string, ap: number, b: string, bp: number): Game => ({ id: `${week}${a}${b}`, season: '2026', weeks: [week], type: 'regular', final: true, winner: ap > bp ? 'a' : 'b',
  a: { rosterId: 0, key: a, people: [a], teamName: a, points: ap }, b: { rosterId: 0, key: b, people: [b], teamName: b, points: bp } });

describe('analytics', () => {
  const games = [G(1, 'w', 100, 'x', 90), G(1, 'y', 80, 'z', 70), G(2, 'w', 60, 'y', 50), G(2, 'x', 120, 'z', 110)];
  const a = seasonAnalytics(games, ['w', 'x', 'y', 'z'], [{ a: 'w', b: 'z' }]);
  const get = (k: string) => a.find((t) => t.key === k)!;
  it('computes all-play records and expected wins', () => {
    expect([get('w').allPlayW, get('w').allPlayL]).toEqual([4, 2]); // wk1 beats all 3; wk2 60 beats only y
    // vs. the league median: wk1 100 > 85 (win), wk2 60 < 85 (loss)
    expect([get('w').medW, get('w').medL]).toEqual([1, 1]);
    // expected wins are all-play (league decision, Dec 2026): wk1 beat 3 of 3, wk2 beat 1 of 3 → 1.33
    expect(get('w').expectedWins).toBeCloseTo(4 / 3);
    expect(get('w').luck).toBeCloseTo(2 - 4 / 3);
    expect(get('z').allPlayW).toBe(2); // wk2 110 beats 60 and 50
  });
  it('remaining schedule strength uses opponents’ points per game', () => {
    expect(get('w').remainingSos).toBeCloseTo(90);
    expect(get('x').remainingSos).toBeNull();
  });
  it('optimal lineup respects slots and flex nesting', () => {
    const players = [
      { id: 'q1', positions: ['QB'], points: 30 }, { id: 'q2', positions: ['QB'], points: 25 },
      { id: 'r1', positions: ['RB'], points: 20 }, { id: 'r2', positions: ['RB'], points: 18 }, { id: 'w1', positions: ['WR'], points: 22 },
      { id: 't1', positions: ['TE'], points: 5 }, { id: 'k', positions: ['K'], points: 9 }, { id: 'd', positions: ['DEF'], points: 7 },
    ];
    const r = optimalLineup(players, ['QB', 'RB', 'WR', 'TE', 'FLEX', 'SUPER_FLEX', 'K', 'DEF', 'BN']);
    expect(r.total).toBe(30 + 20 + 22 + 5 + 18 + 25 + 9 + 7);
    expect(r.nested).toBe(true);
    expect(r.lineup.find((l) => l.slot === 'SUPER_FLEX')?.id).toBe('q2');
  });
});

describe('playoff odds and proofs', () => {
  const T = (key: string, div: number, ppg = 100): OTeam => ({ key, div, ppg, sd: 20 });
  const teams = [T('a', 1), T('b', 1), T('c', 1), T('d', 1), T('e', 1), T('f', 2), T('g', 2), T('h', 2), T('i', 2), T('j', 2)];
  // a 3-0, e 0-3 in div 1 with one game each left
  const played: Played[] = [
    { a: 'a', b: 'e', aPts: 1, bPts: 0 }, { a: 'a', b: 'd', aPts: 1, bPts: 0 }, { a: 'a', b: 'c', aPts: 1, bPts: 0 },
    { a: 'b', b: 'e', aPts: 1, bPts: 0 }, { a: 'c', b: 'e', aPts: 1, bPts: 0 }, { a: 'b', b: 'd', aPts: 1, bPts: 0 },
  ];
  const remaining: Remaining[] = [{ a: 'a', b: 'b', week: 14 }, { a: 'd', b: 'e', week: 14 }, { a: 'f', b: 'g', week: 14 }];
  it('only proves what holds in every outcome', () => {
    const p = proveStatus(teams, played, remaining);
    expect(p.get('a')).toBe('clinched'); // if b wins, both 3-1 and b owns head-to-head: no bye guaranteed
    expect(p.get('c')).toBe('clinched'); // d can reach 1-2 at best, below c's 1-1
    expect(p.get('e')).toBe('eliminated');
    expect(p.get('f')).toBe('alive');
  });
  it('simulations are reproducible and bounded', () => {
    const r1 = simulate(teams, played, remaining, 500, 1), r2 = simulate(teams, played, remaining, 500, 1);
    expect(r1).toEqual(r2);
    r1.forEach((x) => { expect(x.playoff).toBeGreaterThanOrEqual(0); expect(x.playoff).toBeLessThanOrEqual(1); });
    const sumPlayoff = r1.reduce((s, x) => s + x.playoff, 0);
    expect(sumPlayoff).toBeCloseTo(6, 5); // exactly six qualify every run
  });
  it('scenario picks change seeds and report unresolved games', () => {
    const s = scenario(teams, played, remaining, { '14:a:b': 'b' });
    expect(s.unresolved).toBe(2);
  });
});

describe('What If', () => {
  const teams: WTeam[] = [...D1.map((k, i) => ({ key: k, div: 1, seedOrder: i })), ...D2.map((k, i) => ({ key: k, div: 2, seedOrder: i }))];
  const scores = new Map(teams.map((t, i) => [t.key, new Map(Array.from({ length: 14 }, (_, w) => [w + 1, 100 + i * 3 + w] as [number, number]))]));
  it('keeps every manager’s actual weekly scores and only changes opponents', () => {
    const s = makeSchedule(teams, 14, 5)!;
    const r = replay(teams, scores, s, 14);
    for (const t of teams) expect(r.st.get(t.key)!.pf).toBe([...scores.get(t.key)!.values()].reduce((a, b) => a + b, 0));
    const totalW = [...r.st.values()].reduce((a, t) => a + t.wins, 0);
    expect(totalW).toBe(70);
  });
  it('uses completed weeks only', () => {
    const r = replay(teams, scores, makeSchedule(teams, 14, 9)!, 6);
    expect([...r.st.values()].reduce((a, t) => a + t.wins + t.losses + t.ties, 0)).toBe(60);
  });
  it('distribution runs many schedules', () => {
    const d = distribution(teams, scores, 14, 30, 3, 14);
    expect(d.runs).toBe(30);
    expect(d.rows.find((r) => r.key === 'JT')!.playoffPct).toBeGreaterThan(0.5); // highest scorer
  });
});

describe('trade tree (isolated test data)', () => {
  const tx = (id: string, ts: number, type: STransaction['type'], adds: Record<string, number> | null, drops: Record<string, number> | null, picks: STransaction['draft_picks'] = [], leg = 3): STransaction =>
    ({ transaction_id: id, type, status: 'complete', created: ts, status_updated: ts, leg, roster_ids: [], adds, drops, draft_picks: picks });
  const events = normalize([
    { season: '2026', drafts: [], transactions: [
      // T1: roster 1 sends player P1 to roster 2 for roster 2's 2027 1st
      tx('T1', 100, 'trade', { P1: 2 }, { P1: 1 }, [{ season: '2027', round: 1, roster_id: 2, previous_owner_id: 2, owner_id: 1 }]),
      // T3: three-team: roster 2 sends P1 to 3; roster 3 sends P5 to 1; roster 1 sends P9 to 2
      tx('T3', 300, 'trade', { P1: 3, P5: 1, P9: 2 }, { P1: 2, P5: 3, P9: 1 }),
      tx('D1', 400, 'free_agent', null, { P1: 3 }),
    ] },
    { season: '2027', transactions: [], drafts: [{ draft: { draft_id: 'd27', season: '2027', type: 'linear', status: 'complete', start_time: 50, slot_to_roster_id: { '4': 2 } }, picks: [{ player_id: 'R1', picked_by: 'u1', roster_id: 1, round: 1, draft_slot: 4, pick_no: 4 }] }] },
    { season: '2027', drafts: [], transactions: [tx('T4', 900, 'trade', { R1: 3, X: 1 }, { R1: 1, X: 3 }, [], 2)] },
  ]);
  const ctx: TreeCtx = { events, completedDrafts: new Set(['2027']) };
  const t = tradeTree(ctx, 'T1')!;
  it('follows a pick into the drafted player and that player into a later trade', () => {
    const side1 = t.sides.find((s) => s.roster === 1)!;
    const pick = side1.received[0];
    expect(pick.asset).toBe('pick:2027:1:2');
    expect(pick.outcome.kind).toBe('drafted');
    const player = pick.outcome.kind === 'drafted' ? pick.outcome.player : null;
    expect(player?.asset).toBe('player:R1');
    expect(player?.outcome.kind).toBe('traded');
    if (player?.outcome.kind === 'traded') expect(player.outcome.received.map((n) => n.asset)).toEqual(['player:X']);
  });
  it('follows a player through a multi-team package and to a terminal drop', () => {
    const side2 = t.sides.find((s) => s.roster === 2)!;
    const p1 = side2.received[0];
    expect(p1.outcome.kind).toBe('traded');
    if (p1.outcome.kind === 'traded') {
      expect(p1.outcome.received.map((n) => n.asset)).toEqual(['player:P9']); // roster 2 got P9 in the three-team deal
      expect(p1.outcome.packageOut).toEqual(['player:P1']);
    }
    expect(flatten(p1).length).toBe(2);
  });
  it('marks future picks held and completed-draft gaps unknown', () => {
    const ctx2: TreeCtx = { events: normalize([{ season: '2026', drafts: [], transactions: [tx('T9', 1, 'trade', null, null, [{ season: '2028', round: 2, roster_id: 5, previous_owner_id: 5, owner_id: 6 }, { season: '2027', round: 3, roster_id: 6, previous_owner_id: 6, owner_id: 5 }])] }]), completedDrafts: new Set(['2027']) };
    const tt = tradeTree(ctx2, 'T9')!;
    expect(tt.sides.find((s) => s.roster === 6)!.received[0].outcome.kind).toBe('held');
    expect(tt.sides.find((s) => s.roster === 5)!.received[0].outcome.kind).toBe('unknown');
  });
  it('separates production from points started', () => {
    const wr = [{ season: '2026', week: 4, roster: 2, players: ['P1'], starters: ['P1'], pp: { P1: 20 } }, { season: '2026', week: 5, roster: 2, players: ['P1'], starters: [], pp: { P1: 12 } }];
    expect(production(wr, 'P1', 2, { season: '2026', leg: 3, ts: 0 })).toMatchObject({ total: 32, started: 20, weeks: 2, startedWeeks: 1 });
  });
});
