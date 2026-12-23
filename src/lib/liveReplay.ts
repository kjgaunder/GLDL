// GLDL LIVE for the parts of a week nobody recorded. Built only from real data: Sleeper's points for every player that
// week, added in as each NFL game ended. Nothing in between is guessed: a player's points appear all at once when his
// game ends, and the last step of a finished week is Sleeper's official result exactly. Weeks with a play file
// (see plays.ts) don't need this; it covers a week that just ended and games played before LIVE was watching.
import type { SMatchup } from './sleeper';
import { snapFrom, type Snap } from './live';
import { LEAGUE_TZ } from '../data/league';

/** Game length used to place "games final" steps on the timeline (only for ordering and labels). */
export const GAME_MS = 3.5 * 3600_000;
const round2 = (x: number) => Math.round(x * 100) / 100;

export function slotLabel(kick: number, dayOnly = false) {
  const d = new Date(kick);
  const day = d.toLocaleDateString('en-US', { weekday: 'short', timeZone: LEAGUE_TZ });
  if (dayOnly) return `${day} games final`;
  return `${day} ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: LEAGUE_TZ })} games final`;
}

export interface GapInput {
  /** Sleeper's matchups for the week, as they stand now. */
  ms: SMatchup[];
  /** The NFL team a player was on that week (undefined: not known). */
  teamOf: (pid: string) => string | undefined;
  /** NFL games: teams, kickoff, and whether they're over. */
  games: { home: string; away: string; kick: number; done: boolean }[];
  /** Kickoffs are only dates (no times): label by day. */
  dayOnly?: boolean;
  /** Every NFL game of the week is over. */
  weekDone: boolean;
}

/** Puts the recorded updates and the rebuilt steps into one timeline. A set of games counts as recorded when at least
 *  three updates came in while it was being played. */
export function fillGaps(rec: Snap[], g: GapInput): Snap[] {
  const final = snapFrom(g.ms, 0);
  if (!final.teams.length) return rec;
  const kickOf = new Map<string, number>(); for (const x of g.games) if (x.done) { kickOf.set(x.home, x.kick); kickOf.set(x.away, x.kick); }
  const slots = [...new Set(g.games.filter((x) => x.done).map((x) => x.kick))].sort((a, b) => a - b);
  const seen = (k: number) => rec.filter((s) => s.ts > k + 5 * 60_000 && s.ts < k + 4 * 3600_000).length >= 3;
  const holes = slots.filter((k) => !seen(k));
  const when = (pid: string) => { const t = /^[A-Z]{2,3}$/.test(pid) ? pid : g.teamOf(pid); return t ? kickOf.get(t) : undefined; };
  const out: Snap[] = [...rec].sort((a, b) => a.ts - b.ts);
  if (holes.length && (!out.length || holes[0] < out[0].ts)) out.unshift({ ts: holes[0] - 60_000, step: 'Before kickoff', teams: final.teams.map((t) => ({ ...t, p: 0, pp: Object.fromEntries(Object.keys(t.pp).map((p) => [p, 0])) })) });
  for (const k of holes) {
    const ts = k + GAME_MS, at = out.findIndex((s) => s.ts > ts), prev = out[(at < 0 ? out.length : at) - 1];
    const step: Snap = { ts, step: slotLabel(k, g.dayOnly), teams: final.teams.map((t) => {
      const pp: Record<string, number> = { ...(prev?.teams.find((x) => x.r === t.r)?.pp ?? {}) };
      for (const [pid, v] of Object.entries(t.pp)) { const w = when(pid); if (w != null && w <= k) pp[pid] = v; else pp[pid] ??= 0; }
      return { ...t, pp, p: round2(t.s.reduce((s, pid) => s + (pp[pid] ?? 0), 0)) };
    }) };
    if (at < 0) out.push(step); else out.splice(at, 0, step);
  }
  if (g.weekDone && out.length) {
    const last = out[out.length - 1];
    if (final.teams.some((t) => Math.abs((last.teams.find((x) => x.r === t.r)?.p ?? 0) - t.p) >= 0.01)) out.push({ ts: Math.max(last.ts + 1000, (slots[slots.length - 1] ?? last.ts) + GAME_MS + 1000), step: 'Official results', teams: final.teams });
  }
  return out;
}
