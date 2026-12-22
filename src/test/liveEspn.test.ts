import { describe, it, expect } from 'vitest';
import { parseBoard, parseScoring, playersInPlay, playEvents, redZoneEvents } from '../lib/liveEspn';
import type { Snap } from '../lib/live';
import type { SPlayer } from '../lib/sleeper';

const board = { events: [{ id: '401', date: '2026-12-21T18:00Z', competitions: [{ status: { type: { state: 'in', shortDetail: '2nd 5:31' } }, situation: { possession: '2', isRedZone: true, downDistanceText: '2nd & 4 at KC 12' }, competitors: [{ homeAway: 'home', score: '14', team: { id: '1', abbreviation: 'KC' } }, { homeAway: 'away', score: '10', team: { id: '2', abbreviation: 'WSH' } }] }] }] };
const players: Record<string, SPlayer> = {
  '1': { player_id: '1', full_name: "Ja'Marr Chase", first_name: "Ja'Marr", last_name: 'Chase', team: 'CIN', position: 'WR' },
  '2': { player_id: '2', full_name: 'Joe Burrow', first_name: 'Joe', last_name: 'Burrow', team: 'CIN', position: 'QB' },
  '3': { player_id: '3', full_name: 'Terry McLaurin', first_name: 'Terry', last_name: 'McLaurin', team: 'WAS', position: 'WR' },
  '4': { player_id: '4', full_name: 'Joe Mixon', first_name: 'Joe', last_name: 'Mixon', team: 'HOU', position: 'RB' },
};
const snap: Snap = { ts: 0, teams: [{ r: 1, m: 1, p: 50, s: ['1', '2', 'CIN'], pp: {} }, { r: 2, m: 1, p: 40, s: ['3', '4'], pp: {} }] };

describe('ESPN Mode A', () => {
  it('parses the scoreboard, fixing team codes and reading the red zone', () => {
    const [g] = parseBoard(board);
    expect(g).toMatchObject({ id: '401', home: 'KC', away: 'WAS', hs: 14, as: 10, state: 'in', poss: 'WAS', redZone: true });
  });
  it('matches scoring plays to starters on the scoring team only', () => {
    const [p] = parseScoring({ scoringPlays: [{ id: '9', type: { text: 'Passing Touchdown' }, text: "Ja'Marr Chase 34 Yd pass from Joe Burrow (Evan McPherson Kick)", period: { number: 2 }, clock: { displayValue: '5:31' }, team: { abbreviation: 'CIN' } }] }, '401');
    expect(playersInPlay(p, ['1', '2', '3', '4'], players).sort()).toEqual(['1', '2']);
    expect(playersInPlay({ ...p, text: 'J.Chase 34 yd pass' }, ['1'], players)).toEqual(['1']);
    expect(playersInPlay({ ...p, text: 'Joe Mixon 3 Yd Run' }, ['4'], players)).toEqual([]); // wrong team
    expect(playersInPlay({ ...p, type: 'Interception Return Touchdown', text: 'X 40 Yd Interception Return' }, ['CIN'], players)).toEqual(['CIN']);
  });
  it('makes one event per fantasy team and player, marking plays seen at load as earlier', () => {
    const plays = parseScoring({ scoringPlays: [{ id: '9', type: { text: 'Passing Touchdown' }, text: "Ja'Marr Chase 34 Yd pass from Joe Burrow", period: { number: 2 }, clock: { displayValue: '5:31' }, team: { abbreviation: 'CIN' } }] }, '401');
    const ev = playEvents(plays, snap, players, new Map([['401:9', { ts: 5, earlier: true }]]));
    expect(ev).toHaveLength(2);
    expect(ev[0]).toMatchObject({ kind: 'td', r: 1, earlier: true, clock: 'Q2 5:31', verified: true });
    expect(playEvents(plays, snap, players, new Map())).toHaveLength(0);
  });
  it('red zone alerts fire once per trip inside the 20', () => {
    const g = parseBoard(board); const st = new Map();
    expect(redZoneEvents(g, snap, players, 1, st)).toHaveLength(1);
    expect(redZoneEvents(g, snap, players, 2, st)).toHaveLength(0);
    redZoneEvents([{ ...g[0], redZone: false }], snap, players, 3, st);
    expect(redZoneEvents(g, snap, players, 4, st)[0].id).toBe('rz|401|2|2');
  });
});
