// A season of lineup calls. For each week: points started, the best legal lineup, and the swaps that would have helped,
// each judged by the same rules as everywhere else on the site (lib/decide): Mistake, Questionable or Hindsight.
import { optimalLineup, SLOT_ELIGIBLE } from './analytics';
import { judge, type Call } from './decide';
import type { SMatchup } from './sleeper';

export interface RSwap { week: number; slot: string; out: string; in: string; outPts: number; inPts: number; outProj: number | null; inProj: number | null; gain: number; call: Call; why: string; mid: number | null }
export interface WeekLineup { week: number; started: number; optimal: number; swaps: RSwap[]; /** points left behind by mistakes and questionable calls: something before kickoff pointed to the better player */ avoidable: number; hindsight: number; noProj: boolean }
const RANK: Record<Call, number> = { mistake: 0, questionable: 1, hindsight: 2 };

/** One team's week. `posOf` gives a player's eligible positions; `proj` his projection that week (or undefined); `status` what kept him out, if anything (lib/nfl). */
export function weekLineup(week: number, m: SMatchup, slots: string[], posOf: (pid: string) => string[], proj: ((pid: string) => number | undefined) | null, status?: (pid: string) => string | undefined): WeekLineup | null {
  const starters = (m.starters ?? []);
  const pp = m.players_points ?? {};
  if (!starters.length || !m.players?.length) return null;
  const pts = (p: string) => pp[p] ?? 0;
  const started = starters.reduce((s, p) => s + (p && p !== '0' ? pts(p) : 0), 0);
  const opt = optimalLineup(m.players.map((id) => ({ id, positions: posOf(id), points: pts(id) })), slots).total;
  const startSlots = slots.filter((s) => !['BN', 'IR', 'TAXI'].includes(s));
  const bench = m.players.filter((p) => !starters.includes(p));
  const cands: RSwap[] = [];
  starters.forEach((out, i) => {
    if (!out || out === '0') return;
    const slot = startSlots[i]; const elig = SLOT_ELIGIBLE[slot] ?? [slot];
    for (const b of bench) {
      if (!posOf(b).some((x) => elig.includes(x))) continue;
      const gain = pts(b) - pts(out); if (gain <= 0) continue;
      const op = proj ? proj(out) ?? null : null, ip = proj ? proj(b) ?? null : null;
      cands.push({ week, slot, out, in: b, outPts: pts(out), inPts: pts(b), outProj: op, inProj: ip, gain, ...judge({ startProj: op, benchProj: ip, startSt: status?.(out), pos: posOf(out)[0] }), mid: m.matchup_id ?? null });
    }
  });
  // one swap per starting spot and per bench player; the clearest calls first, then the biggest gains
  const usedIn = new Set<string>(), usedOut = new Set<string>(), swaps: RSwap[] = [];
  for (const c of cands.sort((a, b) => RANK[a.call] - RANK[b.call] || b.gain - a.gain)) if (!usedIn.has(c.in) && !usedOut.has(c.out)) { usedIn.add(c.in); usedOut.add(c.out); swaps.push(c); }
  const left = Math.max(0, opt - started);
  const avoidable = Math.min(left, swaps.filter((s) => s.call !== 'hindsight').reduce((t, s) => t + s.gain, 0));
  return { week, started, optimal: Math.max(opt, started), swaps, avoidable, hindsight: Math.max(0, left - avoidable), noProj: !proj };
}

export interface SeasonLineup { started: number; optimal: number; avoidable: number; hindsight: number; weeks: WeekLineup[]; eff: number }
export function seasonLineup(weeks: (WeekLineup | null)[]): SeasonLineup {
  const ws = weeks.filter(Boolean) as WeekLineup[];
  const started = ws.reduce((t, w) => t + w.started, 0), optimal = ws.reduce((t, w) => t + w.optimal, 0);
  return { started, optimal, avoidable: ws.reduce((t, w) => t + w.avoidable, 0), hindsight: ws.reduce((t, w) => t + w.hindsight, 0), weeks: ws, eff: optimal ? started / optimal : 0 };
}
