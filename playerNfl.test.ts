import { describe, expect, it } from 'vitest';
import { depthChart, gapNote, nflSeason, rankTone, snapPct, snapTone, teamRanks, weekRank } from '../lib/playerNfl';

const sc = { rec: 1, rec_yd: 0.1, rec_td: 6, rush_yd: 0.1, pass_yd: 0.04 };
const pos: Record<string, string> = { a: 'WR', b: 'WR', c: 'WR', q: 'QB' }, posOf = (p: string) => pos[p];
const L = (player_id: string, stats: Record<string, number>, team = 'LAC') => ({ player_id, stats, team }) as never;

describe('the NFL side of a player page', () => {
  it('snap share is his snaps over the team’s, and blank when Sleeper has no counts', () => {
    expect(snapPct({ off_snp: 39, tm_off_snp: 50 })).toBe(78);
    expect(snapPct({ off_snp: 0, tm_off_snp: 60 })).toBe(0);
    expect(snapPct({ rec: 3 })).toBeNull();
  });
  it('his weekly rank is among players at his position who scored, in GLDL points', () => {
    const wk = new Map(Object.entries({ a: { rec: 5, rec_yd: 50 }, b: { rec: 8, rec_yd: 100, rec_td: 1 }, c: { rec: 0 }, q: { pass_yd: 400 } }));
    expect([weekRank(wk, 'a', posOf, sc), weekRank(wk, 'b', posOf, sc), weekRank(wk, 'c', posOf, sc), weekRank(wk, 'q', posOf, sc), weekRank(wk, 'zz', posOf, sc)]).toEqual([2, 1, null, 1, null]);
    const games = [{ week: 1, home: 'LAC', away: 'KC', status: 'complete' }, { week: 3, home: 'DEN', away: 'LAC', status: 'pre_game' }];
    expect([gapNote(1, 'LAC', games), gapNote(2, 'LAC', games), gapNote(3, 'LAC', games), gapNote(2, undefined, games), snapTone(78), snapTone(12), snapTone(null)]).toEqual(['out', 'bye', null, null, 'good', 'bad', '']);
    expect([rankTone(12, 'WR'), rankTone(30, 'WR'), rankTone(60, 'WR'), rankTone(12, 'QB'), rankTone(null, 'WR')]).toEqual(['good', 'mid', 'bad', 'mid', '']);
  });
  it('an NFL season gives his games, points and finish at his position; a season he didn’t play is left out', () => {
    const yr = [L('a', { gp: 16, rec: 80, rec_yd: 1000, rec_td: 6 }), L('b', { gp: 17, rec: 100, rec_yd: 1400, rec_td: 10 }), L('c', { gp: 0 }), L('q', { gp: 17, pass_yd: 4000 })];
    expect(nflSeason('2025', yr, 'a', posOf, sc)).toEqual({ season: '2025', team: 'LAC', games: 16, pts: 216, rank: 2, of: 2 });
    expect(nflSeason('2025', yr, 'c', posOf, sc)).toBeNull();
  });
  it('the depth chart lists each spot starter first, and team ranks count each offense from its players’ lines', () => {
    const P = { 1: { player_id: '1', full_name: 'A One', team: 'LAC', depth_chart_position: 'LWR', depth_chart_order: 2, age: 25 }, 2: { player_id: '2', full_name: 'B Two', team: 'LAC', depth_chart_position: 'LWR', depth_chart_order: 5, injury_status: 'Questionable' }, 5: { player_id: '5', full_name: 'Slot', team: 'LAC', depth_chart_position: 'SWR', depth_chart_order: 1 }, 3: { player_id: '3', full_name: 'Q', team: 'LAC', depth_chart_position: 'QB', depth_chart_order: 1 }, 4: { player_id: '4', full_name: 'Else', team: 'KC', depth_chart_position: 'QB', depth_chart_order: 1 } } as never;
    const d = depthChart(P, 'LAC');
    expect(d.map((r) => [r.spot, r.players.map((p) => p.name)])).toEqual([['QB', ['Q']], ['WR1', ['Slot']], ['WR2', ['A One', 'B Two']]]); // receivers in the order of their starters
    expect(d[2].players[1].status).toBe('Questionable');
    const yr = [L('q', { pass_yd: 3000, pass_att: 500, pass_td: 20 }, 'LAC'), L('a', { rush_yd: 900, rush_td: 5, rec_td: 20 }, 'LAC'), L('x', { pass_yd: 4500, pass_att: 600, pass_td: 35, rec_td: 35 }, 'KC'), L('KC', { pass_yd: 99999 }, 'KC')];
    const r = Object.fromEntries(teamRanks(yr, 'LAC').map((x) => [x.key, [x.value, x.rank, x.of]]));
    expect(r.off).toEqual([3900, 2, 2]); expect(r.ptd).toEqual([20, 2, 2]); expect(r.td).toEqual([25, 2, 2]); // a defense's own line is never counted as offense
    expect(r.rz).toBeUndefined(); // no red-zone counts in these lines: the box is left out, not shown as zero
  });
});
