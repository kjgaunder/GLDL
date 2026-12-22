import { describe, it, expect } from 'vitest';
import { teamSeasons, strength, titleRuns, rings, streakOf } from '../lib/seasonTeams';
import { buildStints, stashes, journey } from '../lib/stints';
import { churn, styles } from '../lib/churn';
import { carryRows, withoutPlayer, benchFor } from '../lib/carry';
import { ctxFor, field, flipped, ifReversed, swapDivisions, eliminatedBefore } from '../lib/replay';
import { damage } from '../lib/damage';
import type { Game, SeasonData } from '../lib/model';
import type { MoveEvent, WeekRoster } from '../lib/moves';
import type { SMatchup } from '../lib/sleeper';

const side = (r: number, pts: number) => ({ rosterId: r, key: `k${r}`, people: [`p${r}`], teamName: `T${r}`, points: pts });
const G = (season: string, w: number, a: number, ap: number, b: number, bp: number, type: Game['type'] = 'regular', label?: string): Game => ({ id: `${season}-${w}-${a}-${b}`, season, weeks: [w], type, label, a: side(a, ap), b: side(b, bp), winner: ap > bp ? 'a' : bp > ap ? 'b' : 'tie', final: true });
const SD = (season: string, n: number, extra: Record<string, unknown> = {}): SeasonData => ({ season, leagueId: 'L', league: { season, status: 'complete', settings: { playoff_week_start: 4, playoff_teams: 4 }, roster_positions: ['QB', 'RB', 'BN'], ...extra } as never, users: [], rosters: [], fetchedAt: 0, stale: false, teams: Array.from({ length: n }, (_, i) => ({ key: `k${i + 1}`, rosterId: i + 1, people: [`p${i + 1}`], teamName: `T${i + 1}`, division: i < n / 2 ? 1 : 2, season, wins: 0, losses: 0, ties: 0, pf: 0, pa: 0 })) as never });

describe('season teams, graveyard and title runs', () => {
  const sd = SD('2024', 4);
  const games = [G('2024', 1, 1, 150, 2, 100), G('2024', 1, 3, 120, 4, 90), G('2024', 2, 1, 140, 3, 110), G('2024', 2, 2, 130, 4, 80), G('2024', 3, 1, 160, 4, 70), G('2024', 3, 2, 100, 3, 105),
    G('2024', 4, 1, 100, 4, 120, 'playoff', 'Semifinal'), G('2024', 4, 3, 120, 2, 110, 'playoff', 'Semifinal'), G('2024', 5, 4, 130, 3, 125, 'playoff', 'Championship')];
  const raw = { '2024': { raw: { 5: [{ roster_id: 4, matchup_id: 1, points: 130, starters: ['qb4', 'rb4'], players_points: { qb4: 80, rb4: 50 } }, { roster_id: 3, matchup_id: 1, points: 125, starters: ['qb3', 'rb3'], players_points: { qb3: 70, rb3: 55 } }] } as Record<number, SMatchup[]> } };
  const ts = teamSeasons([sd], games, raw, () => ['QB']);
  it('records, finishes and the elimination game', () => {
    const t1 = ts.find((t) => t.key === 'k1')!;
    expect([t1.w, t1.l]).toEqual([3, 0]); expect(t1.finish).toBe('semifinal'); expect(t1.elim?.label).toBe('Semifinal'); expect(t1.allPlay).toBe(1);
    expect(ts.find((t) => t.key === 'k4')!.finish).toBe('champion'); expect(ts.find((t) => t.key === 'k3')!.finish).toBe('runnerup');
    expect(t1.maxPf).toBeNull(); // no rosters in the data: missing, not 0
  });
  it('rates the best non-champion highest', () => {
    const S = strength(ts);
    expect(S.get(ts.find((t) => t.key === 'k1')!)!.score).toBeGreaterThan(S.get(ts.find((t) => t.key === 'k4')!)!.score);
  });
  it('title runs and rings', () => {
    const r = titleRuns(games, raw);
    expect(r[0].champ.key).toBe('k4'); expect(r[0].starters[0]).toEqual({ pid: 'qb4', pts: 80 });
    const rg = rings(r); expect(rg.find((x) => x.pid === 'qb4')!.titles.length).toBe(1); expect(rg.find((x) => x.pid === 'qb3')).toBeUndefined();
    expect(streakOf(['2022', '2023', '2025'])).toBe(2);
  });
});

describe('stints, stashes, journeys and churn', () => {
  const W = (week: number, roster: number, players: string[], starters: string[], pp: Record<string, number> = {}): WeekRoster => ({ season: '2025', week, roster, players, starters, pp });
  const wr = [W(1, 1, ['a', 's'], ['a']), W(2, 1, ['a', 's'], ['a']), W(3, 1, ['a', 's'], ['a']), W(4, 1, ['a', 's'], ['a']), W(5, 1, ['a', 's'], ['s'], { s: 20 }), W(6, 1, ['a'], ['a']), W(6, 2, ['s'], ['s'], { s: 15 })];
  const ev: MoveEvent[] = [{ id: 'e1', kind: 'free_agent', season: '2025', leg: 1, ts: 1, legs: [{ asset: 'player:s', from: null, to: 1 }] }, { id: 'e2', kind: 'trade', season: '2025', leg: 6, ts: 2, legs: [{ asset: 'player:s', from: 1, to: 2 }] }];
  const st = buildStints(wr, ev);
  it('builds stints with the moves around them', () => {
    const s1 = st.find((s) => s.pid === 's' && s.roster === 1)!;
    expect(s1.weeks).toBe(5); expect(s1.wait).toBe(4); expect(s1.firstStart).toEqual({ season: '2025', week: 5 }); expect(s1.acq?.id).toBe('e1'); expect(s1.left?.id).toBe('e2');
    expect(st.find((s) => s.pid === 's' && s.roster === 2)!.current).toBe(true);
  });
  it('finds stashes (not startup players)', () => {
    expect(stashes(st, 4).map((s) => s.pid)).toEqual(['s']);
    expect(stashes(st, 5)).toEqual([]);
  });
  it('journeys and churn', () => {
    const j = journey('s', st, ev, (r) => `p${r}`);
    expect([j.franchises, j.trades, j.fas]).toEqual([2, 1, 1]);
    const c = churn('2025', (_s, r) => r === 1, ev, wr, st);
    expect([c.adds, c.trades, c.unique]).toEqual([1, 1, 2]);
    expect(styles([{ who: 'p1', c }, { who: 'p2', c: { ...c, trades: 0, adds: 0 } }]).get('p1')!.map((x) => x.style)).toContain('Active trader');
  });
});

describe('carry index', () => {
  const sd = SD('2025', 2);
  const g = G('2025', 1, 1, 100, 2, 90);
  const m1: SMatchup = { roster_id: 1, matchup_id: 1, points: 100, starters: ['q', 'r'], players: ['q', 'r', 'b'], players_points: { q: 60, r: 40, b: 25 } };
  const raw = { '2025': { raw: { 1: [m1, { roster_id: 2, matchup_id: 1, points: 90, starters: ['x', 'y'], players: ['x', 'y'], players_points: { x: 50, y: 40 } }] } } };
  const posOf = (p: string) => (['q', 'x'].includes(p) ? ['QB'] : ['RB']);
  it('replaces with the best legal bench player', () => {
    expect(benchFor(m1, 'RB', posOf)).toEqual({ pts: 25, who: 'b' });
    expect(benchFor(m1, 'QB', posOf).who).toBeNull();
  });
  it('rows and remove-a-player', () => {
    const rows = carryRows([g], raw, () => sd.league.roster_positions ?? [], posOf, 1);
    const q = rows.find((r) => r.pid === 'q')!;
    expect(q.share).toBeCloseTo(0.6); expect(q.flipsRemove).toBe(1); expect(q.flipsBench).toBe(1); expect(q.par).toBe(60);
    const r = rows.find((x) => x.pid === 'r')!; expect(r.flipsBench).toBe(1); // 100 − 40 + 25 = 85, short of 90
    const W = withoutPlayer(rows, [{ week: 1, team: 100, opp: 90, won: true }], 'q', '2025', 1);
    expect([W.w, W.l]).toEqual([0, 1]);
  });
});

describe('standings replays', () => {
  const sd = SD('2025', 4, { settings: { playoff_week_start: 4, playoff_teams: 2 } });
  const games = [G('2025', 1, 1, 100, 2, 90), G('2025', 1, 3, 100, 4, 90), G('2025', 2, 1, 100, 3, 90), G('2025', 2, 2, 100, 4, 90), G('2025', 3, 4, 100, 1, 90), G('2025', 3, 2, 100, 3, 99)];
  const ctx = ctxFor(sd, games);
  it('field and a reversed result', () => {
    expect([...field(ctx).inKeys].sort()).toEqual(['k1', 'k2']);
    const f = flipped(games[5]); expect(f.winner).toBe('b'); expect(f.b.points).toBe(100.01);
    const rv = ifReversed(ctx, games[5]); expect(rv.spots).toBe(0);
  });
  it('elimination is exact or nothing', () => {
    const e = eliminatedBefore(ctx, 3, games)!; expect(e.has('k4')).toBe(true); expect(e.has('k2')).toBe(false); // 0–2 with one game left can't catch 2–1
    expect(eliminatedBefore(ctx, 4, games)!.has('k3')).toBe(true);
  });
  it('division swap keeps records', () => {
    const sd2 = SD('2026', 4, { settings: { playoff_week_start: 4 } });
    const c2 = ctxFor(sd2, games.map((g) => ({ ...g, season: '2026' })));
    const f = swapDivisions(c2, 'k1', 'k3');
    expect(f.seed.get('k1')!.div).toBe(2); expect(f.seed.get('k1')!.w).toBe(2);
  });
});

describe('heartbreak and villains', () => {
  const sd = SD('2024', 4);
  const games = [G('2024', 1, 1, 100, 2, 99.5), G('2024', 4, 1, 120, 2, 118, 'playoff', 'Championship')];
  const ev = damage([sd], games, {}, () => ['QB']);
  it('scores a title loss above a regular-season one and explains it', () => {
    const fin = ev.find((e) => e.type === 'playoff')!, reg = ev.find((e) => e.type === 'regular')!;
    expect(fin.reasons.map((r) => r.tag)).toEqual(['margin5', 'final']);
    expect(reg.reasons.map((r) => r.tag)).toContain('margin1');
    expect(fin.heartbreak).toBeGreaterThan(reg.heartbreak); expect(fin.villain).toBe(30 + 1);
  });
});
