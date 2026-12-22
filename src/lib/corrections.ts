// Score corrections: what changed after a week's games were over. The baseline is the last saved
// GLDL LIVE snapshot before the Tuesday 4 AM (Eastern) after the week's first snapshot; every later
// snapshot, then Sleeper's current numbers, is compared with it player by player.
import type { Snap } from './live';
import { units } from './needToWin';

const TZ = 'America/Detroit';
const fmt = new Intl.DateTimeFormat('en-US', { timeZone: TZ, weekday: 'short', hour: 'numeric', hourCycle: 'h23' });
const parts = (ts: number) => { const p = Object.fromEntries(fmt.formatToParts(new Date(ts)).map((x) => [x.type, x.value])); return { day: p.weekday as string, hour: Number(p.hour) % 24 }; };

/** The first Tuesday 4:00 AM Eastern after `ts` (to the hour). */
export function cutoffAfter(ts: number): number {
  let t = Math.ceil(ts / 3_600_000) * 3_600_000;
  for (let i = 0; i < 24 * 8; i++, t += 3_600_000) { const p = parts(t); if (p.day === 'Tue' && p.hour === 4) return t; }
  return t;
}

export interface Final { r: number; p: number; pp: Record<string, number> }
export interface PChange { ts: number | null; r: number; pid: string; before: number; after: number }
export interface MChange { m: number; a: number; b: number; base: [number, number]; final: [number, number]; flipped: boolean; changes: PChange[] }
export interface Corrections { ready: boolean; cutoff: number; baselineTs: number | null; changes: PChange[]; matchups: MChange[]; checks: number; lastCheck: number | null }

const r2 = (x: number) => Math.round(x * 100) / 100;
const winner = (a: number, b: number) => (a > b ? 'a' : b > a ? 'b' : 't');

/** `snaps` for one week in time order; `final` is Sleeper's matchups now (null if not loaded). */
export function corrections(snaps: Snap[], final: Final[] | null, now = Date.now()): Corrections {
  const empty = (cutoff: number): Corrections => ({ ready: false, cutoff, baselineTs: null, changes: [], matchups: [], checks: 0, lastCheck: null });
  if (!snaps.length) return empty(0);
  const cutoff = cutoffAfter(snaps[0].ts);
  if (now < cutoff) return empty(cutoff);
  const before = snaps.filter((s) => s.ts < cutoff);
  const base = before[before.length - 1] ?? snaps[0];
  const after = snaps.filter((s) => s.ts > base.ts);
  const seq: { ts: number | null; teams: Final[] }[] = [{ ts: base.ts, teams: base.teams }, ...after.map((s) => ({ ts: s.ts, teams: s.teams })), ...(final ? [{ ts: null, teams: final }] : [])];
  const changes: PChange[] = [];
  for (let i = 1; i < seq.length; i++) {
    for (const t of seq[i].teams) {
      const prev = seq[i - 1].teams.find((x) => x.r === t.r); if (!prev) continue;
      for (const pid of new Set([...Object.keys(prev.pp), ...Object.keys(t.pp)])) {
        const a = prev.pp[pid] ?? 0, b = t.pp[pid] ?? 0;
        if (Math.abs(a - b) >= 0.005) changes.push({ ts: seq[i].ts, r: t.r, pid, before: r2(a), after: r2(b) });
      }
    }
  }
  const last = seq[seq.length - 1].teams;
  const ids = [...new Set(base.teams.map((t) => t.m).filter((m): m is number => m != null))];
  const matchups: MChange[] = [];
  for (const m of ids) {
    const [A, B] = base.teams.filter((t) => t.m === m); if (!A || !B) continue;
    const fa = last.find((t) => t.r === A.r)?.p ?? A.p, fb = last.find((t) => t.r === B.r)?.p ?? B.p;
    const ch = changes.filter((c) => c.r === A.r || c.r === B.r);
    if (!ch.length && r2(fa) === r2(A.p) && r2(fb) === r2(B.p)) continue;
    matchups.push({ m, a: A.r, b: B.r, base: [A.p, B.p], final: [fa, fb], flipped: winner(A.p, B.p) !== winner(fa, fb), changes: ch });
  }
  matchups.sort((x, y) => Number(y.flipped) - Number(x.flipped) || y.changes.length - x.changes.length);
  return { ready: true, cutoff, baselineTs: base.ts, changes, matchups, checks: after.length, lastCheck: after.length ? after[after.length - 1].ts : null };
}

/** The likeliest single stat change behind a points change, e.g. "2 fewer yards" (a guess; labeled as one). */
export function likelyStat(delta: number, pos: string, sc: Record<string, number>): string | null {
  const d = Math.abs(delta);
  if (d < 0.005) return null;
  const us = units(sc).filter((u) => !pos || u.pos.includes(pos));
  // whole numbers of one stat, preferring the smallest believable count (yards in bulk, touchdowns, catches)
  for (const u of us.sort((a, b) => b.value - a.value)) {
    const n = d / u.value;
    if (Math.abs(n - Math.round(n)) < 1e-6 && Math.round(n) >= 1 && Math.round(n) <= (/yd/.test(u.key) ? 60 : 3)) {
      const k = Math.round(n); const word = /yd/.test(u.key) ? (k === 1 ? 'yard' : 'yards') : k === 1 ? u.one : u.label;
      return `${k} ${delta < 0 ? 'fewer' : 'more'} ${word.replace(/^rushing or receiving /, '')}`;
    }
  }
  return null;
}

const LINE: [string, string][] = [['pass_yd', 'pass yds'], ['pass_td', 'pass TD'], ['pass_int', 'INT'], ['rush_yd', 'rush yds'], ['rush_td', 'rush TD'], ['rec', 'rec'], ['rec_yd', 'rec yds'], ['rec_td', 'rec TD'], ['fgm', 'FG'], ['xpm', 'XP'], ['def_td', 'def TD'], ['sack', 'sacks'], ['int', 'INT'], ['fum_lost', 'fum lost']];
/** A short stat line from Sleeper's weekly stats, e.g. "59 rush yds · 1 rush TD · 3 rec". */
export function statLine(st: Record<string, number> | undefined): string | null {
  if (!st) return null;
  const parts = LINE.filter(([k]) => (st[k] ?? 0) !== 0).map(([k, l]) => `${st[k]} ${l}`);
  return parts.length ? parts.join(' · ') : null;
}
