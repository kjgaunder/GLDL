// Drafts whose real order Sleeper can't show. In 2025 the first lottery reordered picks 1.01–1.04 (Sleeper kept its own
// columns), so three of them belong to other teams than their column says.
//
// The 2026 draft the way it really ran. Sleeper only knows ten rounds of ten in one fixed order, so the officials moved
// picks by hand: the three new teams picked first in every round (the first round went by a lottery that included
// them), and 26 compensation picks, one for each player an existing team lost in the supplemental draft, were slotted in
// after rounds 3, 4, 5, 6 and 7. This table turns Sleeper's overall number into the real round, spot and original owner.
// Checked Dec 2026: the compensation picks match, team by team, the players each team lost on Feb 19, 2026.

/** An asset id as lib/moves writes it (kept here as plain text so the two files don't import each other). */
const pickAsset = (season: string, round: number, orig: number) => `pick:${season}:${round}:${orig}`;
type AssetId = string;

/** 2025: overall number -> the team whose first it was (4 Kyle K., 8 Lucas, 3 John). */
const LOTTERY_2025: Record<number, number> = { 2: 4, 3: 8, 4: 3 };
export const DRAFT_2025_ID = '1221856925952524288';
/** The original owner of a 2025 lottery pick, where it isn't the one Sleeper's column shows. */
export const lottery2025 = (draftId: string, overall: number): number | undefined => (draftId === DRAFT_2025_ID ? LOTTERY_2025[overall] : undefined);

export const DRAFT_2026_ID = '1316434193609134080';
/** The season whose Sleeper trades use the slots as they were relabeled for the ten-team draft. */
export const DRAFT_2026_LEAGUE = '2026';
/** First overall number of each real round. */
const ROUND_START: [number, number][] = [[1, 1], [2, 11], [3, 21], [4, 35], [5, 49], [6, 63], [7, 78]];
/** Overall numbers of the compensation picks, in order. */
export const SUPPLEMENTAL_2026: number[] = [[31, 34], [45, 48], [59, 62], [73, 77], [88, 96]].flatMap(([a, b]) => Array.from({ length: b - a + 1 }, (_, i) => a + i));
// original owner of each spot (roster numbers): 9 Curtis & Josiah, 10 Creighton, 5 Colin, 8 Lucas, 6 Jake T., 3 John,
// 4 Kyle K., 1 Alex, 2 Ryan, 7 Kyle G.
const LOTTERY = [9, 6, 10, 5, 8, 3, 4, 1, 2, 7], EVEN = [5, 10, 9, 8, 6, 3, 4, 1, 2, 7], ODD = [9, 10, 5, 8, 6, 3, 4, 1, 2, 7];
/** Compensation picks that changed hands: who earned them. Everyone else used his own. */
const SUPP_ORIG: Record<number, number> = { 48: 7, 94: 2 };
/** Sleeper's own column for each roster, the same in every round. */
const COLUMN: Record<number, number> = { 9: 1, 10: 2, 5: 3, 8: 4, 6: 5, 3: 6, 4: 7, 1: 8, 2: 9, 7: 10 };

export interface RealPick { round: number; slot: number; /** the team it started with (null: the team that used it) */ orig: number | null; asset: AssetId }
/** The real pick behind one of Sleeper's overall numbers. Compensation picks are round 0, numbered 1–26. */
export function realPick(overall: number): RealPick | null {
  const k = SUPPLEMENTAL_2026.indexOf(overall);
  if (k >= 0) return { round: 0, slot: k + 1, orig: SUPP_ORIG[overall] ?? null, asset: pickAsset('2026', 0, k + 1) };
  const r = [...ROUND_START].reverse().find(([, s]) => overall >= s); if (!r || overall > 87 || overall < 1) return null;
  const slot = overall - r[1] + 1; if (slot > 10) return null;
  const orig = (r[0] === 1 ? LOTTERY : r[0] % 2 ? ODD : EVEN)[slot - 1];
  return { round: r[0], slot, orig, asset: pickAsset('2026', r[0], orig) };
}
/** A trade made after the officials relabeled the picks names Sleeper's round and column, not the real pick. */
export function relabeled(round: number, rosterId: number): AssetId | null {
  const c = COLUMN[rosterId]; return c ? realPick((round - 1) * 10 + c)?.asset ?? null : null;
}
