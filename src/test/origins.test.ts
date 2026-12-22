import { describe, it, expect } from 'vitest';
import { acquisitions, originAt, pointSources, formerPlayers } from '../lib/origins';
import type { MoveEvent, WeekRoster } from '../lib/moves';
const E = (id: string, kind: MoveEvent['kind'], season: string, leg: number, pid: string, from: number | null, to: number | null): MoveEvent => ({ id, kind, season, leg, ts: leg, legs: [{ asset: `player:${pid}`, from, to }] });
const events = [E('d', 'draft', '2023', 0, 'gibbs', null, 1), E('t', 'trade', '2026', 3, 'daniels', 2, 1), E('w', 'waiver', '2026', 5, 'flex', null, 1), E('x', 'trade', '2026', 8, 'old', 1, 2)];
const W = (week: number, roster: number, starters: string[], pp: Record<string, number>): WeekRoster => ({ season: '2026', week, roster, players: starters, starters, pp });
const wr = [W(2, 1, ['gibbs', 'old'], { gibbs: 20, old: 10 }), W(4, 1, ['gibbs', 'daniels'], { gibbs: 25, daniels: 18 }), W(6, 1, ['flex', 'daniels'], { flex: 7, daniels: 22 }), W(9, 2, ['old'], { old: 15 })];
describe('roster origins', () => {
  it('credits each week to the latest acquisition before it', () => {
    const idx = acquisitions(events);
    expect(originAt(idx, 'daniels', 1, '2026', 2).origin).toBe('other'); // not his yet
    expect(originAt(idx, 'daniels', 1, '2026', 4).origin).toBe('trade');
    const s = pointSources(wr, idx, 1, '2026', () => true);
    expect(s.by).toEqual({ draft: 45, trade: 40, fa: 7, other: 10 });
    expect(s.players[0]).toMatchObject({ pid: 'gibbs', pts: 45, starts: 2 });
  });
  it('former players: points here and after leaving', () => {
    const f = formerPlayers(wr, events, 1, ['gibbs', 'daniels', 'flex']);
    expect(f).toEqual([expect.objectContaining({ pid: 'old', withUs: 10, elsewhere: 15, to: 2 })]);
  });
});
