// GLDL LIVE Phase 2 helpers: projected finals and win chance, momentum, leaders, standings "if scores hold",
// and the spoiler delay. Pure functions so they can be tested; the screens are in pages/LiveMore.tsx.
import type { LiveEvent, LTeam, Snap } from './live';
import { pairs } from './live';
import { liveOdds } from './matchodds';
import { scenario, type OTeam, type Played } from './odds';

export type GState = 'playing' | 'to play' | 'done' | '—';

/** A starter's points still to come, as an estimate: full projection before kickoff, projection minus points
 *  so far while playing (never below zero), nothing once his game is over. null when there's no projection. */
export function remainingFor(points: number, proj: number | undefined, state: GState): number | null {
  if (state === 'done') return 0;
  if (proj == null) return null;
  if (state === 'to play') return proj;
  return Math.max(0, proj - points);
}

export interface TeamProj { final: number | null; remaining: number | null; missing: number }

/** Projected final for one team. More than two starters without a projection (who haven't finished) means
 *  the estimate is unavailable rather than a guess. */
export function teamProjection(t: LTeam, proj: (pid: string) => number | undefined, state: (pid: string) => GState): TeamProj {
  let rem = 0, missing = 0;
  for (const p of t.s) {
    const r = remainingFor(t.pp[p] ?? 0, proj(p), state(p));
    if (r == null) { missing++; continue; }
    rem += r;
  }
  if (missing > 2) return { final: null, remaining: null, missing };
  return { final: t.p + rem, remaining: rem, missing };
}

/** Win chance for team a (0..1), or null when either projection is unavailable. */
export function liveWin(a: LTeam, pa: TeamProj, b: LTeam, pb: TeamProj): number | null {
  if (pa.final == null || pb.final == null) return null;
  return liveOdds(a.p, pa.final, b.p, pb.final).pctA;
}

/** Points a team's starters scored between `since` and the newest snapshot (from the snapshots, not events). */
export function pointsSince(snaps: Snap[], r: number, since: number): number | null {
  if (!snaps.length) return null;
  const last = snaps[snaps.length - 1];
  const base = [...snaps].reverse().find((s) => s.ts <= since) ?? snaps[0];
  const a = base.teams.find((t) => t.r === r), b = last.teams.find((t) => t.r === r);
  if (!a || !b) return null;
  return Math.round((b.p - a.p) * 100) / 100;
}

/** The margin (a minus b) over time, grouped into at most `n` even time slices (the last snapshot in each). */
export function marginSeries(snaps: Snap[], ra: number, rb: number, n = 40): { ts: number; m: number }[] {
  const pts = snaps.map((s) => { const a = s.teams.find((t) => t.r === ra), b = s.teams.find((t) => t.r === rb); return a && b ? { ts: s.ts, m: Math.round((a.p - b.p) * 100) / 100 } : null; }).filter(Boolean) as { ts: number; m: number }[];
  if (pts.length <= n) return pts;
  const t0 = pts[0].ts, span = pts[pts.length - 1].ts - t0 || 1;
  const out: { ts: number; m: number }[] = [];
  for (const p of pts) { const i = Math.min(n - 1, Math.floor(((p.ts - t0) / span) * n)); out[i] = p; }
  return out.filter(Boolean);
}

export function leadChanges(events: LiveEvent[], ra: number, rb: number): number {
  return events.filter((e) => e.kind === 'lead' && ((e.r === ra && e.opp === rb) || (e.r === rb && e.opp === ra))).length;
}

export interface PlayerRow { pid: string; r: number; pts: number }
/** Top starters by points this week, and by points gained since the first snapshot (what LIVE has seen). */
export function playerLeaders(snaps: Snap[], n = 10): { week: PlayerRow[]; gained: PlayerRow[] } {
  if (!snaps.length) return { week: [], gained: [] };
  const first = snaps[0], last = snaps[snaps.length - 1];
  const week: PlayerRow[] = [], gained: PlayerRow[] = [];
  for (const t of last.teams) {
    const f = first.teams.find((x) => x.r === t.r);
    for (const p of t.s) {
      week.push({ pid: p, r: t.r, pts: t.pp[p] ?? 0 });
      if (f && p in f.pp) gained.push({ pid: p, r: t.r, pts: Math.round(((t.pp[p] ?? 0) - f.pp[p]) * 100) / 100 });
    }
  }
  return { week: week.filter((x) => x.pts > 0).sort((a, b) => b.pts - a.pts).slice(0, n), gained: gained.filter((x) => x.pts > 0).sort((a, b) => b.pts - a.pts).slice(0, n) };
}

/** Byes are never paired: teams in a two-team matchup only. */
export function pairedTeams(s: Snap): LTeam[] { return pairs(s).flat(); }

// ---- spoiler delay ----
export const DELAYS = [0, 15, 30, 45, 60, 90, 120];
const DKEY = 'gldl.live.delay';
export function getDelay(): number { try { const v = Number(localStorage.getItem(DKEY)); return Number.isFinite(v) && v >= 0 && v <= 600 ? v : 0; } catch { return 0; } }
export function setDelay(s: number) { try { localStorage.setItem(DKEY, String(Math.max(0, Math.min(600, Math.round(s))))); } catch { /* storage blocked */ } }
/** Snapshots old enough to show under the delay. The baseline always shows so the page isn't empty. */
export function delayed(snaps: Snap[], delaySec: number, now: number): Snap[] {
  if (!delaySec || !snaps.length) return snaps;
  const cut = now - delaySec * 1000;
  const ok = snaps.filter((s) => s.ts <= cut);
  return ok.length ? ok : [snaps[0]];
}

// ---- standings if scores hold ----
export interface StakeTeam { key: string; r: number; div: number }
export interface Stake { r: number; before: number; after: number }
/** Division places before this week and if the current scores end as they are (regular season only).
 *  Uses the league's own seeding (C4 tiebreakers, divisions). */
export function placesIfHold(teams: StakeTeam[], played: Played[], snap: Snap, headToHead: boolean): Stake[] {
  const ot: OTeam[] = teams.map((t) => ({ key: t.key, div: t.div, ppg: 100, sd: 20 }));
  const keyOf = new Map(teams.map((t) => [t.r, t.key]));
  const now: Played[] = pairs(snap).map(([a, b]) => ({ a: keyOf.get(a.r) ?? '', b: keyOf.get(b.r) ?? '', aPts: a.p, bPts: b.p })).filter((g) => g.a && g.b);
  const before = scenario(ot, played, [], {}, headToHead).seedOf;
  const after = scenario(ot, [...played, ...now], [], {}, headToHead).seedOf;
  return teams.map((t) => ({ r: t.r, before: before.get(t.key) ?? 0, after: after.get(t.key) ?? 0 }));
}
