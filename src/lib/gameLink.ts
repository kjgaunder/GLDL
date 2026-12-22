import type { Game } from './model';
import type { SMatchup } from './sleeper';
import { h2hLink, matchupLink } from '../components/ui';

/** A game's box score when Sleeper paired it, otherwise the two managers' head-to-head page. */
export function gameHref(g: Game, raw?: Record<number, SMatchup[]>) {
  const mid = g.weeks.length === 1 ? raw?.[g.weeks[0]]?.find((m) => m.roster_id === g.a.rosterId)?.matchup_id : null;
  return mid != null ? matchupLink(g.season, g.weeks[0], mid) : h2hLink(g.a.people, g.b.people);
}
