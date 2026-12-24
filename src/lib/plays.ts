// Real scoring plays for a finished GLDL week (nflverse play-by-play, scored with the league's own settings for that
// season). Turns the week's file into the same score snapshots and plays GLDL LIVE uses, so any week can be replayed.
import type { SMatchup } from './sleeper';
import { snapFrom, type KnownPlay, type Snap } from './live';
import { dataFile } from './nflData';

export interface PlayFile {
  v: number; season: string; week: number; base: number;
  /** home, away, kickoff, end (seconds after `base`), home score, away score */
  games: [string, string, number, number, number, number][];
  ids: string[];
  /** seconds after base, game, quarter, clock, [player, points ×100, what, yards, …], [scorer, passer, how] on touchdowns */
  plays: [number, number, number, string, (number | string)[], [string, string, string?]?][];
}
export interface WeekPlay { id: string; ts: number; g: number; q: number; clk: string; parts: { pid: string; pts: number; c: string; yds: number }[]; who?: [string, string, string?] }

export const playsName = (season: string, week: number) => `plays/${season}-${String(week).padStart(2, '0')}.json`;
export const loadPlays = (season: string, week: number) => dataFile<PlayFile>(playsName(season, week));

export function unpack(f: PlayFile): WeekPlay[] {
  return f.plays.map(([t, g, q, clk, flat, who], i) => {
    const parts: WeekPlay['parts'] = [];
    for (let k = 0; k < flat.length; k += 4) parts.push({ pid: f.ids[flat[k] as number], pts: (flat[k + 1] as number) / 100, c: String(flat[k + 2]), yds: flat[k + 3] as number });
    return { id: `${f.season}-${f.week}-${i}`, ts: (f.base + t) * 1000, g, q, clk, parts, who };
  });
}

/** Every rostered player's best plays of a season: week, quarter, clock, points ×100, what, yards, "AWAY@HOME", the other player. */
export interface BigFile { v: number; season: string; week: number; p: Record<string, [number, number, string, number, string, number, string, string][]> }
export const loadBig = (season: string) => dataFile<BigFile>(`big/${season}.json`);

const y = (n: number) => `${n}-yard`;
/** What one player did, in a few words ("12-yard catch"). */
export function did(c: string, yds: number): string {
  switch (c) {
    case 'R': return `${y(yds)} touchdown run`; case 'C': return `${y(yds)} touchdown catch`; case 'P': return `${y(yds)} touchdown pass`;
    case 'r': return yds < 0 ? `run for a loss of ${-yds}` : `${y(yds)} run`; case 'c': return yds < 0 ? `catch for a loss of ${-yds}` : `${y(yds)} catch`; case 'p': return yds < 0 ? `pass for a loss of ${-yds}` : `${y(yds)} pass`;
    case 'i': return 'interception thrown'; case 'f': return 'fumble lost'; case 'g': return `${y(yds)} field goal`; case 'G': return `missed ${y(yds)} field goal`;
    case 'x': return 'extra point'; case 'X': return 'missed extra point'; case '2': return 'two-point conversion'; case 'k': return 'return touchdown'; case 'q': return 'fumble recovered for a touchdown';
    case 's': return 'sack'; case 'n': return 'interception'; case 'm': return 'fumble recovery'; case 'o': return 'forced fumble'; case 'y': return 'safety'; case 'b': return 'blocked kick';
    case 'd': return 'touchdown'; case 'u': return 'forced punt'; case 'a': return 'points and yards allowed'; case 'z': return 'final stat adjustment';
    default: return '';
  }
}
const isTeam = (pid: string) => /^[A-Z]{2,3}$/.test(pid);

/** The play as a sentence, led by the player who scored or gained the most. */
export function playText(p: WeekPlay, name: (pid: string) => string): string {
  const scorer = p.parts.find((x) => x.c === 'C' || x.c === 'R' || x.c === 'k' || x.c === 'q') ?? null, passer = p.parts.find((x) => x.c === 'P');
  const nice = (n: string) => n.replace(/^([A-Z][A-Za-z'’-]*)\.(?=\S)/, '$1. ');
  if (scorer?.c === 'C') return `${name(scorer.pid)} ${did('C', scorer.yds)}${passer ? ` from ${name(passer.pid)}` : p.who?.[1] ? ` from ${nice(p.who[1])}` : ''}`;
  if (passer) return `${name(passer.pid)} ${did('P', passer.yds)}${p.who?.[0] ? ` to ${nice(p.who[0])}` : ''}`;
  const lead = scorer ?? p.parts.find((x) => x.c === 'd') ?? [...p.parts].sort((a, b) => Math.abs(b.pts) - Math.abs(a.pts))[0];
  const how: Record<string, string> = { int: 'interception return', fum: 'fumble return', kr: 'kickoff return', pr: 'punt return', blk: 'blocked kick return' };
  if (lead.c === 'd' && p.who?.[2] && how[p.who[2]]) return `${p.who[0] ? `${nice(p.who[0])} ` : ''}${how[p.who[2]]} touchdown for the ${name(lead.pid)}`;
  const w = did(lead.c, lead.yds);
  return isTeam(lead.pid) ? `${name(lead.pid)}: ${w}` : `${name(lead.pid)} ${w}`;
}

/** The week as LIVE sees it: a snapshot after every play, and the plays themselves. The last snapshot is Sleeper's
 *  official result exactly. */
export function playTimeline(f: PlayFile, ms: SMatchup[], name: (pid: string) => string): { snaps: Snap[]; plays: KnownPlay[] } {
  const final = snapFrom(ms, 0);
  const rows = unpack(f), first = rows[0]?.ts ?? f.base * 1000;
  const owner = new Map<string, number>(); final.teams.forEach((t, i) => { for (const p of Object.keys(t.pp)) owner.set(p, i); for (const p of t.s) if (!owner.has(p)) owner.set(p, i); });
  let cur: Snap = { ts: first - 60_000, teams: final.teams.map((t) => ({ ...t, p: 0, pp: Object.fromEntries(Object.keys(t.pp).map((p) => [p, 0])) })) };
  const snaps: Snap[] = [cur], plays: KnownPlay[] = [];
  const starts = final.teams.map((t) => new Set(t.s)), sum = final.teams.map(() => 0);
  for (let i = 0; i < rows.length;) {
    const ts = rows[i].ts; const touched = new Map<number, Record<string, number>>();
    for (; i < rows.length && rows[i].ts === ts; i++) {
      const p = rows[i]; const mine = p.parts.filter((x) => owner.has(x.pid));
      for (const x of mine) {
        const k = owner.get(x.pid)!; let pp = touched.get(k); if (!pp) { pp = { ...cur.teams[k].pp }; touched.set(k, pp); }
        pp[x.pid] = Math.round(((pp[x.pid] ?? 0) + x.pts) * 100) / 100;
        if (starts[k].has(x.pid)) sum[k] = Math.round((sum[k] + x.pts) * 100) / 100;
      }
      if (mine.length) {
        const adj = mine.every((x) => x.c === 'z'), open = p.q === 1 && p.clk === '15:00' && mine.every((x) => x.c === 'a');
        const g = f.games[p.g];
        plays.push({ id: p.id, ts, quiet: adj || open || undefined, td: !adj && p.parts.some((x) => /[RCPkqd]/.test(x.c)), text: open ? 'Defenses open with points for allowing nothing yet' : adj ? (mine.some((x) => starts[owner.get(x.pid)!].has(x.pid)) ? 'Official stats settled after the game' : 'Bench points added at the end of the game') : playText({ ...p, parts: mine }, name),
          clock: adj || open ? undefined : `${g ? `${g[1]} at ${g[0]} · ` : ''}${p.q > 4 ? 'OT' : `Q${p.q}`} ${p.clk}`, parts: mine.map((x) => ({ pid: x.pid, pts: x.pts, what: did(x.c, x.yds) })) });
      }
    }
    cur = { ts, teams: cur.teams.map((t, k) => (touched.has(k) ? { ...t, pp: touched.get(k)!, p: sum[k] } : t)) };
    snaps.push(cur);
  }
  // Sleeper's official totals (stat corrections and commissioner changes included)
  if (final.teams.some((t, k) => Math.abs(t.p - cur.teams[k].p) >= 0.01)) snaps.push({ ts: cur.ts + 1000, teams: final.teams });
  else snaps[snaps.length - 1] = { ts: cur.ts, teams: final.teams.map((t, k) => ({ ...t, pp: cur.teams[k].pp })) };
  return { snaps, plays };
}

export interface TopPlay { pid: string; w: number; q: number; clk: string; /** GLDL points on the play */ pts: number; c: string; yds: number; at: string; other: string }
/** The season's biggest plays across every rostered player, by GLDL points. The file keeps each player's best few, so
 *  if one player fills his whole allowance inside the list, the list stops at his last kept play: below that, a play
 *  of his that the file dropped could have belonged, and the list never shows a ranking it can't stand behind. */
export function topPlays(f: BigFile, n = 25, keep?: (p: TopPlay) => boolean): TopPlay[] {
  const all: TopPlay[] = [];
  for (const [pid, rows] of Object.entries(f.p)) for (const [w, q, clk, pts, c, yds, at, other] of rows) all.push({ pid, w, q, clk, pts: pts / 100, c, yds, at, other });
  const per = Math.max(0, ...Object.values(f.p).map((r) => r.length));
  const pool = (keep ? all.filter(keep) : all).sort((a, b) => b.pts - a.pts || b.yds - a.yds || a.w - b.w || a.pid.localeCompare(b.pid));
  const top = pool.slice(0, n), count = new Map<string, number>();
  for (const p of top) count.set(p.pid, (count.get(p.pid) ?? 0) + 1);
  // only an unfiltered list can be cut short this way: a filter (lineups only) already leaves out kept plays
  const floor = keep ? 0 : Math.max(0, ...[...count].filter(([pid, k]) => k >= per && f.p[pid].length >= per && per >= 6).map(([pid]) => Math.min(...f.p[pid].map((r) => r[3])) / 100));
  return floor ? top.filter((p) => p.pts >= floor) : top;
}
