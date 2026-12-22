import { describe, expect, it } from 'vitest';
import { colsFor, liveCols, showStat, sumLines } from '../lib/posStats';

const rb = sumLines([{ rush_att: 18, rush_yd: 95, rush_td: 1, rec_tgt: 6, rec: 5, rec_yd: 48, rec_td: 1, fum_lost: 1 }, { rush_att: 12, rush_yd: 40, rec_tgt: 3, rec: 3, rec_yd: 22, kr_yd: 30 }]);
const get = (key: string) => colsFor('RB').find((c) => c.key === key)!;
describe('position stats', () => {
  it('gives a back his rushing, receiving and totals', () => {
    expect(['rush_yd', 'rec_yd', 'tot_yd', 'rush_td', 'rec_td', 'tot_td', 'fum_lost'].map((k) => showStat(get(k), rb))).toEqual(['135', '70', '205', '1', '1', '2', '1']);
    expect(showStat(get('ypc'), rb)).toBe('4.5');
    expect(showStat(get('catch_pct'), rb)).toBe('89%');
  });
  it('hides columns nobody filled, keeps other work he did', () => {
    const keys = liveCols(colsFor('RB'), [rb]).map((c) => c.key);
    expect(keys).toContain('ret_yd'); expect(keys).not.toContain('pass_yd'); expect(keys).not.toContain('two_pt');
  });
  it('shows made/attempted for kickers and — when missing', () => {
    expect(showStat(colsFor('K')[0], { fgm: 2, fga: 3 })).toBe('2/3');
    expect(showStat(get('rush_yd'), null)).toBe('—');
  });
  it('per game divides counts', () => {
    expect(showStat(get('rush_yd'), rb, 2)).toBe('67.5');
  });
});
import { ordinal, plural } from '../lib/format';
describe('wording helpers', () => {
  it('ordinals', () => { expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101, 111].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '23rd', '101st', '111th']); });
  it('plurals', () => { expect([plural(1, 'game'), plural(0, 'game'), plural(2, 'loss'), plural(1, 'loss'), plural(1200, 'point')]).toEqual(['1 game', '0 games', '2 losses', '1 loss', '1,200 points']); });
});
