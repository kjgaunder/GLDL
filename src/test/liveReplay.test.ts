import { describe, expect, it } from 'vitest';
import { buildReplay } from '../lib/liveReplay';
import type { SMatchup } from '../lib/sleeper';

const ms = [
  { roster_id: 1, matchup_id: 1, points: 30, starters: ['a', 'b', 'KC'], players: ['a', 'b', 'KC', 'c'], players_points: { a: 10, b: 15, KC: 5, c: 7 } },
  { roster_id: 2, matchup_id: 1, points: 28, starters: ['d', 'e'], players: ['d', 'e'], players_points: { d: 20, e: 8 } },
] as unknown as SMatchup[];
const team: Record<string, string> = { a: 'BUF', b: 'DAL', c: 'BUF', d: 'DAL', e: 'NYJ' };
const T = Date.parse('2026-10-04T17:00:00Z'), L = Date.parse('2026-10-04T20:25:00Z'), M = Date.parse('2026-10-06T00:15:00Z');
const kick = new Map([['BUF', T], ['NYJ', T], ['DAL', L], ['KC', M]]);

describe('LIVE replay of a finished week', () => {
  const r = buildReplay(ms, (p) => team[p], kick);
  it('starts at zero and steps once per kickoff slot', () => {
    expect(r.snaps.length).toBe(4);
    expect(r.snaps[0].teams.map((t) => t.p)).toEqual([0, 0]);
  });
  it('adds each player only once his game has ended', () => {
    expect(r.snaps[1].teams.map((t) => t.p)).toEqual([10, 8]); // BUF and NYJ games
    expect(r.snaps[1].teams[0].pp).toEqual({ a: 10, c: 7 }); // bench points shown too, not counted
    expect(r.snaps[2].teams.map((t) => t.p)).toEqual([25, 28]);
  });
  it('ends on Sleeper’s official result exactly', () => {
    expect(r.snaps[3].teams.map((t) => t.p)).toEqual([30, 28]);
    expect(r.labels.get(r.snaps[3].ts)).toBe('Final');
    expect(r.labels.get(r.snaps[0].ts)).toBe('Before kickoff');
  });
  it('labels steps by game time', () => { expect(r.labels.get(r.snaps[1].ts)).toMatch(/^Sun 1:00 PM games final$/); });
});
