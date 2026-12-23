import { describe, it, expect } from 'vitest';
import { espnPlays, findPlayer, parseBoard, parseScoring, readPlay, redZoneEvents } from '../lib/liveEspn';
import type { Snap } from '../lib/live';
import type { SPlayer } from '../lib/sleeper';

const board = { events: [{ id: '401', date: '2026-12-21T18:00Z', competitions: [{ status: { type: { state: 'in', shortDetail: '2nd 5:31' } }, situation: { possession: '2', isRedZone: true, downDistanceText: '2nd & 4 at KC 12' }, competitors: [{ homeAway: 'home', score: '14', team: { id: '1', abbreviation: 'KC' } }, { homeAway: 'away', score: '10', team: { id: '2', abbreviation: 'WSH' } }] }] }] };
const players: Record<string, SPlayer> = {
  '1': { player_id: '1', full_name: "Ja'Marr Chase", first_name: "Ja'Marr", last_name: 'Chase', team: 'CIN', position: 'WR' },
  '2': { player_id: '2', full_name: 'Joe Burrow', first_name: 'Joe', last_name: 'Burrow', team: 'CIN', position: 'QB' },
  '3': { player_id: '3', full_name: 'Terry McLaurin', first_name: 'Terry', last_name: 'McLaurin', team: 'WAS', position: 'WR' },
  '4': { player_id: '4', full_name: 'Joe Mixon', first_name: 'Joe', last_name: 'Mixon', team: 'HOU', position: 'RB' },
  '5': { player_id: '5', full_name: 'Evan McPherson', first_name: 'Evan', last_name: 'McPherson', team: 'CIN', position: 'K' },
};
const sc = { rec: 1, rec_yd: 0.1, rec_td: 6, pass_yd: 0.04, pass_td: 4, rec_td_50p: 5, pass_td_50p: 5, rush_yd: 0.1, rush_td: 6, xpm: 1, fgm_yds: 0.1, int: 2, def_td: 6, rec_2pt: 2 };
const snap: Snap = { ts: 0, teams: [{ r: 1, m: 1, p: 50, s: ['1', '5', 'CIN'], pp: { '1': 0, '5': 0, CIN: 0 } }, { r: 2, m: 1, p: 40, s: ['2', '3', '4'], pp: { '2': 0, '3': 0, '4': 0 } }] };
const play = (text: string, type = 'Passing Touchdown', team = 'CIN') => ({ scoringPlays: [{ id: '9', type: { text: type }, text, period: { number: 2 }, clock: { displayValue: '5:31' }, team: { abbreviation: team } }], drives: { previous: [{ plays: [{ id: '9', wallclock: '2026-12-21T19:02:03Z' }] }] } });

describe('ESPN plays', () => {
  it('parses the scoreboard, fixing team codes and reading the red zone', () => {
    expect(parseBoard(board)[0]).toMatchObject({ id: '401', home: 'KC', away: 'WAS', hs: 14, as: 10, state: 'in', poss: 'WAS', redZone: true });
  });
  it('takes the real time of each play from the drive log', () => {
    expect(parseScoring(play('x'), '401')[0].ts).toBe(Date.parse('2026-12-21T19:02:03Z'));
  });
  it('reads who did what, including the extra point and two-point tries', () => {
    expect(readPlay({ text: "Ja'Marr Chase 34 Yd pass from Joe Burrow (Evan McPherson Kick)", type: 'Passing Touchdown', team: 'CIN' }).roles.map((r) => [r.name, r.role, r.yds])).toEqual([["Ja'Marr Chase", 'catch', 34], ['Joe Burrow', 'pass', 34], ['Evan McPherson', 'xp', 0]]);
    expect(readPlay({ text: 'Kaelon Black 8 Yd Rush (Eddy Pineiro PAT failed)', type: 'Rushing Touchdown', team: 'SF' }).roles).toHaveLength(1);
    expect(readPlay({ text: 'Derius Davis 14 Yd pass from Justin Herbert (Justin Herbert Pass to David Njoku for Two-Point Conversion)', type: 'Passing Touchdown', team: 'LAC' }).roles.map((r) => r.role)).toEqual(['catch', 'pass', 'two', 'two']);
    expect(readPlay({ text: 'Tyler Bass 45 Yd Field Goal', type: 'Field Goal Good', team: 'BUF' })).toMatchObject({ td: false, roles: [{ role: 'kick', yds: 45 }] });
  });
  it('makes one play for the scorer and the passer, worth what the league pays', () => {
    const [p] = espnPlays(parseScoring(play("Ja'Marr Chase 60 Yd pass from Joe Burrow (Evan McPherson Kick)"), '401'), snap, players, sc);
    expect(p).toMatchObject({ td: true, text: "Ja'Marr Chase 60-yard touchdown catch from Joe Burrow", clock: 'Q2 5:31' });
    expect(p.parts).toEqual([{ pid: '1', pts: 18, what: '60-yard touchdown catch' }, { pid: '2', pts: 11.4, what: '60-yard touchdown pass' }, { pid: '5', pts: 1, what: 'extra point' }]);
  });
  it('a kicker on someone else’s touchdown is an extra point, never a touchdown', () => {
    const [p] = espnPlays(parseScoring(play('Some Body 2 Yd Rush (Evan McPherson Kick)', 'Rushing Touchdown'), '401'), snap, players, sc);
    expect(p).toMatchObject({ td: false, parts: [{ pid: '5', what: 'extra point' }] });
  });
  it('pays the team defense for a return touchdown', () => {
    expect(espnPlays(parseScoring(play('X Y 40 Yd Interception Return (Evan McPherson Kick)', 'Interception Return Touchdown'), '401'), snap, players, sc)[0].parts[0]).toEqual({ pid: 'CIN', pts: 8, what: 'interception return touchdown' });
  });
  it('matches players on the scoring team only', () => {
    const info = (p: string) => ({ full: players[p].full_name!, last: players[p].last_name!, team: players[p].team ?? null });
    expect(findPlayer('Joe Mixon', 'CIN', ['1', '2', '4'], info)).toBeNull();
    expect(findPlayer("Ja'Marr Chase", 'CIN', ['1', '2', '4'], info)).toBe('1');
  });
  it('red zone alerts fire once per trip inside the 20', () => {
    const g = parseBoard(board); const st = new Map();
    expect(redZoneEvents(g, snap, players, 1, st)).toHaveLength(1);
    expect(redZoneEvents(g, snap, players, 2, st)).toHaveLength(0);
    redZoneEvents([{ ...g[0], redZone: false }], snap, players, 3, st);
    expect(redZoneEvents(g, snap, players, 4, st)[0].id).toBe('rz|401|2|2');
  });
});
