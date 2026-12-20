// Regression tests for failures reported on Dec 19, 2026.
import { describe, expect, it } from 'vitest';
import { gameOdds, ownerLabel, roundedPair } from '../lib/matchodds';

describe('matchup card probabilities stay with their team', () => {
  const kyle = { id: '5', people: ['kyle-gaunder'], points: 40, proj: 130 };
  const alex = { id: '1', people: ['alex-warman'], points: 55, proj: 110 };
  it('gives the favourite the higher number whichever side it is on', () => {
    const ab = gameOdds(kyle, alex, 'live'), ba = gameOdds(alex, kyle, 'live');
    expect(ab['5'].pct).toBeGreaterThan(0.5);
    expect(ba['5'].pct).toBeCloseTo(ab['5'].pct!, 10);
    expect(ba['1'].pct).toBeCloseTo(ab['1'].pct!, 10);
    expect(ab['5'].pct! + ab['1'].pct!).toBeCloseTo(1, 10);
  });
  it('follows a lead change in projections', () => {
    expect(gameOdds({ ...kyle, proj: 100 }, alex, 'live')['1'].pct).toBeGreaterThan(0.5);
  });
  it('is even for equal projections and rounds to 100 total', () => {
    const o = gameOdds({ ...kyle, proj: 100 }, { ...alex, proj: 100 }, 'live');
    expect(o['5'].pct).toBeCloseTo(0.5, 5);
    expect(roundedPair(0.645)).toEqual([65, 35]);
    expect(roundedPair(0.5)[0] + roundedPair(0.5)[1]).toBe(100);
  });
  it('reports unavailable instead of guessing when projections are missing', () => {
    const o = gameOdds({ ...kyle, proj: undefined }, alex, 'scheduled');
    expect(o['5'].pct).toBeNull(); expect(o['1'].pct).toBeNull();
  });
  it('shows the actual result once final, including ties', () => {
    const f = gameOdds(kyle, alex, 'final', '1');
    expect(f['1'].outcome).toBe('won'); expect(f['5'].outcome).toBe('lost');
    const t = gameOdds({ ...kyle, points: 90 }, { ...alex, points: 90 }, 'final', 'tie');
    expect(t['5'].outcome).toBe('tied'); expect(t['1'].outcome).toBe('tied');
  });
  it('labels shared owners and same first names clearly', () => {
    expect(ownerLabel(['curtis-elliot', 'josiah-goff'])).toBe('Curtis & Josiah');
    expect(ownerLabel(['kyle-gaunder'], ['kyle-krager'])).toBe('Kyle G.');
    expect(ownerLabel(['kyle-krager'], ['alex-warman'])).toBe('Kyle');
  });
});

import { auditRoster, crossRosterDuplicates } from '../lib/rosterAudit';
describe('roster audit (Alex "6 of 5 QBs")', () => {
  const P = (pos: string, inj?: string) => ({ player_id: '', position: pos, injury_status: inj ?? null });
  const players: Record<string, never> = { q1: P('QB'), q2: P('QB'), q3: P('QB'), q4: P('QB'), q5: P('QB', 'Out'), q6: P('QB'), w1: P('WR') } as never;
  it('counts each player once and keeps taxi QBs out of the D1 count', () => {
    const a = auditRoster({ roster_id: 1, owner_id: 'x', players: ['q1', 'q2', 'q3', 'q4', 'q5', 'q6', 'w1'], reserve: ['q5'], taxi: ['q6'] } as never, players);
    expect(a.pos.QB.total).toBe(6);
    expect(a.pos.QB.active + a.pos.QB.ir).toBe(5);
    expect(a.pos.QB.taxi).toBe(1);
    expect(a.issues.filter((x) => x.includes('QBs'))).toHaveLength(0);
    expect(a.active).toBe(5);
  });
  it('flags a real overage and duplicate listings', () => {
    const a = auditRoster({ roster_id: 1, owner_id: 'x', players: ['q1', 'q2', 'q3', 'q4', 'q5', 'q6', 'q6'], reserve: [], taxi: [] } as never, players);
    expect(a.issues.some((x) => x.includes('6 QBs'))).toBe(true);
    expect(a.duplicates).toEqual(['q6']);
    expect(crossRosterDuplicates([{ roster_id: 1, players: ['q1'] }, { roster_id: 2, players: ['q1', 'w1'] }] as never)).toEqual([{ id: 'q1', rosters: [1, 2] }]);
  });
});

import { buildPicks, exactOdds } from '../lib/lottery';
describe('traded lottery picks get base entries only', () => {
  const np = [{ team: 'a', roster: 1 }, { team: 'b', roster: 2 }, { team: 'c', roster: 3 }, { team: 'd', roster: 4 }];
  it('drops a bonus the original team would have earned, for display, odds and draws alike', () => {
    // team a finished 7th in the Toilet Bowl (+2) but traded its pick
    const { picks } = buildPicks('2027', np, { a: 7, b: 8, c: 9, d: 10 }, (r) => ({ team: r === 1 ? 'z' : String(r), traded: r === 1 }));
    expect(picks[0]).toMatchObject({ base: 11, bonus: 0, entries: 11, traded: true, current_team: 'z' });
    expect(picks[1]).toMatchObject({ base: 12, bonus: 1, entries: 13 });
    const odds = exactOdds(picks);
    expect(odds[picks[0].pick_id][0]).toBeCloseTo(11 / (11 + 13 + 13 + 14));
  });
  it('the acquiring owner earns nothing for it even when bonuses are still pending', () => {
    const { picks, flags } = buildPicks('2027', np, {}, (r) => ({ team: r === 2 ? 'z' : String(r), traded: r === 2 }));
    expect(picks[1]).toMatchObject({ bonus: 0, entries: 12, bonusKnown: true });
    expect(flags).toHaveLength(3);
  });
});

import { isRookie, rookieSeason } from '../lib/rookie';
import { leaders } from '../lib/ties';
describe('rookie eligibility by NFL season (Geno Smith regression)', () => {
  const geno = { player_id: '1', full_name: 'Geno Smith', years_exp: 13 };
  const rookie = { player_id: '2', full_name: 'First Year', years_exp: 0 };
  it('a veteran drafted in a GLDL draft is not a rookie', () => {
    expect(isRookie(geno, '2026', '2026')).toBe(false);
    expect(rookieSeason(geno, '2026')).toBe(2013);
  });
  it('a first-year player is a rookie only in his debut season', () => {
    expect(isRookie(rookie, '2026', '2026')).toBe(true);
    expect(isRookie(rookie, '2027', '2026')).toBe(false);
    expect(isRookie({ ...rookie, years_exp: 1 }, '2026', '2027')).toBe(true);
  });
  it('prefers Sleeper’s recorded rookie year and treats unknowns as not rookies', () => {
    expect(isRookie({ player_id: '3', years_exp: 5, metadata: { rookie_year: '2024' } }, '2024', '2026')).toBe(true);
    expect(isRookie({ player_id: 'DET' }, '2026', '2026')).toBe(false);
  });
});
describe('award ties', () => {
  it('returns every tied leader to the hundredth', () => {
    expect(leaders([{ n: 'a', v: 10.001 }, { n: 'b', v: 10.004 }, { n: 'c', v: 9 }], (x) => x.v).map((x) => x.n)).toEqual(['a', 'b']);
    expect(leaders([], (x: number) => x)).toEqual([]);
  });
});

import { scoreRecords, gamesInRange } from '../lib/scoreRecords';
import { wasteByOwners } from '../pages/Usage';
import type { Game } from '../lib/model';
const side = (rosterId: number, people: string[], points: number) => ({ rosterId, key: String(rosterId), people: people as never, teamName: `T${rosterId}`, points });
const game = (id: string, week: number, a: ReturnType<typeof side>, b: ReturnType<typeof side>, season = '2026'): Game =>
  ({ id, season, weeks: [week], type: 'regular', a, b, winner: a.points > b.points ? 'a' : a.points < b.points ? 'b' : 'tie', final: true });
describe('score records at full precision (2026 Kyle close game)', () => {
  const games = [
    game('w6', 6, side(3, ['john-baird'], 143.0), side(7, ['kyle-gaunder'], 142.55)),
    game('w2', 2, side(1, ['alex-warman'], 120.4), side(2, ['ryan-gaunder'], 119.5)),
    game('w3', 3, side(4, ['kyle-krager'], 101.1), side(5, ['colin-brushwyler'], 100.0)),
    game('w4', 4, side(6, ['jake-taylor'], 160.0), side(8, ['lucas-meyer'], 90.0)),
  ];
  it('ranks the 0.45 game closest and labels winner and loser', () => {
    const closest = scoreRecords(games).find((c) => c.key === 'closest')!;
    expect(closest.rows[0].game.id).toBe('w6');
    expect(closest.rows[0].value).toContain('0.45');
    expect(closest.rows[0].first.rosterId).toBe(3);
    expect(closest.rows[0].firstRole).toMatch(/win/i);
    expect(closest.rows[0].second.rosterId).toBe(7);
    expect(closest.rows[0].secondRole).toMatch(/los/i);
    expect(closest.rows.length).toBeGreaterThanOrEqual(4);
  });
  it('week cutoffs and owner filters combine', () => {
    const regs = () => 14;
    expect(gamesInRange(games, { range: 'first7', season: '2026', owner: 'kyle-gaunder' }, regs).map((g) => g.id)).toEqual(['w6']);
    expect(gamesInRange(games, { range: 'custom', season: '2026', from: 2, to: 3 }, regs).map((g) => g.id).sort()).toEqual(['w2', 'w3']);
    expect(gamesInRange(games, { range: 'week', season: '2026', week: 5 }, regs)).toEqual([]);
  });
});
describe('co-owned teams count once', () => {
  it('Curtis & Josiah share one row and their points are not doubled', () => {
    const rows = [
      { people: ['curtis-elliot', 'josiah-goff'], bench: 10, missed: 2, shouldStart: 1, startedZero: 0, counted: 100 },
      { people: ['josiah-goff', 'curtis-elliot'], bench: 5, missed: 0, shouldStart: 0, startedZero: 1, counted: 50 },
      { people: ['kyle-gaunder'], bench: 1, missed: 0, shouldStart: 0, startedZero: 0, counted: 80 },
    ];
    const out = wasteByOwners(rows as never);
    expect(out).toHaveLength(2);
    const shared = out.find((x) => x.people.length === 2)!;
    expect(shared.counted).toBe(150);
    expect(out.reduce((t, x) => t + x.counted, 0)).toBe(230);
  });
});

import { maxPoints } from '../lib/standingsExtra';
describe('Max PF / Max PA (section 21)', () => {
  const players = { q1: { player_id: 'q1', position: 'QB' }, q2: { player_id: 'q2', position: 'QB' }, r1: { player_id: 'r1', position: 'RB' }, r2: { player_id: 'r2', position: 'RB' } } as never;
  const slots = ['QB', 'RB', 'BN'];
  const raw = {
    1: [
      { roster_id: 1, matchup_id: 1, points: 15, starters: ['q1', 'r1'], players: ['q1', 'r1', 'r2'], players_points: { q1: 10, r1: 5, r2: 12 } },
      { roster_id: 2, matchup_id: 1, points: 20, starters: ['q2'], players: ['q2'], players_points: { q2: 20 } },
    ],
    2: [{ roster_id: 1, matchup_id: 1, points: 9 }, { roster_id: 2, matchup_id: 1, points: 8 }],
  } as never;
  it('Max PA is the opponent’s best legal lineup, bench counts only non-starters, missing weeks skip', () => {
    const m = maxPoints(raw, [1, 2], slots, players);
    expect(m.get(1)).toMatchObject({ maxPf: 22, maxPa: 20, bench: 12, weeks: 1, missingWeeks: [2] });
    expect(m.get(2)).toMatchObject({ maxPf: 20, maxPa: 22, bench: 0 });
  });
});

import { roundWeeks } from '../lib/model';
describe('2025 championship run audit (Sleeper league 1221856925944123392)', () => {
  // Scores copied from Sleeper matchups weeks 14–17 on 2026-12-19. Roster 7 = Kyle Gaunder, 2 = Ryan, 4 = Krager, 1 = Alex.
  const wk: Record<number, Record<number, number>> = {
    14: { 1: 150.70, 2: 177.14, 4: 141.10, 7: 150.78 }, 15: { 1: 197.60, 2: 192.62, 4: 165.76, 7: 225.98 },
    16: { 1: 205.34, 2: 124.54, 4: 184.30, 7: 189.58 }, 17: { 1: 175.54, 2: 108.36, 4: 121.18, 7: 209.56 },
  };
  const L = { settings: { playoff_week_start: 14, playoff_round_type: 2 } } as never;
  const tot = (rid: number, ws: number[]) => Math.round(ws.reduce((s, w) => s + wk[w][rid], 0) * 100) / 100;
  it('2025 used two-week rounds: semifinals weeks 14–15, final weeks 16–17', () => {
    expect(roundWeeks(L, 1, 2)).toEqual([14, 15]);
    expect(roundWeeks(L, 2, 2)).toEqual([16, 17]);
  });
  it('Kyle beat Krager in the semifinal and Ryan 399.14–232.90 in the final, matching the history PDF', () => {
    expect(tot(7, [14, 15])).toBe(376.76); expect(tot(4, [14, 15])).toBe(306.86);
    expect(tot(2, [14, 15])).toBe(369.76); expect(tot(1, [14, 15])).toBe(348.3);
    expect(tot(7, [16, 17])).toBe(399.14); expect(tot(2, [16, 17])).toBe(232.9);
    expect(tot(1, [16, 17])).toBe(380.88); expect(tot(4, [16, 17])).toBe(305.48);
  });
});

import { sideReturns, returnGap } from '../lib/tradeStats';
describe('trade returns never double count', () => {
  const stamp = { season: '2026', week: 1, ts: 1 };
  const wr = [
    { season: '2026', week: 2, roster: 1, players: ['p1'], starters: ['p1'], pp: { p1: 10 } },
    { season: '2026', week: 3, roster: 1, players: ['p1'], starters: [], pp: { p1: 4 } },
    { season: '2026', week: 2, roster: 2, players: ['p9'], starters: ['p9'], pp: { p9: 7 } },
  ];
  const node = (asset: string, holder: number) => ({ asset, holder, since: stamp, outcome: { kind: 'held' } as never, sharedWith: 0 });
  const tt = { sides: [
    { roster: 1, received: [node('player:p1', 1), node('player:p1', 1)], gave: ['player:p9'] },
    { roster: 2, received: [node('player:p9', 2), node('pick:2027:1:1', 2)], gave: ['player:p1'] },
  ] };
  it('the same node listed twice counts once; picks are pending, not points', () => {
    const r = sideReturns(tt as never, wr);
    expect(r[0]).toMatchObject({ started: 10, total: 14 });
    expect(r[1]).toMatchObject({ started: 7, pending: 1 });
    expect(returnGap(r)).toBe(3);
  });
});

import { pickLabel } from '../lib/draftGrades';
describe('draft labels', () => {
  it('steal, hit, bust and too early follow the published definitions', () => {
    expect(pickLabel({ season: '2024', round: 3, value: 90, expected: 40 }, '2026')).toBe('steal');
    expect(pickLabel({ season: '2024', round: 3, value: 45, expected: 40 }, '2026')).toBe('hit');
    expect(pickLabel({ season: '2024', round: 1, value: 20, expected: 100 }, '2026')).toBe('bust');
    expect(pickLabel({ season: '2024', round: 4, value: 5, expected: 30 }, '2026')).toBe('miss');
    expect(pickLabel({ season: '2026', round: 1, value: 0, expected: 100 }, '2026')).toBe('early');
  });
});

import { tallyRule } from '../pages/TestArea';
import { expectedOpponents } from '../lib/expectedOpponents';
describe('test-area vote rules (A4)', () => {
  it('six of ten passes, five fails; a 5–5 options ballot needs a coin flip', () => {
    const v = (p: number, f: number) => [...Array(p).fill('pass'), ...Array(f).fill('fail')];
    expect(tallyRule(v(6, 4), 'passfail').result).toBe('Passes');
    expect(tallyRule(v(5, 5), 'passfail').result).toBe('Fails');
    expect(tallyRule([...Array(5).fill('a'), ...Array(5).fill('b')], 'options').needsFlip).toBe(true);
  });
});
describe('expected opponents (C2–C3)', () => {
  it('every team gets 14 games: 4 division x2, same-seed rival x2, 4 others x1', () => {
    const rows = expectedOpponents(['a1', 'a2', 'a3', 'a4', 'a5'], ['b1', 'b2', 'b3', 'b4', 'b5']);
    expect(rows).toHaveLength(10);
    for (const r of rows) { expect(r.games).toBe(14); expect(r.divisionOpps).toHaveLength(4); expect(r.others).toHaveLength(4); expect(r.others).not.toContain(r.rival); }
    expect(rows.find((r) => r.team === 'a2')!.rival).toBe('b2');
  });
});

import { fmtLong, fromEtInput, toEtInput, fmtLongET } from '../lib/time';
describe('readable dates in Eastern time (dates editor)', () => {
  it('writes out the full date and round-trips through the picker in ET', () => {
    const iso = fromEtInput('2027-02-14T18:00');
    expect(fmtLong(new Date(iso))).toBe('Sunday, February 14, 2027 at 6:00 PM ET');
    expect(toEtInput(iso)).toBe('2027-02-14T18:00');
    expect(toEtInput(fromEtInput('2027-07-04T20:30'))).toBe('2027-07-04T20:30'); // daylight time
    expect(fmtLongET('2027-08-01', null)).toBe('Sunday, August 1, 2027 (no time)');
  });
});
