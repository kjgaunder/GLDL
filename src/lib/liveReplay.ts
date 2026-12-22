// GLDL LIVE replay for weeks the collector didn't record (everything before the collector was turned on).
// Built only from real data: Sleeper's final points for every player that week, added in as each NFL game ended
// (kickoff times from ESPN, or Sleeper's schedule dates if ESPN can't be read). The last step is Sleeper's
// official result exactly. Nothing in between is guessed: a player's points appear all at once when his game ends.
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
  const t = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: LEAGUE_TZ });
  return `${day} ${t} games final`;
}

export interface Replay { snaps: Snap[]; labels: Map<number, string> }

/**
 * @param ms     Sleeper matchups for the week (final)
 * @param teamOf the NFL team a player played for that week (undefined: not known)
 * @param kick   NFL team -> kickoff time (ms) that week
 * @param dayOnly kickoff times are only dates (Sleeper fallback): label by day
 */
export function buildReplay(ms: SMatchup[], teamOf: (pid: string) => string | undefined, kick: Map<string, number>, dayOnly = false): Replay {
  const final = snapFrom(ms, 0);
  const labels = new Map<number, string>();
  if (!final.teams.length) return { snaps: [], labels };
  const slots = [...new Set(kick.values())].sort((a, b) => a - b);
  const when = (pid: string) => { const t = /^[A-Z]{2,3}$/.test(pid) ? pid : teamOf(pid); return t ? kick.get(t) : undefined; };
  const out: Snap[] = [];
  const startTs = (slots[0] ?? Date.now()) - 60_000;
  out.push({ ts: startTs, teams: final.teams.map((t) => ({ ...t, p: 0, pp: {} })) });
  labels.set(startTs, 'Before kickoff');
  slots.forEach((k, i) => {
    const ts = k + GAME_MS;
    const last = i === slots.length - 1;
    out.push({
      ts,
      teams: final.teams.map((t) => {
        if (last) return t; // Sleeper's official result, exactly
        const pp: Record<string, number> = {};
        for (const [pid, v] of Object.entries(t.pp)) { const w = when(pid); if (w != null && w <= k) pp[pid] = v; }
        return { ...t, pp, p: round2(t.s.reduce((s, pid) => s + (pp[pid] ?? 0), 0)) };
      }),
    });
    labels.set(ts, last ? 'Final' : slotLabel(k, dayOnly));
  });
  if (!slots.length) { const ts = startTs + 1; out.push({ ...final, ts }); labels.set(ts, 'Final'); }
  return { snaps: out, labels };
}
