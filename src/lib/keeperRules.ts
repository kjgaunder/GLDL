import { D1 } from './rosterAudit';
// Keeper limit from the rulebook (D2). Shared by the Keeper tracker and The Expendables.
export const MAX_KEEPERS = 20;

// the D1 position limits, from the one place they're defined
export const POS_LIMIT: Record<string, number> = { QB: D1.QB, K: D1.K, DEF: D1.DEF };

/** Suggested keepers for one roster: the best MAX_KEEPERS by long-term value within the QB limit. Kickers and
 *  defenses are rated on their own scale, so they are never auto-kept; teams re-add them in the draft or free agency. */
export function suggestKeepers(ids: string[], dyn: (id: string) => number, pos: (id: string) => string, keepSpecialists = false) {
  const ranked = [...ids].sort((a, b) => dyn(b) - dyn(a));
  const keep: string[] = []; const n: Record<string, number> = {};
  for (const id of ranked) {
    const p = pos(id);
    if (!keepSpecialists && (p === 'K' || p === 'DEF')) continue;
    if (keep.length >= MAX_KEEPERS) break;
    if (POS_LIMIT[p] && (n[p] ?? 0) >= POS_LIMIT[p]) continue;
    keep.push(id); n[p] = (n[p] ?? 0) + 1;
  }
  return { ranked, keep, cut: ranked.filter((id) => !keep.includes(id)) };
}
