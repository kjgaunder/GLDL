import { describe, it, expect } from 'vitest';
import { claimReturn } from '../pages/WaiverReturns';
import { findCuts, cutWindow } from '../pages/KeeperCuts';
import { teamSeasons, recordBefore, RECORDS, current, longest } from '../lib/recordWatch';
import type { MoveEvent, WeekRoster } from '../lib/moves';
import type { Game } from '../lib/model';
import type { SMatchup } from '../lib/sleeper';

const W = (season: string, week: number, roster: number, starters: string[], pp: Record<string, number>): WeekRoster => ({ season, week, roster, players: starters, starters, pp });
describe('waiver returns', () => {
  it('splits starts into the first 4 weeks after the claim and the rest', () => {
    const wr = [W('2026', 4, 1, ['ray'], { ray: 10 }), W('2026', 7, 1, ['ray'], { ray: 12 }), W('2026', 8, 1, ['ray'], { ray: 5 }), W('2026', 3, 1, ['ray'], { ray: 99 })];
    expect(claimReturn(wr, 'ray', 1, '2026', 4)).toEqual({ early: { starts: 2, pts: 22 }, rest: { starts: 1, pts: 5 } });
  });
});
describe('keeper cuts', () => {
  it('finds cuts in the window, where they landed, and games against the old team', () => {
    const [a] = cutWindow(2026);
    const ev: MoveEvent[] = [
      { id: 'c', kind: 'free_agent', season: '2025', leg: 18, ts: a + 86400_000 * 180, legs: [{ asset: 'player:coker', from: 1, to: null }] },
      { id: 'd', kind: 'draft', season: '2026', leg: 0, ts: a + 86400_000 * 220, legs: [{ asset: 'player:coker', from: null, to: 3 }], draft: { round: 4, pickNo: 33, slot: 3, pick: 'pick:2026:4:3' } },
    ];
    const wr = [W('2026', 5, 3, ['coker'], { coker: 9 }), W('2026', 9, 3, ['coker'], { coker: 18.6 })];
    const raw: Record<number, SMatchup[]> = { 9: [{ roster_id: 3, matchup_id: 2 }, { roster_id: 1, matchup_id: 2 }] as unknown as SMatchup[], 5: [{ roster_id: 3, matchup_id: 1 }, { roster_id: 4, matchup_id: 1 }] as unknown as SMatchup[] };
    const [c] = findCuts(ev, wr, raw, 2026, 14);
    expect(c).toMatchObject({ pid: 'coker', from: 1, starts: 2, firstStart: 5 });
    expect(c.land?.to).toBe(3);
    expect(c.revenge).toEqual([{ week: 9, pts: 18.6, mid: 2 }]);
  });
});
describe('record watch', () => {
  const side = (key: string, points: number) => ({ rosterId: 0, key, people: [], teamName: key, points });
  const G = (season: string, w: number, a: string, ap: number, b: string, bp: number): Game => ({ id: `${season}-w${w}-1`, season, weeks: [w], type: 'regular', a: side(a, ap), b: side(b, bp), winner: null, final: true });
  it('season records and streaks', () => {
    const games = [G('2024', 1, 'R', 150, 'K', 100), G('2024', 2, 'R', 160, 'K', 90), G('2026', 1, 'K', 140, 'R', 130), G('2026', 2, 'K', 145, 'R', 100)];
    const ts = teamSeasons(games, (_s, k) => k);
    const rec = recordBefore(RECORDS.find((r) => r.id === 'pf')!, ts, '2026', () => 2)!;
    expect(rec.v).toBe(310);
    const k26 = ts.find((t) => t.season === '2026' && t.key === 'K')!;
    expect(current(k26, true)).toBe(2);
    expect(longest(ts.find((t) => t.season === '2024' && t.key === 'K')!, false)).toBe(2);
  });
});
