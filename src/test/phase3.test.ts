import { describe, it, expect } from 'vitest';
import { weekGain, replay, addPlayer, lossWithout, merge, type Ctx } from '../lib/onePlayer';
import { effectOf, chainProduction } from '../lib/butterfly';
import { knownGames, knownMoves, weekForDate, rosterAt, picksAt, leadersAt, recordsAt } from '../lib/timeMachine';
import type { Game } from '../lib/model';
import type { MoveEvent, WeekRoster, TreeCtx } from '../lib/moves';
import type { SMatchup } from '../lib/sleeper';

const side = (r: number, pts: number) => ({ rosterId: r, key: `k${r}`, people: [`p${r}`], teamName: `T${r}`, points: pts });
const G = (w: number, ap: number, bp: number, type: Game['type'] = 'regular'): Game => ({ id: `g${w}`, season: '2025', weeks: [w], type, label: type === 'playoff' ? 'Semifinal' : undefined, a: side(1, ap), b: side(2, bp), winner: ap > bp ? 'a' : 'b', final: true });

describe('one player away', () => {
  const raw: Record<number, SMatchup[]> = { 1: [{ roster_id: 1, matchup_id: 1, points: 90, starters: ['q', 'r'], players: ['q', 'r', 'b'], players_points: { q: 60, r: 30, b: 10 } }], 2: [{ roster_id: 1, matchup_id: 1, points: 95, starters: ['q', 'r'], players: ['q', 'r'], players_points: { q: 70, r: 25 } }] };
  const pts: Record<string, number> = { 'fa|1': 45, 'fa|2': 20 };
  const proj: Record<string, number> = { 'fa|1': 10, 'r|1': 15, 'fa|2': 18, 'r|2': 12 };
  const c: Ctx = { season: '2025', rid: 1, games: [G(1, 90, 100), G(2, 95, 100)], raw, slots: ['QB', 'RB', 'BN'], posOf: (p) => [p === 'q' ? 'QB' : 'RB'], pts: (p, w) => pts[`${p}|${w}`] ?? null, proj: (p, w) => proj[`${p}|${w}`] ?? null };
  it('hindsight starts him only when he really scored more', () => {
    expect(weekGain(c, 'fa', 1, 'hindsight')).toMatchObject({ gain: 15, swapped: 'r', slot: 'RB' });
    expect(weekGain(c, 'fa', 2, 'hindsight').gain).toBe(0);
  });
  it('reasonable starts him when his projection was at least the starter’s, even if it costs points', () => {
    expect(weekGain(c, 'fa', 1, 'reasonable').gain).toBe(0);
    expect(weekGain(c, 'fa', 2, 'reasonable')).toMatchObject({ gain: -5, swapped: 'r' });
  });
  it('replays records and flips', () => {
    const r = addPlayer(c, 'fa', 1, 2, 'hindsight');
    expect(r.gained).toBe(15); expect(r.flips.map((f) => f.game.id)).toEqual(['g1']); expect(r.record).toEqual([0, 2, 0]); expect(r.newRecord).toEqual([1, 1, 0]);
    expect(lossWithout(c, 'r', [1])).toEqual([{ week: 1, gain: -20, swapped: 'r', slot: 'RB' }]);
    expect(replay(c, merge(lossWithout(c, 'r', [1]), [{ week: 1, gain: 5, swapped: null, slot: null }])).gained).toBe(-15);
  });
});

describe('butterfly effect', () => {
  const ev: MoveEvent[] = [
    { id: 't1', kind: 'trade', season: '2025', leg: 3, ts: 1, legs: [{ asset: 'player:a', from: 1, to: 2 }, { asset: 'pick:2026:1:2', from: 2, to: 1 }] },
    { id: 't2', kind: 'trade', season: '2025', leg: 6, ts: 2, legs: [{ asset: 'player:a', from: 2, to: 3 }, { asset: 'player:c', from: 3, to: 2 }] },
    { id: 'd1', kind: 'draft', season: '2026', leg: 0, ts: 3, draft: { round: 1, pickNo: 5, slot: 5, pick: 'pick:2026:1:2' }, legs: [{ asset: 'player:rook', from: null, to: 1 }] },
  ];
  const ctx: TreeCtx = { events: ev, completedDrafts: new Set(['2026']) };
  it('follows every asset and lists uncertain branches', () => {
    const E = effectOf(ctx, ev[0])!;
    expect(E.franchises.size).toBe(3); expect(E.branches.map((b) => b.id).sort()).toEqual(['d1', 't2']);
    expect(E.held.map((n) => n.asset).sort()).toEqual(['player:c', 'player:rook']); expect(E.depth).toBe(1);
  });
  it('counts starter points only while each team held the player', () => {
    const E = effectOf(ctx, ev[0])!;
    const wr: WeekRoster[] = [{ season: '2025', week: 4, roster: 2, players: ['a'], starters: ['a'], pp: { a: 20 } }, { season: '2025', week: 7, roster: 2, players: ['a'], starters: ['a'], pp: { a: 99 } }];
    expect(chainProduction(wr, E.all)).toBe(20);
  });
});

describe('time machine', () => {
  const games = [G(1, 100, 90), G(2, 80, 110), G(3, 120, 100)];
  it('knows only games and moves up to the point', () => {
    expect(knownGames(games, { season: '2025', week: 2, edge: 'end' }).map((g) => g.id)).toEqual(['g1', 'g2']);
    expect(knownGames(games, { season: '2025', week: 2, edge: 'start' }).map((g) => g.id)).toEqual(['g1']);
    const e: MoveEvent[] = [{ id: 'x', kind: 'waiver', season: '2025', leg: 3, ts: 0, legs: [] }, { id: 'y', kind: 'trade', season: '2025', leg: 0, ts: 0, legs: [] }];
    expect(knownMoves(e, { season: '2025', week: 0, edge: 'end' }).map((x) => x.id)).toEqual(['y']);
  });
  it('maps a date to its NFL week', () => {
    const s = [{ week: 1, date: '2025-09-04', home: 'A', away: 'B', status: '', game_id: '1' }, { week: 2, date: '2025-09-11', home: 'A', away: 'B', status: '', game_id: '2' }];
    expect(weekForDate(s, '2025-09-01')).toBe(0); expect(weekForDate(s, '2025-09-12')).toBe(2);
  });
  it('rebuilds a roster from the last recorded week and later moves', () => {
    const wr: WeekRoster[] = [{ season: '2024', week: 17, roster: 1, players: ['a', 'b'], starters: ['a'], pp: { a: 30 } }];
    const ev: MoveEvent[] = [{ id: 'm', kind: 'free_agent', season: '2025', leg: 0, ts: 0, legs: [{ asset: 'player:c', from: null, to: 1 }, { asset: 'player:b', from: 1, to: null }] }];
    expect(rosterAt(wr, ev, 1, { season: '2025', week: 0, edge: 'end' })).toMatchObject({ players: ['a', 'c'], src: 'reconstructed' });
    expect(leadersAt(wr, { season: '2024', week: 17, edge: 'end' })[0]).toEqual({ pid: 'a', pts: 30, roster: 1 });
  });
  it('pick ownership follows known trades only', () => {
    const ev: MoveEvent[] = [{ id: 't', kind: 'trade', season: '2025', leg: 5, ts: 0, legs: [{ asset: 'pick:2026:1:1', from: 1, to: 2 }] }];
    expect(picksAt(ev, { season: '2025', week: 4, edge: 'end' }, [1, 2], 1, new Set()).get('pick:2026:1:1')).toBe(1);
    expect(picksAt(ev, { season: '2025', week: 5, edge: 'end' }, [1, 2], 1, new Set()).get('pick:2026:1:1')).toBe(2);
    expect(recordsAt(games, { season: '2025', week: 1, edge: 'end' }).top!.s.points).toBe(100);
  });
});
