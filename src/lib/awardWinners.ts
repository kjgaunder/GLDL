// Official award winners (B2), as League Officials record them in the Official panel. The site's own leaders
// (lib/awards) are a guide; these are the result. Shown on trophy shelves, the awards panel and the Hall of Fame.
import type { PersonId } from '../data/league';
import type { AwardRow, AwardWinner } from './backend';
import type { Badge } from './badges';

/** The eight B2 awards, in the rulebook's order (the database accepts exactly these names). */
export const AWARD_NAMES = ['MVP', 'Manager of the Year', 'Most Improved Team', 'Unluckiest Team', 'Trade Maker', 'Free Agent Acquisition', 'Rookie of the Year', 'Playoff MVP'] as const;
export type AwardName = (typeof AWARD_NAMES)[number];
/** Awards that go to a player (the managers listed are the team he played for). */
export const PLAYER_AWARDS = new Set<string>(['MVP', 'Free Agent Acquisition', 'Rookie of the Year', 'Playoff MVP']);

const ICON: Record<string, Badge['icon']> = { MVP: 'crown', 'Playoff MVP': 'crown', 'Manager of the Year': 'trophy', 'Most Improved Team': 'chart', 'Unluckiest Team': 'star', 'Trade Maker': 'bolt', 'Free Agent Acquisition': 'star', 'Rookie of the Year': 'star' };

const label = (r: AwardRow) => `${r.season} ${r.award}`;
const playerOf = (w: AwardWinner) => w.player ?? (w.player_id ? 'a player' : '');
const sorted = (rows: AwardRow[]) => [...rows].sort((a, b) => b.season.localeCompare(a.season) || AWARD_NAMES.indexOf(a.award as AwardName) - AWARD_NAMES.indexOf(b.award as AwardName));

/** A manager's official awards: team awards they won, and player awards won by a player on their team. */
export function managerAwardBadges(rows: AwardRow[], person: PersonId): Badge[] {
  return sorted(rows).flatMap((r) => r.winners.filter((w) => w.people.includes(person)).slice(0, 1).map((w): Badge => ({
    id: `aw-${r.season}-${r.award}`, label: label(r),
    detail: PLAYER_AWARDS.has(r.award) ? `${playerOf(w)} on their team${r.note ? ` · ${r.note}` : ''}` : r.note ?? 'Recorded by the League Officials',
    tier: r.award === 'Unluckiest Team' ? 'milestone' : 'gold', icon: ICON[r.award] ?? 'trophy', to: '/hall', seasons: [r.season],
  })));
}

/** One team season's official awards (the managers match and the season matches). */
export function teamAwardBadges(rows: AwardRow[], season: string, people: PersonId[]): Badge[] {
  const same = (a: string[]) => a.length === people.length && a.every((x) => people.includes(x as PersonId));
  return sorted(rows.filter((r) => r.season === season)).flatMap((r) => r.winners.filter((w) => same(w.people)).slice(0, 1).map((w): Badge => ({
    id: `aw-${r.award}`, label: label(r), detail: PLAYER_AWARDS.has(r.award) ? playerOf(w) : r.note ?? 'Recorded by the League Officials',
    tier: r.award === 'Unluckiest Team' ? 'milestone' : 'gold', icon: ICON[r.award] ?? 'trophy', to: '/hall',
  })));
}

/** A player's official awards. */
export function playerAwardBadges(rows: AwardRow[], pid: string): Badge[] {
  return sorted(rows).flatMap((r) => r.winners.filter((w) => w.player_id === pid).slice(0, 1).map((w): Badge => ({
    id: `aw-${r.season}-${r.award}`, label: label(r), detail: w.team ? `For ${w.team}` : 'Recorded by the League Officials',
    tier: 'gold', icon: ICON[r.award] ?? 'crown', to: '/hall', seasons: [r.season],
  })));
}

/** Official winners by season, newest first, for the Hall of Fame. */
export function winnersBySeason(rows: AwardRow[]) {
  const by = new Map<string, AwardRow[]>();
  for (const r of sorted(rows)) by.set(r.season, [...(by.get(r.season) ?? []), r]);
  return [...by];
}
