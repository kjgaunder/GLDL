import { describe, it, expect } from 'vitest';
import { units, countFor, mixFor, sideNeed } from '../lib/needToWin';
const sc = { rec_td: 6, rush_td: 6, pass_td: 4, rec_yd: 0.1, rush_yd: 0.1, pass_yd: 0.04, rec: 1, fgm_40_49: 4 };
describe('what you need to win', () => {
  it('turns points into touchdowns, yards and catches with the league scoring', () => {
    const u = units(sc);
    expect(u.map((x) => x.key)).toEqual(['rec_td', 'pass_td', 'rec_yd', 'pass_yd', 'rec', 'fg']);
    expect(countFor(12.4, u[0])).toBe(3); // 3 TDs
    expect(countFor(12.4, u[2])).toBe(124); // 124 yards
    expect(countFor(12, u[0])).toBe(2);
  });
  it('gives a natural mix per position', () => {
    expect(mixFor(12.4, 'WR', sc)).toBe('2 rushing or receiving TDs + 4 yards');
    expect(mixFor(10, 'QB', sc)).toBe('2 passing TDs + 50 passing yards');
    expect(mixFor(5, 'K', sc)).toBe('2 field goals (40–49 yds)');
  });
  it('remaining projection skips finished players and players without a projection', () => {
    const n = sideNeed([{ pid: 'a', pos: 'WR', pts: 10, proj: 14, done: false }, { pid: 'b', pos: 'RB', pts: 20, proj: 12, done: true }, { pid: 'c', pos: 'TE', pts: 0, proj: null, done: false }]);
    expect(n).toEqual({ now: 30, remProj: 4, finalProj: 34, missing: 1 });
  });
  it('never prints a need nobody has ever reached in one game (4.0)', async () => {
    const { realistic, GAME_MOST } = await import('../lib/needToWin');
    const sc = { sack: 1, rec_td: 6, rush_td: 6, rec_yd: 0.1, rush_yd: 0.1 }, sack = units(sc).find((u) => u.key === 'sack')!;
    expect(realistic(countFor(25, sack), sack)).toBe(false); // 25 sacks: the most ever is 12
    expect(realistic(countFor(4, sack), sack)).toBe(true);
    expect(GAME_MOST.rush_yd).toBe(296);
    expect(mixFor(25, 'DEF', sc)).toBe('more than anyone has done in one game');
  });
});

// 4.0: both 2022 champions are champions in every sentence the simulations write
import { uniFacts, changes } from '../lib/universeText';
import { sharedTitle } from '../lib/coChamps';
describe('2022 co-champions', () => {
  it('never says a co-champion missed the title', () => {
    expect(sharedTitle('2022', 4)).toBe(true); expect(sharedTitle('2023', 4)).toBe(false);
    const team = (id: string, ti: number) => ({ id, po: 9000, ti, made: true, harder: 0.5, avg: 8, w: 8 });
    const u = { season: '2022', sims: 10000, full: true, post: true, champion: '2', teams: [team('2', 4000), team('4', 4800), team('7', 3000)] } as never;
    const f = uniFacts(u, (r) => `T${r}`);
    expect(f.find((x) => x.rid === '4')!.kind).toBe('champ');
    expect(f.some((x) => x.rid === '4' && /wasn’t one of them/.test(x.text))).toBe(false);
    expect(f.find((x) => x.rid === '7')!.kind).toBe('denied'); // anyone else still can be
    const play = (champion: string) => ({ champion, runnerUp: null, playoffs: ['2', '4'], byes: [], divs: [], toilet: [], weeks: [], games: [], table: [], punished: null }) as never;
    expect(changes(play('2'), play('4'), (r) => `T${r}`, '2022')[0]).toMatch(/belongs to both/);
  });
});
