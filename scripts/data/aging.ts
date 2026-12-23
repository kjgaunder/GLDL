// What really happens to market value as players age: every player worth 700+ at any quarter since January 2022, and what
// the market said one and two years later. Grouped by position and age, smoothed over neighboring ages. Picks get the same
// treatment by round: what the round's average price became a year later, or what the player GLDL took with it was worth.
// The trade and rebuild tools use it instead of guesses.
import type { ValueBook } from '../../src/lib/valueBook';
import type { AgingFile, Row } from '../../src/lib/aging';

const Y = 365.25 * 864e5, r2 = (x: number) => Math.round(x * 100) / 100;
export interface Taken { season: string; round: number; pid: string; ts: number; teams: number }
export function aging(book: ValueBook, now: number, pos: (p: string) => string, born: (p: string) => number | null, taken: Taken[], built: string): AgingFile {
  const make = (years: number) => Object.fromEntries(['QB', 'RB', 'WR', 'TE'].map((p) => {
    const by = new Map<number, { r: number; w: number }[]>();
    for (let ts = Date.UTC(2022, 0, 15); ts + years * Y < now; ts += 91 * 864e5) for (const pid of book.names) { if (pos(pid) !== p) continue; const b = born(pid), v = b ? book.at(pid, ts) : 0; if (!b || v < 700) continue; const a = Math.floor((ts - b) / Y); by.set(a, [...(by.get(a) ?? []), { r: book.at(pid, ts + years * Y) / v, w: v }]); }
    const ages = [...by.keys()].sort((a, b) => a - b), out: Record<string, Row> = {};
    for (const a of ages) { const l = [-1, 0, 1].flatMap((d) => (by.get(a + d) ?? []).map((x) => ({ r: x.r, w: x.w * (d ? 0.5 : 1), k: d ? 0.5 : 1 }))), n = l.reduce((s, x) => s + x.k, 0); if (n < 10) continue; const s = l.map((x) => x.r).sort((x, y) => x - y), q = (f: number) => s[Math.min(s.length - 1, Math.floor(f * s.length))]; out[a] = [r2(l.reduce((t, x) => t + x.r * x.w, 0) / l.reduce((t, x) => t + x.w, 0)), r2(q(0.25)), r2(q(0.75)), Math.round(n)]; }
    return [p, out];
  }));
  // picks a year from now: 'near' when the draft comes first (so it's a rookie by then), 'far' when it's still a pick
  const pick = (far: boolean) => Object.fromEntries([1, 2, 3].map((r) => {
    const l: number[] = []; for (const d of taken) { if (d.round !== r) continue; for (let ts = Date.UTC(2022, 0, 15); ts + Y < now; ts += 91 * 864e5) { const wait = (d.ts - ts) / Y; if (far ? wait <= 1 || wait > 2 : wait <= 0.1 || wait > 1) continue; const v = book.pick(d.season, r, null, ts, d.teams); if (v > 0) l.push((far ? book.pick(d.season, r, null, ts + Y, d.teams) : book.at(d.pid, ts + Y)) / v); } }
    const s = l.sort((a, b) => a - b), q = (f: number) => r2(s[Math.min(s.length - 1, Math.floor(f * s.length))] ?? 1); return [r, [r2(s.reduce((a, b) => a + b, 0) / Math.max(1, s.length)), q(0.25), q(0.75), s.length] as Row];
  }));
  return { v: 1, built, one: make(1), two: make(2), near: pick(false), far: pick(true) };
}
