// Still on the board: for each draft pick, who went in the picks right after it, compared by today's value,
// GLDL points since the draft, or weeks started in GLDL lineups. Values are today's, unknown on draft day.
export type Metric = 'value' | 'rookie' | 'points' | 'starts';
export type Window = '3' | '5' | '10' | 'round' | 'all';
export interface BoardPick { id: string; pid: string; season: string; round: number; slot: number; pickNo: number; people: string[]; value: number; rookie: number | null; points: number; starts: number; specialist: boolean }

/** A pick's number for the chosen comparison, or null when there is nothing to compare (no rating yet). */
export function metricOf(p: BoardPick, m: Metric): number | null {
  if (m === 'value') return p.value > 0 ? p.value : null;
  if (m === 'rookie') return p.rookie;
  return m === 'points' ? p.points : p.starts;
}

/** The picks made after `pick` in the same draft, within the window. */
export function laterPicks(draft: BoardPick[], pick: BoardPick, w: Window): BoardPick[] {
  const after = draft.filter((x) => x.pickNo > pick.pickNo).sort((a, b) => a.pickNo - b.pickNo);
  if (w === 'all') return after;
  if (w === 'round') return after.filter((x) => x.round === pick.round);
  return after.slice(0, Number(w));
}

export interface Review { pick: BoardPick; later: BoardPick[]; best: BoardPick | null; gap: number | null; better: number }
/** The best player still on the board for a pick (by the metric) and how much better he turned out. */
export function review(draft: BoardPick[], pick: BoardPick, m: Metric, w: Window): Review {
  const later = laterPicks(draft, pick, w);
  const mine = metricOf(pick, m);
  let best: BoardPick | null = null;
  for (const x of later) { const v = metricOf(x, m); if (v == null) continue; if (!best || v > (metricOf(best, m) ?? -Infinity)) best = x; }
  const bv = best ? metricOf(best, m) : null;
  const gap = mine != null && bv != null ? bv - mine : null;
  const better = mine == null ? 0 : later.filter((x) => (metricOf(x, m) ?? -Infinity) > mine).length;
  return { pick, later, best, gap, better };
}

export interface ManagerBoard { key: string; people: string[]; picks: number; compared: number; beaten: number; missed: number; kept: number; worst: Review | null; bestCall: Review | null }
/** Per drafter: how often a better player was still there, and the biggest miss and best call. */
export function byManager(draft: BoardPick[], m: Metric, w: Window): ManagerBoard[] {
  const out = new Map<string, ManagerBoard>();
  for (const p of draft) {
    const k = p.people.join('+');
    const x = out.get(k) ?? { key: k, people: p.people, picks: 0, compared: 0, beaten: 0, missed: 0, kept: 0, worst: null, bestCall: null };
    x.picks++;
    const r = review(draft, p, m, w);
    if (r.gap != null && r.later.length) {
      x.compared++;
      if (r.gap > 0) { x.beaten++; x.missed += r.gap; if (!x.worst || r.gap > (x.worst.gap ?? 0)) x.worst = r; }
      else { x.kept++; const lead = -(r.gap); if (!x.bestCall || lead > -(x.bestCall.gap ?? 0)) x.bestCall = r; }
    }
    out.set(k, x);
  }
  return [...out.values()].sort((a, b) => b.missed - a.missed);
}

/** A round redrafted by the metric: each player's actual slot and his slot if the round went by the metric. */
export function redraftRound(round: BoardPick[], m: Metric) {
  const ranked = round.filter((p) => metricOf(p, m) != null).sort((a, b) => (metricOf(b, m)! - metricOf(a, m)!) || a.pickNo - b.pickNo);
  return round.slice().sort((a, b) => a.pickNo - b.pickNo).map((p) => { const i = ranked.indexOf(p); return { p, would: i < 0 ? null : i + 1, moved: i < 0 ? null : p.slot - (i + 1) }; });
}
