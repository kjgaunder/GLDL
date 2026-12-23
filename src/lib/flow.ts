// How one matchup unfolded, from its real scoring plays: the running score after every play, each lead change, the play
// that put the winner ahead for good, the biggest leads and the plays that mattered most.
import type { SMatchup } from './sleeper';
import { playTimeline, type PlayFile } from './plays';
import type { KnownPlay } from './live';

export interface FlowPoint { ts: number; a: number; b: number; /** the plays at this moment */ plays: KnownPlay[] }
export interface FlowWindow { from: number; name: string }
export interface Flow {
  points: FlowPoint[]; windows: FlowWindow[]; /** indexes into points */ leadChanges: number[];
  /** when the winner went ahead for good; null in a tie or when he led from his first points on */ won: number | null; wire: boolean;
  biggest: { a: number; b: number }; /** share of the scoring time each side led */ led: { a: number; b: number }; key: { i: number; play: KnownPlay; pid: string; side: 'a' | 'b'; pts: number }[];
}
const DAY = (ts: number, o: Intl.DateTimeFormatOptions) => new Date(ts).toLocaleString('en-US', { timeZone: 'America/New_York', ...o });
/** "Thu", "Sun 1 PM", "Sun 4 PM", "Sun night", "Mon": the set of games a play belongs to, by its game's kickoff. */
export function windowName(kick: number): string {
  const d = DAY(kick, { weekday: 'short' }), h = Number(DAY(kick, { hour: 'numeric', hour12: false }));
  if (d !== 'Sun') return h >= 18 || d === 'Mon' || d === 'Thu' ? d : `${d} ${h > 12 ? h - 12 : h} ${h >= 12 ? 'PM' : 'AM'}`;
  return h >= 19 ? 'Sun night' : h >= 15 ? 'Sun 4 PM' : h >= 12 ? 'Sun 1 PM' : 'Sun morning';
}

export function flowOf(f: PlayFile, ma: SMatchup, mb: SMatchup, name: (pid: string) => string): Flow | null {
  const { snaps, plays } = playTimeline(f, [ma, mb], name); if (snaps.length < 3) return null;
  const at = new Map<number, KnownPlay[]>(); for (const p of plays) at.set(p.ts, [...(at.get(p.ts) ?? []), p]);
  const points: FlowPoint[] = []; let pa = NaN, pb = NaN;
  for (const s of snaps) { const a = s.teams.find((t) => t.r === ma.roster_id)!.p, b = s.teams.find((t) => t.r === mb.roster_id)!.p; if (a === pa && b === pb) continue; pa = a; pb = b; points.push({ ts: s.ts, a, b, plays: at.get(s.ts) ?? [] }); }
  if (points.length < 3) return null;
  const kicks = [...new Set(f.games.map((g) => (f.base + g[2]) * 1000))].sort((x, y) => x - y);
  const windows: FlowWindow[] = []; points.forEach((p, i) => { const k = [...kicks].reverse().find((x) => x <= p.ts + 60_000) ?? kicks[0]; const n = windowName(k); if (windows[windows.length - 1]?.name !== n) windows.push({ from: i, name: n }); });
  const sign = (p: FlowPoint) => Math.sign(Math.round((p.a - p.b) * 100));
  const leadChanges: number[] = []; let cur = 0; points.forEach((p, i) => { const s = sign(p); if (!s) return; if (cur && s !== cur) leadChanges.push(i); cur = s; });
  const end = sign(points[points.length - 1]); let won: number | null = null;
  if (end) { let i = points.length - 1; while (i > 0 && sign(points[i - 1]) === end) i--; won = i; }
  const wire = !leadChanges.length;
  const led = { a: 0, b: 0 }; for (let i = 0; i < points.length - 1; i++) { const d = Math.min(12 * 60_000, points[i + 1].ts - points[i].ts), s = sign(points[i]); if (s > 0) led.a += d; else if (s < 0) led.b += d; }
  const tot = led.a + led.b || 1;
  const sa = new Set(ma.starters ?? []), sb = new Set(mb.starters ?? []);
  const key: Flow['key'] = []; points.forEach((p, i) => { for (const play of p.plays) if (!play.quiet) for (const x of play.parts) { const side = sa.has(x.pid) ? 'a' : sb.has(x.pid) ? 'b' : null; if (side && x.pts >= 4) key.push({ i, play, pid: x.pid, side, pts: x.pts }); } });
  return { points, windows, leadChanges, won, wire, biggest: { a: Math.max(0, ...points.map((p) => p.a - p.b)), b: Math.max(0, ...points.map((p) => p.b - p.a)) }, led: { a: led.a / tot, b: led.b / tot }, key: key.sort((x, y) => y.pts - x.pts || x.i - y.i) };
}
