// Which rules apply to which season. The league follows the current (2027–28) rulebook for 2026 as well;
// the 2026–27 Pre-Draft Edition is archived and only supplies the 2026 calendar dates.
// Seasons before 2026 use the 2024 rulebook's standings order (Record > PF > PA), the earliest documented.
export type BookVersion = '2024' | '2026' | '2027';
export interface SeasonRules { book: BookVersion; headToHead: boolean; tiebreakRule: string; label: string }

export function rulesForSeason(season: string): SeasonRules {
  if (Number(season) >= 2026) return { book: '2027', headToHead: true, tiebreakRule: 'C4', label: 'current rulebook' };
  return { book: '2024', headToHead: false, tiebreakRule: 'III.1', label: '2024 rulebook' };
}

/** Draft order rules for a draft held in `draftSeason`. */
export function draftRulesFor(_draftSeason: string) {
  return { book: '2027' as BookVersion, wildCardLosersByRegular: true, lotteryRule: 'G1', orderRule: 'G2', label: 'current rulebook' };
}
export const ruleHref = (id: string, book: BookVersion = '2027') => `/rules/${id}${book !== '2027' ? `?v=${book}` : ''}`;

/** Prize money by season (F4 for 2026 on; the 2024 rulebook for 2022–2025). */
export function payouts(season: string): { champion: string; runnerUp: string; third: string; source: string } {
  return Number(season) >= 2026
    ? { champion: '$875', runnerUp: '$250', third: '$125', source: 'F4' }
    : { champion: '$625', runnerUp: '$250', third: '$125 (fee back)', source: '2024 rulebook III.3' };
}
