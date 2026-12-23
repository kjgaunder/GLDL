// Time bombs: the rules on made-up careers, the forecast's arithmetic, and the saved file against the league's own history.
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { alike, best, byAge, chanceOf, fit, forecast, goneAt, OLD, signs, usual, within, BPOS, type Line, type Row } from '../lib/bombMath';
import { blast, fuse, fuseOf, handling, type BombFile, type WentOff } from '../lib/bombs';
import type { GmFile } from '../lib/gm';

const career = (o: Record<number, [number, number, number]>) => (id: string, y: number): Line | undefined => (id === 'a' && o[y] ? { g: o[y][0], ppg: o[y][1], rk: o[y][2] } : undefined);
describe('the fall', () => {
  // a star back: 22 a game for two years, 13 the next, never the same
  const at = career({ 2021: [16, 21.5, 3], 2022: [17, 21.9, 1], 2023: [14, 13.2, 20], 2024: [12, 11, 30], 2025: [2, 6.5, 999] });
  it('his usual is his last two full seasons, and he had to be a starter', () => {
    expect(usual(at, 'a', 'RB', 2023)!.ppg).toBeCloseTo(21.7, 5); expect(usual(at, 'a', 'RB', 2023)!.rk).toBe(1);
    expect(usual(career({ 2022: [16, 5, 80] }), 'a', 'RB', 2023)).toBeNull(); // never a starter
    expect(usual(career({ 2022: [5, 20, 999] }), 'a', 'RB', 2023)).toBeNull(); // too few games to say
  });
  it('is the first season he never gets back from', () => { expect(goneAt(at, 'a', 21.7, 2022, 2024)).toBe(2023); expect(best(at, 'a', 2025, 2025)).toBe(0); });
  it('one bad or hurt year he comes back from is not it', () => {
    expect(goneAt(career({ 2024: [4, 12, 999], 2025: [17, 24.5, 1] }), 'a', 22.7, 2023, 2024)).toBeNull();
    expect(goneAt(career({ 2024: [16, 12, 25], 2025: [16, 19, 6] }), 'a', 20, 2023, 2024)).toBeNull();
  });
  it('reads the four signs, and knows when he has already fallen', () => {
    const s = signs(at, 'a', 'RB', 27, 2022)!; expect(s.fell).toBe(false); expect(s.x[0]).toBe(27); expect(s.x[1]).toBe(0); expect(s.x[2]).toBeCloseTo(21.9 / 21.5, 5); expect(s.x[3]).toBe(0);
    expect(signs(at, 'a', 'RB', 28, 2023)!.fell).toBe(true);
    // half a season played: missed games are counted on a full one's scale
    expect(signs(career({ 2024: [16, 15, 10], 2025: [6, 15, 999] }), 'a', 'RB', 28, 2025, 2)!.x[3]).toBe(4);
  });
  it('is unknown until enough seasons have passed', () => { const r = { t: 2023, seen: 2024, gone: null } as Row; expect(within(r, 1)).toBe(0); expect(within(r, 2)).toBeNull(); expect(within({ ...r, gone: 2024 }, 1)).toBe(1); });
});
describe('the forecast', () => {
  const rows: Row[] = Array.from({ length: 600 }, (_, i) => { const age = 22 + (i % 14), t = 2000 + (i % 20), off = (i * 7919) % 100 < (age - 20) * 6; return { id: `p${i}`, pos: BPOS[i % 4], t, age, u: 12, x: [age, 1.5, 1, 2], gone: off ? t + 1 : null, seen: 2024 }; });
  it('learns that older is riskier', () => { const f = fit(rows.map((r) => r.x), rows.map((r) => within(r, 1)!)); expect(chanceOf(f, [34, 1.5, 1, 2])).toBeGreaterThan(chanceOf(f, [24, 1.5, 1, 2]) + 0.3); const mean = rows.reduce((s, r) => s + chanceOf(f, r.x), 0) / rows.length, real = rows.filter((r) => r.gone).length / rows.length; expect(mean).toBeCloseTo(real, 2); });
  it('is tested on seasons it did not learn from', () => { const F = forecast(rows); expect(F.test.reduce((s, x) => s + x[2], 0)).toBe(rows.filter((r) => Math.floor(r.age) >= OLD[r.pos]).length); for (const [a, b, n, said] of F.test) if (n) { expect(said).toBeGreaterThanOrEqual(a); expect(said).toBeLessThanOrEqual(b); } });
  it('finds the players most like him, never himself, each once', () => { const l = alike([...rows, { ...rows[0], t: 2010 }], { ...rows[0] }); expect(l).toHaveLength(4); expect(l.some((r) => r.id === rows[0].id)).toBe(false); expect(new Set(l.map((r) => r.id)).size).toBe(4); });
  it('smooths the share by age', () => { const l = byAge(rows, 'RB', 22, 35); expect(l.length).toBeGreaterThan(5); for (const [, s] of l) { expect(s).toBeGreaterThanOrEqual(0); expect(s).toBeLessThanOrEqual(1); } });
});
describe('the fuse', () => {
  it('is the wait until it is more likely than not', () => { expect(fuse([0.5, 0.7, 0.8, 0.9])).toBe(1); expect(fuse([0.2, 0.8, 0.9, 0.95])).toBeCloseTo(1.5, 5); expect(fuse([0.1, 0.2, 0.3, 0.4])).toBe(5); expect(fuse([0.8, 0.9, 1, 1])).toBeCloseTo(0.625, 3); });
  it('has a word for each length', () => { expect(fuseOf([0.9, 1, 1, 1])[1]).toBe('Almost out'); expect(fuseOf([0.3, 0.7, 0.8, 0.9])[1]).toBe('Short fuse'); expect(fuseOf([0.1, 0.4, 0.7, 0.9])[1]).toBe('Lit'); expect(fuseOf([0.1, 0.2, 0.3, 0.4])[1]).toBe('Long fuse'); });
  it('counts who was holding and who got out', () => { const x = { held: 'a', out: [{ m: 'b', id: '1' }, { m: 'c', id: null }, { m: 'a', id: '2' }] } as WentOff, h = handling([x]); expect(h.find((y) => y.m === 'a')).toMatchObject({ held: [x], out: [] }); expect(h.find((y) => y.m === 'b')!.out).toHaveLength(1); expect(h.some((y) => y.m === 'c')).toBe(false); });
});
const F = 'public/data/bombs.json';
describe.skipIf(!existsSync(F))('the saved file', () => {
  const f = JSON.parse(readFileSync(F, 'utf8')) as BombFile, gm = JSON.parse(readFileSync('public/data/gm.json', 'utf8')) as GmFile, all = [...f.off, ...f.alarms];
  it('has fuses that only get shorter with time, on players old enough', () => { expect(f.now.length).toBeGreaterThan(5); for (const t of f.now) { expect(t.age, t.p).toBeGreaterThanOrEqual(OLD[t.pos]); t.gone.reduce((a, b) => { expect(b).toBeGreaterThanOrEqual(a); return b; }, 0); expect(t.rid).toBeGreaterThan(0); expect(blast(t)).toBeGreaterThan(0); expect(t.like.length).toBeGreaterThan(2); } });
  it('never lists a player as ticking and gone', () => { const gone = new Set(f.off.map((x) => x.p)); for (const t of f.now) expect(gone.has(t.p), t.p).toBe(false); expect(gone.size).toBe(f.off.length); });
  it('everyone who went off really dropped', () => { for (const x of f.off) { expect(x.age).toBeGreaterThanOrEqual(OLD[x.pos]); if (x.g >= 6) expect(x.ppg!, `${x.p} ${x.s}`).toBeLessThanOrEqual(x.usual * 0.65 + 0.11); if (x.since != null && x.g < 6) expect(x.since).toBeLessThanOrEqual(x.usual * 0.65 + 0.11); } });
  it('every way out is a real trade, by a manager in the league’s history', () => { const ids = new Set(gm.trades.map((t) => t.id)), who = new Set(gm.managers.map((m) => m.m)); for (const x of all) { if (x.held) expect(who.has(x.held), x.held).toBe(true); for (const o of x.out) { if (o.id) expect(ids.has(o.id), o.id).toBe(true); expect(who.has(o.m)).toBe(true); expect(o.m).not.toBe(x.held); } } });
  it('the forecast matched what happened, within ten points, wherever there are enough players', () => { for (const [, , n, said, was] of f.test) if (n >= 60) expect(Math.abs(said - was)).toBeLessThan(0.1); });
});
