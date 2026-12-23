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
    expect(pickLabel({ season: '2024', round: 3, value: 3000, expected: 1500 }, '2026')).toBe('steal');
    expect(pickLabel({ season: '2024', round: 3, value: 90, expected: 40 }, '2026')).toBe('hit');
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

import { draftAlternatives, faAlternatives, flips, tradeDelta, pointsSince } from '../lib/whatIfRosters';
describe('what could have been', () => {
  const wr = [
    { season: '2025', week: 1, roster: 1, players: ['a', 'x'], starters: ['a'], pp: { a: 10, x: 30 } },
    { season: '2025', week: 1, roster: 2, players: ['b'], starters: ['b'], pp: { b: 25 } },
    { season: '2025', week: 2, roster: 1, players: ['a'], starters: ['a'], pp: { a: 12 } },
    { season: '2025', week: 2, roster: 2, players: ['b', 'x'], starters: ['b', 'x'], pp: { b: 20, x: 18 } },
  ];
  const draft = (id: string, pickNo: number, pid: string, to: number) => ({ id, kind: 'draft', season: '2025', leg: 0, ts: 1, legs: [{ asset: `player:${pid}`, from: null, to }], draft: { round: 1, pickNo, slot: pickNo, pick: `pick:2025:1:${to}` } });
  it('only counts players drafted later as available, and skips picks that were already the best left', () => {
    const ev = [draft('d1', 1, 'a', 1), draft('d2', 2, 'b', 2), draft('d3', 3, 'x', 2)] as never[];
    const val: Record<string, number> = { a: 50, b: 80, x: 40 };
    const r = draftAlternatives(ev, wr, (e: { legs: { to: number }[] }) => e.legs[0].to === 1, (p) => val[p] ?? null);
    expect(r[0].alt?.pid).toBe('b');
    const r2 = draftAlternatives(ev, wr, (e: { id: string }) => e.id === 'd2', (p) => val[p] ?? null);
    expect(r2[0].alt).toBeNull();
  });
  it('points only come from weeks the player was on some GLDL roster', () => {
    expect(pointsSince(wr, 'x', '2025', 1)).toEqual({ total: 48, weeks: 2 });
    expect(pointsSince(wr, 'x', '2025', 2)).toEqual({ total: 18, weeks: 1 });
  });
  it('free-agent alternatives must be added by another team within the window', () => {
    const add = (id: string, ts: number, pid: string, to: number) => ({ id, kind: 'free_agent', season: '2025', leg: 1, ts, legs: [{ asset: `player:${pid}`, from: null, to }] });
    const day = 86400000, t0 = 1.7e12;
    const ev = [add('m', t0, 'a', 1), add('o1', t0 + 3 * day, 'b', 2), add('o2', t0 + 30 * day, 'x', 2)] as never[];
    const r = faAlternatives(ev, wr, (e: { id: string }) => e.id === 'm');
    expect(r[0].alt?.pid).toBe('b');
  });
  it('undoing a trade credits the given player only in weeks he started elsewhere, and flips results', () => {
    const e = { id: 't', kind: 'trade', season: '2025', leg: 2, ts: 1, legs: [{ asset: 'player:x', from: 1, to: 2 }] } as never;
    const d = tradeDelta(e, 1, wr);
    expect(d.get('2025:2')).toBe(18);
    const f = flips([{ season: '2025', weeks: [2], me: 12, opp: 20, playoff: false }], d);
    expect(f[0]).toMatchObject({ before: 'L', after: 'W' });
  });
});

import { buildRecap } from '../lib/recapStory';
describe('weekly recap', () => {
  const side = (rosterId: number, points: number) => ({ rosterId, key: `k${rosterId}`, people: [`p${rosterId}`] as never, teamName: `T${rosterId}`, points });
  const g = (id: string, a: number, ap: number, b: number, bp: number) => ({ id, season: '2026', weeks: [5], type: 'regular' as const, a: side(a, ap), b: side(b, bp), winner: ap > bp ? 'a' as const : 'b' as const, final: true });
  const games = [g('2026-1', 1, 150.4, 2, 150.1), g('2026-2', 3, 90, 4, 160)];
  const raw = [
    { roster_id: 1, matchup_id: 1, points: 150.4, starters: ['q1'], starters_points: [150.4], players: ['q1', 'b1'], players_points: { q1: 150.4, b1: 1 } },
    { roster_id: 2, matchup_id: 1, points: 150.1, starters: ['q2'], starters_points: [150.1], players: ['q2', 'b2'], players_points: { q2: 150.1, b2: 155 } },
    { roster_id: 3, matchup_id: 2, points: 90, starters: ['q3'], starters_points: [90], players: ['q3'], players_points: { q3: 90 } },
    { roster_id: 4, matchup_id: 2, points: 160, starters: ['q4'], starters_points: [160], players: ['q4'], players_points: { q4: 160 } },
  ];
  const players = { q1: { player_id: 'q1', position: 'QB' }, q2: { player_id: 'q2', position: 'QB' }, b1: { player_id: 'b1', position: 'QB' }, b2: { player_id: 'b2', position: 'QB' }, q3: { player_id: 'q3', position: 'QB' }, q4: { player_id: 'q4', position: 'QB' } } as never;
  const r = buildRecap({ season: '2026', week: 5, games, raw, prior: {}, slots: ['QB', 'BN'], players, teams: [], rank: () => null, record: () => '1–0', label: (rid) => `Team ${rid}`, allTimeHigh: 200 })!;
  it('leads with the decimal finish and flags the bench decision that cost a win', () => {
    expect(r.headline).toMatch(/Team 1/);
    expect(r.dek).toBe('150.4–150.1.'); // just enough decimals to separate the scores
    expect(r.costly).toHaveLength(1);
    expect(r.costly[0]).toMatchObject({ rid: 2 });
    expect(r.stories.find((s) => s.game.id === '2026-1')!.tags).toContain('Costly bench');
    expect(r.perfect).toEqual(expect.arrayContaining([1, 3, 4]));
  });
  it('the game of the week is the close one, not the blowout', () => {
    expect(r.gotw?.game.id).toBe('2026-1');
  });
});

import { factLine, impactFor, severity } from '../lib/newsImpact';
describe('news: facts vs impact', () => {
  const P = {
    a: { player_id: 'a', full_name: 'Alpha Back', position: 'RB', team: 'DET', injury_status: 'Out', injury_body_part: 'Ankle', depth_chart_order: 1 },
    b: { player_id: 'b', full_name: 'Bravo Back', position: 'RB', team: 'DET', depth_chart_order: 2 },
    c: { player_id: 'c', full_name: 'Charlie Back', position: 'RB', team: 'DET', depth_chart_order: 3 },
    d: { player_id: 'd', full_name: 'Delta Depth', position: 'RB', team: 'GB' },
    e: { player_id: 'e', full_name: 'Echo Quiet', position: 'WR', team: 'GB' },
  } as never;
  const owned = new Map([['a', { label: 'Kyle', rid: 7 }], ['d', { label: 'Kyle', rid: 7 }], ['b', { label: 'Alex', rid: 1 }]]);
  const val: Record<string, number> = { a: 90, b: 40, c: 20, d: 10 };
  it('suppresses empty updates and writes real ones', () => {
    expect(factLine((P as Record<string, never>).e, 'Echo Quiet')).toBeNull();
    expect(factLine((P as Record<string, never>).a, 'Alpha Back')).toBe('Alpha Back listed Out (Ankle)');
    expect(severity((P as Record<string, never>).a)).toBe('out');
  });
  it('names the owner, the bench fallback, and the unowned teammate as a waiver angle', () => {
    const imp = impactFor('a', P, owned, (p) => val[p] ?? 0, new Set(['a']));
    expect(imp.owner?.label).toBe('Kyle');
    expect(imp.ownerStarter).toBe(true);
    expect(imp.replacements.map((r) => r.pid)).toEqual(['d']);
    expect(imp.teammates.map((t) => t.pid)).toEqual(['b', 'c']);
    expect(imp.teammates.find((t) => t.pid === 'c')?.owner).toBeUndefined();
    expect(imp.summary).toMatch(/likely starter/);
  });
});

import { scheduleSwap, medianResults, allPlay, standFrom, flipGame, withOptimal } from '../lib/whatifPlus';
describe('What If scenarios', () => {
  // week 1: a 100 b 90, c 80 d 70 · week 2: a 60 c 95, b 85 d 50
  const games = [
    { week: 1, a: 'a', b: 'b', aPts: 100, bPts: 90 }, { week: 1, a: 'c', b: 'd', aPts: 80, bPts: 70 },
    { week: 2, a: 'a', b: 'c', aPts: 60, bPts: 95 }, { week: 2, a: 'b', b: 'd', aPts: 85, bPts: 50 },
  ];
  const keys = ['a', 'b', 'c', 'd'];
  it('schedule swap: diagonal is reality, and facing yourself becomes facing the schedule owner', () => {
    const g = scheduleSwap(games, keys);
    expect(g.get('a')!.get('a')).toEqual({ w: 1, l: 1, t: 0 });
    // a with d's schedule: wk1 vs c (100>80) W, wk2 vs b (60<85) L
    expect(g.get('a')!.get('d')).toEqual({ w: 1, l: 1, t: 0 });
    // d with a's schedule: wk1 vs b (70<90) L, wk2 vs c (50<95) L
    expect(g.get('d')!.get('a')).toEqual({ w: 0, l: 2, t: 0 });
  });
  it('median adds one result a week; all-play counts every opponent', () => {
    expect(medianResults(games).get('a')).toEqual({ w: 1, l: 1 });
    expect(allPlay(games).get('d')).toEqual({ w: 0, l: 6, t: 0 });
    expect(allPlay(games).get('b')).toEqual({ w: 4, l: 2, t: 0 });
  });
  it('flipping a game swaps only the result, never the points', () => {
    const f = flipGame(games, 1, 'a');
    const s = standFrom(keys, f, new Map(), 'top4', false);
    expect(s.st.get('b')!.wins).toBe(2);
    expect(s.st.get('a')!.pf).toBe(160);
  });
  it('optimal lineups replace only the chosen team and keep missing weeks real', () => {
    const o = withOptimal(games, new Map([['1|b', 120]]), 'b');
    expect(o[0].bPts).toBe(120); expect(o[3].aPts).toBe(85);
  });
});

import { packageValue } from '../pages/TradeLab';
describe('trade builder packages', () => {
  it('a pile of smaller assets is worth less than its raw sum', () => {
    expect(packageValue([100])).toBe(100);
    expect(packageValue([50, 50])).toBeLessThan(100);
    expect(packageValue([])).toBe(0);
  });
});

import { closeGames, closeRecord, core, deadWeight, weeklyMvps, gradeClasses, windowLabel } from '../lib/seasonStories';
describe('Around the League stories', () => {
  const side = (rosterId: number, points: number) => ({ rosterId, key: `k${rosterId}`, people: [`p${rosterId}`] as never, teamName: `T${rosterId}`, points });
  const g = (id: string, w: number, a: number, ap: number, b: number, bp: number) => ({ id, season: '2026', weeks: [w], type: 'regular' as const, a: side(a, ap), b: side(b, bp), winner: (ap > bp ? 'a' : 'b') as 'a' | 'b', final: true });
  const games = [g('1', 6, 3, 143.0, 7, 142.55), g('2', 7, 3, 110, 7, 100), g('3', 8, 7, 120, 3, 115.5), g('4', 9, 1, 100, 2, 99.99)];
  const wr = [
    { season: '2026', week: 6, roster: 7, players: ['a', 'b', 'c'], starters: ['a', 'b'], pp: { a: 30, b: 2, c: 40 } },
    { season: '2026', week: 7, roster: 7, players: ['a', 'b'], starters: ['a', 'b'], pp: { a: 20, b: 3 } },
    { season: '2026', week: 8, roster: 7, players: ['a', 'b'], starters: ['a', 'b'], pp: { a: 10, b: 25 } },
    { season: '2026', week: 9, roster: 7, players: ['a', 'b'], starters: ['a', 'b'], pp: { a: 22, b: 1 } },
    { season: '2026', week: 6, roster: 3, players: ['x'], starters: ['x'], pp: { x: 15 } },
  ];
  const c = { season: '2026', games, wr, regWeeks: 14, pos: (p: string) => (p === 'b' ? 'WR' : 'RB') };
  it('143.00 vs 142.55 is a 0.45 margin; exactly 10.00 is not close; league close wins equal close losses', () => {
    const cl = closeGames(c);
    expect(cl.find((x) => x.g.id === '1')!.margin).toBe(0.45);
    expect(cl[0].margin).toBe(0.01);
    expect(cl.some((x) => x.g.id === '2')).toBe(false);
    const k = closeRecord(cl, 7); expect(k).toMatchObject({ w: 1, l: 1 });
    expect(k.toughestLoss!.margin).toBe(0.45);
    const all = [1, 2, 3, 7].map((r) => closeRecord(cl, r));
    expect(all.reduce((s, x) => s + x.w, 0)).toBe(all.reduce((s, x) => s + x.l, 0));
  });
  it('core shares come from starts only (bench 40 ignored)', () => {
    const r = core([{ pid: 'a', week: 6, pts: 30, pos: 'RB' }, { pid: 'b', week: 6, pts: 2, pos: 'WR' }]);
    expect(r.total).toBe(32); expect(r.top1).toBeCloseTo(30 / 32);
  });
  it('dead weight needs four starts; weekly MVPs credit the top starter and the result', () => {
    const d = deadWeight(c, 7);
    expect(d.raw[0].pid).toBe('b'); expect(d.raw[0].starts).toBe(4);
    const m = weeklyMvps(c, 7);
    expect(m.rows.find((r) => r.week === 8)!.leaders).toEqual(['b']);
    expect(m.most!.pid).toBe('a'); expect(m.most!.weeks).toBe(3);
  });
  it('class grades need three picks and never force an F', () => {
    const pk = (to: number, s: number) => ({ to, surplus: s } as never);
    const gr = gradeClasses([pk(1, 10), pk(1, 12), pk(1, 8), pk(2, -5), pk(2, -3), pk(2, -4), pk(3, 50)]);
    expect(gr.find((x) => x.rid === 3)!.grade).toBeNull();
    expect(gr.find((x) => x.rid === 1)!.grade).not.toBe('F');
  });
  it('window labels', () => {
    expect(windowLabel(1, 2, 25)).toBe('Built to Last'); expect(windowLabel(2, 8, 29)).toBe('Win Now');
    expect(windowLabel(8, 2, 24)).toBe('On the Rise'); expect(windowLabel(9, 9, 27)).toBe('Rebuild'); expect(windowLabel(5, 5, 27)).toBe('Retool');
  });
});

import { draftClass, startsFor as startsFor9, leagueMvps as leagueMvps9 } from '../lib/seasonStories';
describe('Around the League on a full synthetic season', () => {
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const seasons = ['2024', '2025', '2026'];
  const wr: never[] = [] as never[]; const games: never[] = [] as never[]; const events: never[] = [] as never[];
  for (const s of seasons) for (let r = 1; r <= 10; r++) {
    const roster = Array.from({ length: 18 }, (_, k) => `${s}-${r}-${k}`);
    for (let w = 1; w <= 14; w++) {
      const pp: Record<string, number> = {}; roster.forEach((p) => { pp[p] = Math.round(rnd() * 3000) / 100; });
      (wr as unknown[]).push({ season: s, week: w, roster: r, players: roster, starters: roster.slice(0, 10), pp });
    }
    roster.slice(0, 4).forEach((p, k) => (events as unknown[]).push({ id: `d${s}${r}${k}`, kind: 'draft', season: s, leg: 0, ts: 0, legs: [{ asset: `player:${p}`, from: null, to: r }], draft: { round: k + 1, pickNo: k * 10 + r, slot: r, pick: 'x' } }));
  }
  for (let w = 1; w <= 14; w++) for (let m = 0; m < 5; m++) {
    const a = m * 2 + 1, b = m * 2 + 2; const sum = (r: number) => (wr as { season: string; week: number; roster: number; starters: string[]; pp: Record<string, number> }[]).filter((x) => x.season === '2026' && x.week === w && x.roster === r)[0];
    const pa = Object.entries(sum(a).pp).filter(([p]) => sum(a).starters.includes(p)).reduce((t, [, v]) => t + v, 0), pb = Object.entries(sum(b).pp).filter(([p]) => sum(b).starters.includes(p)).reduce((t, [, v]) => t + v, 0);
    (games as unknown[]).push({ id: `2026-w${w}-${m}`, season: '2026', weeks: [w], type: 'regular', a: { rosterId: a, people: [], points: Math.round(pa * 100) / 100 }, b: { rosterId: b, people: [], points: Math.round(pb * 100) / 100 }, winner: 'a', final: true });
  }
  const c = { season: '2026', games, wr, regWeeks: 14, pos: (p: string) => ['QB', 'RB', 'WR', 'TE', 'K'][Number(p.split('-')[2]) % 5] };
  it('invariants hold across ten teams', () => {
    const cl = closeGames(c);
    const recs = Array.from({ length: 10 }, (_, i) => closeRecord(cl, i + 1));
    expect(recs.reduce((s, x) => s + x.w, 0)).toBe(recs.reduce((s, x) => s + x.l, 0));
    expect(cl.every((x) => x.margin < 10)).toBe(true);
    for (let r = 1; r <= 10; r++) {
      const co = core(startsFor9(c, r)); expect(co.top1!).toBeLessThanOrEqual(co.top3!); expect(co.top5!).toBeLessThanOrEqual(1);
      expect(weeklyMvps(c, r).rows).toHaveLength(14);
      expect(deadWeight(c, r).raw.every((x) => x.starts >= 4 && x.pos !== 'K')).toBe(true);
    }
    expect(leagueMvps9(c)).toHaveLength(14);
  });
  it('draft classes use earlier GLDL drafts for expected points and grade every 4-pick class', () => {
    const d = draftClass(c, events, 14);
    expect(d.basis).toBe('expected'); expect(d.seasonsBack).toBe(2); expect(d.rows).toHaveLength(40);
    const g = gradeClasses(d.rows); expect(g.every((x) => x.grade)).toBe(true);
    expect(new Set(d.rows.map((r) => r.finish)).size).toBe(40);
  });
});

import { itemLines } from '../lib/tradeStats';
describe('trade breakdown: what each side got out of each item', () => {
  const st = (season: string, leg: number, ts: number) => ({ season, leg, ts });
  const ev = (id: string, ts: number) => ({ id, kind: 'trade' as const, season: '2025', leg: 6, ts, legs: [] });
  const wr = [1, 2, 3, 4].map((w) => ({ season: '2025', week: w + 5, roster: 1, players: ['p1', 'p2', 'p9'], starters: ['p1', 'p2', 'p9'], pp: { p1: 10, p2: 5, p9: 7 } }));
  it('credits a pick through the drafted player, follows flips, and lists what is still held', () => {
    const held = { asset: 'player:p1', holder: 1, since: st('2025', 6, 1), outcome: { kind: 'held' as const }, sharedWith: 0 };
    const drafted = { asset: 'pick:2025:1:3', holder: 1, since: st('2025', 6, 1), outcome: { kind: 'drafted' as const, event: ev('d', 0), player: { asset: 'player:p9', holder: 1, since: st('2025', 6, 2), outcome: { kind: 'held' as const }, sharedWith: 0 } }, sharedWith: 0 };
    const flipped = { asset: 'player:p2', holder: 1, since: st('2025', 6, 1), outcome: { kind: 'traded' as const, event: { ...ev('t2', 3), leg: 8 }, packageOut: ['player:p2'], received: [{ asset: 'player:p5', holder: 1, since: st('2025', 8, 3), outcome: { kind: 'held' as const }, sharedWith: 0 }] }, sharedWith: 0 };
    const lines = itemLines({ roster: 1, received: [held, drafted, flipped] as never }, wr as never);
    expect(lines[0]).toMatchObject({ fate: 'held', stillHeld: ['player:p1'] });
    expect(lines[0].started).toBeGreaterThan(0);
    expect(lines[1].became).toBe('player:p9');
    expect(lines[2]).toMatchObject({ fate: 'traded', flippedFor: ['player:p5'], stillHeld: ['player:p5'] });
  });
});

import { packageValue as pkgV } from '../pages/TradeLab';
describe('trade calculator package math', () => {
  it('four depth players do not add up to a star; a fair 2-for-1 stays close', () => {
    expect(pkgV([2000, 2000, 2000, 2000], 8000)).toBeLessThan(8000);
    const two = pkgV([5000, 4500], 7000), one = pkgV([7000], 7000);
    expect(Math.abs(two - one) / one).toBeLessThan(0.25);
    expect(pkgV([], 5000)).toBe(0);
  });
});

import { normalize as normalize9 } from '../lib/moves';
describe('2022 startup draft and 2026 supplemental draft', () => {
  it('labels them correctly', () => {
    const ev = normalize9([
      { season: '2022', transactions: [], drafts: [
        { draft: { draft_id: '850040544435503104', season: '2022', start_time: 1, settings: { rounds: 15 }, slot_to_roster_id: { 1: 1 } } as never, picks: [{ pick_no: 1, round: 1, draft_slot: 1, roster_id: 1, player_id: 'p1' } as never] },
        { draft: { draft_id: '850048519787102208', season: '2022', start_time: 2, settings: { rounds: 6 }, slot_to_roster_id: { 1: 1 } } as never, picks: [{ pick_no: 1, round: 1, draft_slot: 1, roster_id: 1, player_id: 'p9' } as never] },
      ] },
      { season: '2026', transactions: [
        { transaction_id: 's1', type: 'commissioner', status: 'complete', created: 1771559632802, leg: 1, adds: { p2: 5 }, drops: null } as never,
        { transaction_id: 'c1', type: 'commissioner', status: 'complete', created: 1788700590054, leg: 1, adds: { p3: 3 }, drops: { p3: 6 } } as never,
      ], drafts: [] },
    ]);
    expect(ev.find((e) => e.id.startsWith('draft-850040544435503104'))!.kind).toBe('import'); // July startup
    expect(ev.find((e) => e.id.startsWith('draft-850048519787102208'))!.kind).toBe('draft'); // Aug rookie draft stays
    expect(ev.find((e) => e.id === 's1')!.kind).toBe('supplemental');
    expect(ev.find((e) => e.id === 'c1')!.kind).toBe('commissioner');
  });
});

import { sumLines, weekDay } from '../pages/RebuildValues';
describe('rebuilt values helpers', () => {
  it('adds weekly lines into season-to-date and dates each week', () => {
    const s = sumLines([[{ player_id: 'a', stats: { gp: 1, pts: 10 } }], [{ player_id: 'a', stats: { gp: 1, pts: 5 } }, { player_id: 'b', stats: { gp: 1 } }]] as never);
    expect(s.find((x) => x.player_id === 'a')!.stats).toEqual({ gp: 2, pts: 15 });
    expect(weekDay('2024', 1)).toBe('2024-09-10'); // first Thursday Sep 5, 2024 → Tuesday after
  });
});

describe('position limits ignore IR slots', () => {
  it('6 QBs with 2 on IR is within the 5-QB limit', () => {
    const players = Object.fromEntries(['q1', 'q2', 'q3', 'q4', 'q5', 'q6'].map((id) => [id, { player_id: id, position: 'QB', injury_status: 'Out' }])) as never;
    const a = auditRoster({ roster_id: 1, players: ['q1', 'q2', 'q3', 'q4', 'q5', 'q6'], reserve: ['q5', 'q6'], taxi: [] } as never, players);
    expect(a.pos.QB.active).toBe(4);
    expect(a.issues.filter((x) => x.includes('QBs'))).toEqual([]);
    const b = auditRoster({ roster_id: 1, players: ['q1', 'q2', 'q3', 'q4', 'q5', 'q6'], reserve: [], taxi: [] } as never, players);
    expect(b.issues.some((x) => x.includes('6 QBs'))).toBe(true);
  });
});

import { vsScore, margin } from '../lib/format';
describe('number display (whole-number default)', () => {
  it('adds only the decimals needed to separate scores', () => {
    expect(vsScore(121.3, 98.7)).toBe('121');
    expect(vsScore(150.4, 150.1)).toBe('150.4');
    expect(vsScore(150.44, 150.41)).toBe('150.44');
    expect(margin(0.45)).toBe('0.45');
    expect(margin(12.6)).toBe('13');
  });
});

import { byeMap } from '../lib/byes';
describe('bye weeks', () => {
  it('a team with no game in a week that has games is on bye', () => {
    const g = (week: number, home: string, away: string) => ({ week, home, away, status: 'complete', date: '', game_id: `${week}${home}` });
    const m = byeMap([g(1, 'DET', 'GB'), g(1, 'CHI', 'MIN'), g(2, 'DET', 'CHI'), g(2, 'GB', 'MIN') ].concat([g(3, 'DET', 'MIN')]) as never);
    expect([...m.get('GB')!]).toEqual([3]);
    expect(m.get('DET')!.size).toBe(0);
  });
});

describe('live win chance narrows as players finish (Dec 20 report)', () => {
  it('a team with nobody left that trails by a lot is eliminated, not 3%', () => {
    const o = gameOdds({ id: 'j', people: ['john-baird'] as never, points: 140.68, proj: 140.68 }, { id: 'c', people: ['colin-brushwyler'] as never, points: 193.73, proj: 205.40 }, 'live');
    expect(o.j.pct).toBe(0); expect(o.j.outcome).toBe('eliminated');
    expect(o.c.pct).toBe(1); expect(o.c.outcome).toBe('clinched');
  });
  it('needing 55 from one defense is under 1%, not 5%', () => {
    const o = gameOdds({ id: 'jt', people: ['jake-taylor'] as never, points: 78.8, proj: 92.62 }, { id: 'cj', people: ['curtis-elliot'] as never, points: 133.47, proj: 151.51 }, 'live');
    expect(o.jt.pct!).toBeLessThan(0.01); expect(o.jt.outcome).toBeNull();
  });
  it('a close game with players left stays undecided', () => {
    const o = gameOdds({ id: 'a', people: ['kyle-gaunder'] as never, points: 100, proj: 100 }, { id: 'b', people: ['ryan-gaunder'] as never, points: 95, proj: 112 }, 'live');
    expect(o.a.outcome).toBeNull(); expect(o.a.pct!).toBeGreaterThan(0.05); expect(o.a.pct!).toBeLessThan(0.95);
  });
  it('at kickoff it matches the old 25-point spread', () => {
    const o = gameOdds({ id: 'a', people: ['kyle-gaunder'] as never, points: 0, proj: 140 }, { id: 'b', people: ['ryan-gaunder'] as never, points: 0, proj: 140 }, 'live');
    expect(o.a.pct!).toBeCloseTo(0.5, 5);
  });
});

import { num as numFmt } from '../lib/format';
describe('margins never read as zero (2026 Wk 6 John Baird vs Kyle Gaunder: 0.45)', () => {
  it('shows a sub-point margin with two decimals in whole-number mode', () => {
    expect(numFmt(0.45)).toBe('0.45');
    expect(numFmt(-0.3)).toBe('-0.30');
    expect(numFmt(0)).toBe('0');
    expect(numFmt(12.4)).toBe('12');
  });
});

import { normalize } from '../lib/moves';
describe('2026 expansion roster cuts', () => {
  it('drop-only moves before the supplemental draft are league-required cuts, not manager moves', () => {
    const tx = (id: string, type: string, ts: number, adds: Record<string, number> | null, drops: Record<string, number> | null) => ({ transaction_id: id, type, status: 'complete', created: ts, status_updated: ts, leg: 1, adds, drops, draft_picks: [] });
    const ev = normalize([{ season: '2026', drafts: [], transactions: [
      tx('cut', 'commissioner', Date.UTC(2026, 0, 15), null, { p1: 3 }),
      tx('fa', 'free_agent', Date.UTC(2026, 0, 16), { p2: 3 }, { p3: 3 }),
      tx('later', 'free_agent', Date.UTC(2026, 8, 1), null, { p4: 3 }),
    ] } as never]);
    expect(ev.find((e) => e.id === 'cut')!.kind).toBe('expansion_cut');
    expect(ev.find((e) => e.id === 'fa')!.kind).toBe('free_agent');
    expect(ev.find((e) => e.id === 'later')!.kind).toBe('free_agent');
  });
});

import { splitOffseasonCuts, type MoveEvent } from '../lib/moves';
describe('2026 offseason: keeper cutdown first, then expansion cuts (Kyle, Dec 22)', () => {
  const cut = (id: string, day: number, n: number, rid = 3): MoveEvent => ({ id, kind: 'expansion_cut', sourceType: 'commissioner', season: '2026', leg: 1, ts: Date.UTC(2026, 0, day), legs: Array.from({ length: n }, (_, i) => ({ asset: `player:${id}${i}`, from: rid, to: null })) });
  it('cuts down to 20 are ordinary releases; cuts below 20 are the league-required ones', () => {
    const ev = splitOffseasonCuts([cut('a', 5, 3), cut('b', 6, 2), cut('c', 10, 2)], new Map([[3, 23]]));
    expect(ev.map((e) => e.kind)).toEqual(['commissioner', 'expansion_cut', 'expansion_cut']);
  });
  it('one move that crosses 20 is labeled as both', () => {
    expect(splitOffseasonCuts([cut('a', 5, 5)], new Map([[3, 23]]))[0].kind).toBe('offseason_cut');
  });
  it('a roster with no known starting size keeps the expansion label', () => {
    expect(splitOffseasonCuts([cut('a', 5, 3, 7)], new Map([[3, 23]]))[0].kind).toBe('expansion_cut');
  });
  it('adds before a cut count toward the roster size', () => {
    const add: MoveEvent = { id: 'fa', kind: 'free_agent', season: '2026', leg: 1, ts: Date.UTC(2026, 0, 4), legs: [{ asset: 'player:x', from: null, to: 3 }] };
    expect(splitOffseasonCuts([add, cut('a', 5, 1)], new Map([[3, 20]]))[1].kind).toBe('commissioner');
  });
});
