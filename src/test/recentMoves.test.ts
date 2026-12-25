import { describe, expect, it } from 'vitest';
import { recentMoves } from '../lib/recentMoves';
import type { MoveEvent } from '../lib/moves';

const H = 3_600_000, T0 = Date.UTC(2026, 11, 20, 18, 0);
const ev = (id: string, kind: MoveEvent['kind'], ts: number, legs: [string, number | null, number | null][], season = '2026'): MoveEvent => ({ id, kind, season, ts, leg: 15, legs: legs.map(([asset, from, to]) => ({ asset, from, to })) } as unknown as MoveEvent);
const add = (id: string, ts: number, rid: number, got: string, gone?: string, kind: MoveEvent['kind'] = 'free_agent') => ev(id, kind, ts, [[`player:${got}`, null, rid], ...(gone ? [[`player:${gone}`, rid, null] as [string, number | null, number | null]] : [])]);

describe('Home: recent moves', () => {
  const events = [
    add('a1', T0, 3, '101', '201'), add('a2', T0 + H, 3, '102', '202', 'waiver'), // the same team, the same evening: one line
    add('a3', T0 + 2 * H, 5, '103'),
    ev('t1', 'trade', T0 + 30 * H, [['player:301', 1, 2], ['player:302', 2, 1], ['pick:2027:2:2', 2, 1]]),
    add('a4', T0 + 40 * H, 3, '104'), // the next day: its own line
    ev('c1', 'commissioner', T0 + 41 * H, [['player:999', null, 4]]),
    ev('d1', 'draft', T0 + 42 * H, [['player:998', null, 4]]),
    add('old', T0, 6, '777', undefined, 'free_agent'), ev('x', 'free_agent', T0 + 50 * H, [['player:55', null, 7]], '2025'),
    ev('churn', 'free_agent', T0 + 3 * H, [['player:400', null, 8]]), ev('churn2', 'free_agent', T0 + 4 * H, [['player:400', 8, null]]),
  ];
  const rows = recentMoves(events, '2026', 20);
  it('lists manager moves newest first: trades, claims, adds and cuts, never the draft or a commissioner fix', () => {
    expect(rows.map((r) => r.key[0] === 't' ? 'trade' : r.teams[0].rid)).toEqual([3, 'trade', 5, 3, 6]);
    expect(rows.some((r) => r.teams.some((t) => t.got.includes('player:999') || t.got.includes('player:998') || t.got.includes('player:55')))).toBe(false);
  });
  it('puts one team’s adds and cuts from the same evening on one line, and marks a waiver claim', () => {
    const line = rows.find((r) => r.kind === 'adds' && r.teams[0].got.includes('player:101'))!;
    expect(line.teams[0]).toEqual({ rid: 3, got: ['player:102', 'player:101'], gone: ['player:202', 'player:201'] }); expect(line.waiver).toBe(true);
    expect(rows[0].teams[0].got).toEqual(['player:104']); // the next day's pickup stands alone
  });
  it('a trade is one line with what each team got, picks included', () => {
    const t = rows.find((r) => r.kind === 'trade')!;
    expect(t.id).toBe('t1'); expect(t.teams).toEqual([{ rid: 1, got: ['player:302', 'pick:2027:2:2'], gone: ['player:301'] }, { rid: 2, got: ['player:301'], gone: ['player:302', 'pick:2027:2:2'] }]);
  });
  it('a player added and cut again the same day is left out, and the list stops at the number asked for', () => {
    expect(rows.some((r) => r.teams[0].rid === 8)).toBe(false);
    expect(recentMoves(events, '2026', 2).length).toBe(2);
  });
});
