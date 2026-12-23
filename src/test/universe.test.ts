import { describe, expect, it } from 'vitest';
import { altSchedule, playSeason, simulateUniverse, swings, winRange, type UniInput } from '../lib/universe';
import { mulberry32, spacingErrors, type Pair } from '../lib/schedule';
import { HISTORY } from '../data/history';

const meet = (s: Pair[][]) => { const m = new Map<string, number>(); for (const [a, b] of s.flat()) { const k = [a, b].sort().join('|'); m.set(k, (m.get(k) ?? 0) + 1); } return m; };
/** A made-up season: every team scores around its own level, so there is a clear order of strength. */
function season(divisional: boolean): UniInput {
  const n = divisional ? 10 : 8, W = divisional ? 14 : 13, rng = mulberry32(7), ids = Array.from({ length: n }, (_, i) => String(i + 1));
  const wk = () => Object.fromEntries(ids.map((id, i) => [id, Math.round((150 - i * 6 + rng() * 60) * 100) / 100]));
  const U: UniInput = { season: divisional ? '2026' : '2024', teams: ids.map((id, i) => ({ id, div: divisional ? ((i % 2) + 1) as 1 | 2 : null })), regWeeks: W, reg: Array.from({ length: W }, wk), post: Array.from({ length: divisional ? 3 : 4 }, wk), real: divisional ? [[['1', '2'], ['3', '5'], ['4', '6'], ['7', '8'], ['9', '10']]] : [], divisional, headToHead: divisional, punish: divisional ? 'toilet' : 'last' };
  U.real = altSchedule(U, 99)!; return U;
}

describe('alternate schedules', () => {
  it('eight-team seasons: all seven opponents, then the first six again in order', () => {
    const U = season(false);
    for (let k = 0; k < 50; k++) {
      const s = altSchedule(U, k)!; expect(s).toHaveLength(13);
      for (const w of s) expect(new Set(w.flat()).size).toBe(8);
      const m = [...meet(s).values()]; expect(m.filter((x) => x === 2)).toHaveLength(24); expect(m.filter((x) => x === 1)).toHaveLength(4);
      for (let w = 7; w < 13; w++) expect(s[w]).toEqual(s[w - 7]);
    }
  });
  it('divisional seasons: the rivalry week, division opponents twice, everyone else once, three weeks between rematches', () => {
    const U = season(true), div = (id: string) => U.teams.find((t) => t.id === id)!.div;
    for (let k = 0; k < 50; k++) {
      const s = altSchedule(U, k)!; expect(s).toHaveLength(14); expect(s[0]).toEqual(U.real[0]);
      for (const w of s) expect(new Set(w.flat()).size).toBe(10);
      const rest = meet(s.slice(1)); for (const [k2, n] of rest) { const [a, b] = k2.split('|'); expect(n).toBe(div(a) === div(b) ? 2 : 1); } expect(rest.size).toBe(45);
      expect(spacingErrors(s, { minGap: 3 })).toEqual([]);
    }
  });
  it('the same number always gives the same season', () => { const U = season(true); expect(altSchedule(U, 41)).toEqual(altSchedule(U, 41)); expect(altSchedule(U, 41)).not.toEqual(altSchedule(U, 42)); });
});

describe('a season played out', () => {
  it('keeps every real score and hands out one win a game', () => {
    for (const d of [false, true]) { const U = season(d), p = playSeason(U, altSchedule(U, 5)!); expect(p.table.reduce((s, t) => s + t.w, 0)).toBe(U.regWeeks * (U.teams.length / 2)); for (const t of p.table) expect(t.pf).toBeCloseTo(U.reg.reduce((s, w) => s + w[t.id], 0), 1); }
  });
  it('old format: top four, two-week rounds, last place punished', () => {
    const U = season(false), p = playSeason(U, U.real), o = p.table.map((t) => t.id), two = (id: string, w: number) => U.post[w][id] + U.post[w + 1][id];
    expect(p.playoffs).toEqual(o.slice(0, 4)); expect(p.byes).toEqual([]); expect(p.punished).toBe(o[7]);
    const a = two(o[0], 0) > two(o[3], 0) ? o[0] : o[3], b = two(o[1], 0) > two(o[2], 0) ? o[1] : o[2]; expect(p.champion).toBe(two(a, 2) > two(b, 2) ? a : b);
    expect(p.games.find((g) => g.name === 'Championship')!.weeks).toEqual([16, 17]);
  });
  it('divisional format: top three in each division, a bye for each winner, a final between divisions', () => {
    const U = season(true), p = playSeason(U, U.real), div = (id: string | null) => U.teams.find((t) => t.id === id)!.div;
    expect(p.playoffs).toHaveLength(6); expect(p.byes).toHaveLength(2); expect(div(p.champion)).not.toBe(div(p.runnerUp)); expect(p.toilet).toHaveLength(2); expect(p.toilet).toContain(p.punished);
    expect(p.playoffs).not.toContain(p.punished);
  });
  it('names no champion before the playoffs are over', () => { const U = season(true); U.post = U.post.slice(0, 1); const p = playSeason(U, U.real); expect(p.champion).toBeNull(); expect(p.punished).toBeNull(); expect(p.playoffs).toHaveLength(6); });
});

describe('the universe', () => {
  it('adds up, stays inside the proven limits and repeats exactly', () => {
    for (const d of [false, true]) {
      const U = season(d), u = simulateUniverse(U, 200, 1), slots = d ? 6 : 4;
      expect(u.sims).toBe(200); expect(u.teams.reduce((s, t) => s + t.po, 0)).toBe(200 * slots); expect(u.teams.reduce((s, t) => s + t.ti, 0)).toBe(200); expect(u.teams.reduce((s, t) => s + t.fin, 0)).toBe(400); expect(u.teams.reduce((s, t) => s + t.pun, 0)).toBe(200);
      for (const t of u.teams) { expect(t.hist.reduce((a, b) => a + b, 0)).toBe(200); expect(t.best).toBeGreaterThanOrEqual(t.bestSeen); expect(t.worst).toBeLessThanOrEqual(t.worstSeen); expect(playSeason(U, altSchedule(U, t.seeds.best)!).table.find((x) => x.id === t.id)!.w).toBe(t.bestSeen); }
      expect(simulateUniverse(U, 200, 1)).toEqual(u);
    }
  });
  it('the most wins an eight-team schedule can give is exact', () => {
    // checked the long way: every order of the seven opponents
    const U = season(false), perms = (xs: string[]): string[][] => (xs.length < 2 ? [xs] : xs.flatMap((x, i) => perms([...xs.slice(0, i), ...xs.slice(i + 1)]).map((p) => [x, ...p])));
    for (const id of ['1', '4', '8']) { const w = perms(U.teams.map((t) => t.id).filter((x) => x !== id)).map((p) => U.reg.reduce((s, r, k) => s + (r[id] > r[p[k % 7]] ? 1 : 0), 0)); expect(winRange(U, id)).toEqual([Math.min(...w), Math.max(...w)]); }
  });
  it('a week that swings a record is a result its score did not deserve', () => { const U = season(false), s = swings(U, '1'); for (const x of s) expect(Math.abs(x.d)).toBeLessThanOrEqual(1); expect(s.map((x) => Math.abs(x.d))).toEqual([...s.map((x) => Math.abs(x.d))].sort((a, b) => b - a)); });
});

describe('written league history', () => {
  it('has as many wins as games in every season with full records', () => { for (const h of HISTORY) { const r = h.standings.filter((x) => x.wins != null); if (r.length !== h.teams) continue; const w = r.reduce((s, x) => s + x.wins!, 0), l = r.reduce((s, x) => s + x.losses!, 0); expect(w, h.season).toBe(l); } });
});
