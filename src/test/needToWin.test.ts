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
});
