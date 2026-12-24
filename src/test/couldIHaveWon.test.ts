import { describe, expect, it } from 'vitest';
import { answer, formOdds, reach, replayReach, withDeltas } from '../lib/titlePath';
import { altSchedule, playSeason, type UniInput } from '../lib/universe';
import { mulberry32 } from '../lib/schedule';

/** A made-up season: every team scores around its own level, so there is a clear order of strength. */
function season(divisional: boolean): UniInput {
  const n = divisional ? 10 : 8, W = divisional ? 14 : 13, rng = mulberry32(7), ids = Array.from({ length: n }, (_, i) => String(i + 1));
  const wk = () => Object.fromEntries(ids.map((id, i) => [id, Math.round((150 - i * 6 + rng() * 60) * 100) / 100]));
  const U: UniInput = { season: divisional ? '2026' : '2024', teams: ids.map((id, i) => ({ id, div: divisional ? ((i % 2) + 1) as 1 | 2 : null })), regWeeks: W, reg: Array.from({ length: W }, wk), post: Array.from({ length: divisional ? 3 : 4 }, wk), real: [], divisional, headToHead: true, punish: 'toilet' };
  U.real = divisional ? [[['1', '2'], ['3', '4'], ['5', '6'], ['7', '8'], ['9', '10']]] : [];
  U.real = altSchedule(U, 99)!; return U;
}
const base = { name: 'Alex', season: '2025', over: true, champion: false, move: null, lineups: null, real: 'out' as const, ti: 0, sims: 2000, pct: '0%' };

describe('could I have won: the season replayed with a change', () => {
  for (const div of [false, true]) {
    const U = season(div), real = playSeason(U, U.real);
    it(`${div ? 'divisional' : 'eight-team'}: no change gives the real finish for every team`, () => {
      for (const t of U.teams) expect(replayReach(U, t.id, [])).toBe(reach(real, t.id));
      expect(U.teams.filter((t) => reach(real, t.id) === 'champion')).toHaveLength(1);
    });
    it(`${div ? 'divisional' : 'eight-team'}: a team that missed the playoffs can make them and win with enough points`, () => {
      const out = U.teams.find((t) => reach(real, t.id) === 'out')!;
      const all = [...Array(U.regWeeks + U.post.length)].map((_, i) => ({ week: i + 1, gain: 200 }));
      expect(replayReach(U, out.id, all)).toBe('champion');
      // points in the playoff weeks alone can't help a team that still misses the playoffs
      expect(replayReach(U, out.id, all.filter((d) => d.week > U.regWeeks))).toBe('out');
    });
    it(`${div ? 'divisional' : 'eight-team'}: changes touch only that team and never the input`, () => {
      const before = JSON.stringify(U), V = withDeltas(U, '1', [{ week: 1, gain: 10 }, { week: U.regWeeks + 1, gain: 5 }, { week: 99, gain: 5 }]);
      expect(JSON.stringify(U)).toBe(before);
      expect(V.reg[0]['1']).toBeCloseTo(U.reg[0]['1'] + 10, 2); expect(V.post[0]['1']).toBeCloseTo(U.post[0]['1'] + 5, 2); expect(V.reg[0]['2']).toBe(U.reg[0]['2']);
    });
    it(`${div ? 'divisional' : 'eight-team'}: title chances add up, are repeatable, and give more than one team a chance`, () => {
      const f = formOdds(U, 400)!, g = formOdds(U, 400)!;
      expect(f.sims).toBe(400); expect([...f.teams.values()].reduce((s, t) => s + t.ti, 0)).toBe(400);
      expect([...f.teams.values()].reduce((s, t) => s + t.po, 0)).toBe(400 * (div ? 6 : 4));
      expect([...f.teams]).toEqual([...g.teams]);
      expect([...f.teams.values()].filter((t) => t.ti > 0).length).toBeGreaterThan(1);
      expect(f.teams.get('1')!.ti).toBeGreaterThan(f.teams.get(String(U.teams.length))!.ti); // the strongest team wins more often than the weakest
    });
  }
  it('no title chances until the regular season is finished', () => { const U = season(true); expect(formOdds({ ...U, reg: U.reg.slice(0, 9) })).toBeNull(); });
  it('fast enough to run on a phone', () => { const U = season(true), t = Date.now(); formOdds(U, 2000); expect(Date.now() - t).toBeLessThan(4000); });
});

describe('could I have won: the plain answer never claims more than the numbers show', () => {
  it('the champion did', () => expect(answer({ ...base, champion: true, real: 'champion' }).answer).toBe('He did.'));
  it('an unfinished season is still being decided', () => expect(answer({ ...base, over: false }).answer).toBe('Still being decided.'));
  it('one move that wins the title is a yes', () => { const v = answer({ ...base, move: { text: 'One different starter: X (Week 16). Wins the title.', reach: 'champion' }, ti: 60, pct: '3%' }); expect(v.answer).toBe('Yes, with one change.'); expect(v.text).toContain('3%'); });
  it('best lineups that win it are a yes, and say no single move does', () => { const v = answer({ ...base, lineups: 'champion', move: { text: 'm', reach: 'playoffs' } }); expect(v.answer).toBe('Yes, with the right lineups.'); expect(v.text).toContain('No single move'); });
  it('a strong team with no move that wins it had a real shot', () => expect(answer({ ...base, ti: 400, pct: '20%' }).answer).toBe('He had a real shot.'));
  it('a move that only gets further says so, and does not promise a title', () => expect(answer({ ...base, move: { text: 'Makes the playoffs.', reach: 'playoffs' }, ti: 20 }).answer).toBe('Not the title, but further.'));
  it('a move that gets no further than he really got is not counted', () => expect(answer({ ...base, real: 'final', move: { text: 'x', reach: 'final' } }).answer).toBe('Not this year.'));
  it('nothing that changes anything is a no', () => { expect(answer({ ...base, ti: 4, pct: 'under 1%' }).answer).toBe('Not this year.'); expect(answer({ ...base, ti: 4, pct: 'under 1%' }).text).toContain('under 1%'); });
  it('without replays it only speaks about moves', () => expect(answer({ ...base, sims: 0 }).text).not.toContain('Replayed'));
});

import { cpuPick, type PoolPlayer } from '../lib/mockDraft';
import { dealWeight, packageValue, sidesValue } from '../lib/dealValue';
import { importRosters } from '../lib/season2021';
import { gameTone, pointsTone } from '../lib/playerNfl';

describe('4.4 mock draft: chaos picks', () => {
  const pool: PoolPlayer[] = Array.from({ length: 40 }, (_, i) => ({ id: `p${i}`, name: `P${i}`, pos: i % 4 === 0 ? 'QB' : 'WR', from: 'X', value: 9000 - i * 200, rookie: true }));
  const has = { QB: 3, K: 0, DEF: 0 }, seq = (seed: number) => { let s = seed; return () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; }; };
  const run = (lv: 0 | 1 | 2) => { const r = seq(5), out: number[] = []; for (let i = 0; i < 400; i++) out.push(pool.indexOf(cpuPick(pool, new Set(), has, 1, 7, lv, r)!)); return out; };
  it('following the board always takes the best player', () => expect(new Set(run(0))).toEqual(new Set([0])));
  it('some surprises stays inside the top three', () => { const x = run(1); expect(Math.max(...x)).toBeLessThanOrEqual(2); expect(new Set(x).size).toBe(3); });
  it('chaos reaches well past the top three, but still takes the best player more than any other', () => {
    const x = run(2), n = (k: number) => x.filter((v) => v === k).length;
    expect(Math.max(...x)).toBeGreaterThan(12); expect(x.filter((v) => v > 2).length).toBeGreaterThan(80); expect(n(0)).toBeGreaterThan(n(1)); expect(n(0)).toBeLessThan(260);
  });
  it('the class’s No. 1 prospect never falls, at any setting, even to a team short on quarterbacks', () => {
    const cls: PoolPlayer[] = [{ id: 'one', name: 'One', pos: 'WR', from: 'X', value: 4276, rookie: true, rank: 1 }, { id: 'qb', name: 'Qb', pos: 'QB', from: 'X', value: 4100, rookie: true, rank: 2 }, ...pool.map((p, i) => ({ ...p, value: 3500 - i * 50, rank: i + 3 }))];
    for (const lv of [0, 1, 2] as const) { const r = seq(9); for (let i = 0; i < 300; i++) expect(cpuPick(cls, new Set(), { QB: 0, K: 0, DEF: 0 }, 1, 7, lv, r)!.id).toBe('one'); }
    // once he is gone the surprises are back
    const r = seq(9), after = new Set<string>(); for (let i = 0; i < 300; i++) after.add(cpuPick(cls, new Set(['one']), { QB: 3, K: 0, DEF: 0 }, 1, 7, 2, r)!.id);
    expect(after.size).toBeGreaterThan(10);
    // a veteran worth more than him can still go ahead of him
    const vet: PoolPlayer = { id: 'vet', name: 'Vet', pos: 'RB', from: 'X', value: 6000, rookie: false };
    expect(cpuPick([vet, ...cls], new Set(), { QB: 3, K: 0, DEF: 0 }, 1, 7, 0, seq(1))!.id).toBe('vet');
  });
  it('the old on/off setting still works', () => { expect(pool.indexOf(cpuPick(pool, new Set(), has, 1, 7, false, seq(1))!)).toBe(0); expect(pool.indexOf(cpuPick(pool, new Set(), has, 1, 7, true, seq(1))!)).toBeLessThanOrEqual(2); });
});

describe('4.4 trade totals: one rule, with a premium for elite players', () => {
  it('a player at or under 7,000 counts as his number; above it he counts for more, up to half again at 10,000', () => {
    expect(dealWeight(5000)).toBe(5000); expect(dealWeight(7000)).toBe(7000); expect(dealWeight(10000)).toBe(15000);
    expect(dealWeight(9000)).toBeGreaterThan(11000); expect(dealWeight(9000)).toBeLessThan(12000); expect(dealWeight(0)).toBe(0); expect(dealWeight(-5)).toBe(0);
    for (let v = 0; v < 10000; v += 250) expect(dealWeight(v + 250)).toBeGreaterThan(dealWeight(v)); // never out of order
  });
  it('a pile of ordinary pieces does not outweigh a star', () => {
    const [star, pile] = sidesValue([[9995], [4457, 2498, 2117, 1635, 1249, 135]]); // the pile adds up to 12,091 on a straight sum
    expect(star).toBeGreaterThan(pile); expect(pile).toBeLessThan(12091);
  });
  it('two very good players can still beat one star, and even pieces stay even', () => {
    const [star, two] = sidesValue([[9000], [7000, 7000]]); expect(two).toBeGreaterThan(star);
    const [a, b] = sidesValue([[3000, 1000], [3000, 1000]]); expect(a).toBe(b);
    expect(packageValue([100])).toBe(100); expect(packageValue([50, 50])).toBeLessThan(100); expect(packageValue([])).toBe(0);
  });
});

describe('4.4 the 2021 rosters: the commissioner’s corrections are applied', () => {
  const leg = (asset: string, from: number | null, to: number | null) => ({ asset: `player:${asset}`, from, to });
  it('a player loaded onto the wrong team and then moved ends on the right one only', () => {
    const by = importRosters([
      { kind: 'import', season: '2022', ts: 1, legs: [leg('a', null, 1)] }, { kind: 'import', season: '2022', ts: 2, legs: [leg('b', null, 1)] }, { kind: 'import', season: '2022', ts: 3, legs: [leg('c', null, 2)] },
      { kind: 'import', season: '2022', ts: 10, legs: [leg('a', 1, null), leg('a', null, 2)] }, // moved from team 1 to team 2, as two halves
      { kind: 'import', season: '2022', ts: 11, legs: [leg('c', 2, 3)] },                       // moved in one piece
      { kind: 'import', season: '2022', ts: 12, legs: [leg('d', null, 3)] },
      { kind: 'waiver', season: '2022', ts: 20, legs: [leg('z', null, 1)] }, { kind: 'import', season: '2023', ts: 5, legs: [leg('y', null, 1)] }, // not part of the import
    ]);
    expect(by.get(1)).toEqual(['b']); expect(by.get(2)).toEqual(['a']); expect(by.get(3)!.sort()).toEqual(['c', 'd']);
    expect([...by.values()].flat().length).toBe(new Set([...by.values()].flat()).size); // nobody on two teams
  });
  it('the order of the events is what counts, not the order they arrive in', () => {
    const by = importRosters([{ kind: 'import', season: '2022', ts: 10, legs: [leg('a', 1, null), leg('a', null, 2)] }, { kind: 'import', season: '2022', ts: 1, legs: [leg('a', null, 1)] }]);
    expect(by.get(2)).toEqual(['a']); expect(by.has(1)).toBe(false);
  });
});

describe('4.4 colour on single-game numbers', () => {
  it('no targets is red, a big target game is deep green, an ordinary one has no colour', () => {
    expect(gameTone('rec_tgt', 0, 'WR')).toBe('bad'); expect(gameTone('rec_tgt', 3, 'WR')).toBe('low'); expect(gameTone('rec_tgt', 6, 'WR')).toBe(''); expect(gameTone('rec_tgt', 9, 'WR')).toBe('good'); expect(gameTone('rec_tgt', 13, 'WR')).toBe('great');
  });
  it('goes by position, and fewer is better for mistakes', () => {
    expect(gameTone('rec_tgt', 5, 'RB')).toBe('good'); expect(gameTone('rush_att', 5, 'RB')).toBe('bad'); expect(gameTone('rush_att', 5, 'WR')).toBe('');
    expect(gameTone('pass_int', 0, 'QB')).toBe('good'); expect(gameTone('pass_int', 3, 'QB')).toBe('bad'); expect(gameTone('pts_allow', 3, 'DEF')).toBe('great'); expect(gameTone('pts_allow', 35, 'DEF')).toBe('bad');
    expect(gameTone('rec_td', 0, 'WR')).toBe(''); expect(gameTone('rec_td', 2, 'TE')).toBe('great'); expect(gameTone('nope', 5, 'WR')).toBe(''); expect(gameTone('rec', null, 'WR')).toBe('');
  });
  it('points are judged against a starter at the position', () => { expect(pointsTone(30, 'WR')).toBe('great'); expect(pointsTone(2, 'WR')).toBe('bad'); expect(pointsTone(18, 'QB')).toBe(''); expect(pointsTone(null, 'QB')).toBe(''); });
});
