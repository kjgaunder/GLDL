// The Expendables: rostered players who add little to their own team's best lineup but would add a lot to
// someone else's. "Lineup value" is the best legal lineup by this season's points per game, with and without
// the player, so depth and FLEX/Superflex eligibility are built in.
import { optimalLineup } from './analytics';

export interface TeamRoster { rid: number; players: string[] }
export interface Fit { rid: number; gain: number; replaces: string | null; starts: boolean }
export interface Expendable { pid: string; owner: number; ppg: number; loss: number; best: Fit | null; fits: Fit[]; insurance: boolean; depth: number; startPct: number | null }

export function bestTotal(players: string[], ppg: (p: string) => number, posOf: (p: string) => string[], slots: string[]) {
  return optimalLineup(players.map((id) => ({ id, positions: posOf(id), points: ppg(id) })), slots);
}

/** Every rostered player's value to his own team (lineup points lost without him) and to each other team. */
export function expendables(teams: TeamRoster[], ppg: (p: string) => number, posOf: (p: string) => string[], slots: string[], startPct: (p: string) => number | null): Expendable[] {
  const base = new Map(teams.map((t) => [t.rid, bestTotal(t.players, ppg, posOf, slots)]));
  const out: Expendable[] = [];
  for (const t of teams) {
    const b = base.get(t.rid)!;
    for (const pid of t.players) {
      const pos = posOf(pid)[0]; if (!pos) continue;
      const without = bestTotal(t.players.filter((p) => p !== pid), ppg, posOf, slots).total;
      const loss = b.total - without;
      const same = t.players.filter((p) => posOf(p)[0] === pos).sort((x, y) => ppg(y) - ppg(x));
      const fits: Fit[] = teams.filter((o) => o.rid !== t.rid).map((o) => {
        const ob = base.get(o.rid)!;
        const w = bestTotal([...o.players, pid], ppg, posOf, slots);
        const starts = w.lineup.some((l) => l.id === pid);
        const replaces = starts ? ob.lineup.map((l) => l.id).find((id) => id && !w.lineup.some((x) => x.id === id)) ?? null : null;
        return { rid: o.rid, gain: w.total - ob.total, replaces, starts };
      }).sort((x, y) => y.gain - x.gain);
      const slotsAt = slots.filter((s) => s === pos).length;
      out.push({ pid, owner: t.rid, ppg: ppg(pid), loss, best: fits[0] ?? null, fits, insurance: same.length <= slotsAt + 1 && same.indexOf(pid) >= slotsAt, depth: same.indexOf(pid) + 1, startPct: startPct(pid) });
    }
  }
  return out;
}
/** Expendable: costs his own team little (≤ 1 point a week) but would add 2+ points a week somewhere else. */
export const isExpendable = (e: Expendable) => e.loss <= 1 && (e.best?.gain ?? 0) >= 2;
