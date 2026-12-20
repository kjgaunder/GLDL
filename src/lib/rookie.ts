// Rookie status by NFL season. A player is a rookie only in his first NFL season, whatever GLDL draft
// picked him (a veteran taken in a GLDL draft, like Geno Smith in 2026, is not a rookie).
import type { SPlayer } from './sleeper';

/**
 * The NFL season a player debuted. Uses Sleeper's metadata.rookie_year when present, otherwise
 * the NFL league year Sleeper's years_exp counts from, minus years_exp. Null when unknown.
 */
export function rookieSeason(p: SPlayer | undefined, nflLeagueSeason: string | number | undefined): number | null {
  if (!p) return null;
  const meta = Number(p.metadata?.rookie_year);
  if (Number.isFinite(meta) && meta > 1990) return meta;
  if (p.years_exp == null || nflLeagueSeason == null) return null;
  return Number(nflLeagueSeason) - p.years_exp;
}

export function isRookie(p: SPlayer | undefined, season: string | number, nflLeagueSeason: string | number | undefined): boolean {
  const r = rookieSeason(p, nflLeagueSeason);
  return r != null && r === Number(season);
}
