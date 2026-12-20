// NFL bye weeks from Sleeper's season schedule: a team is on bye in any regular-season week that has games
// but none involving that team. Used to label "BYE" instead of showing a zero that looks like a bad game.
import { useAsync } from './hooks';
import { sleeper, type SGame } from './sleeper';

export function byeMap(games: SGame[] | null | undefined): Map<string, Set<number>> {
  const out = new Map<string, Set<number>>();
  if (!games?.length) return out;
  const weeks = new Map<number, Set<string>>();
  for (const g of games) { const s = weeks.get(g.week) ?? new Set<string>(); s.add(g.home); s.add(g.away); weeks.set(g.week, s); }
  const teams = new Set([...weeks.values()].flatMap((s) => [...s]));
  for (const t of teams) out.set(t, new Set([...weeks.entries()].filter(([, s]) => !s.has(t)).map(([w]) => w)));
  return out;
}

/** Bye weeks for every NFL team in a season (empty while loading or if Sleeper's schedule is unavailable). */
export function useByes(season: string | undefined) {
  const s = useAsync(() => (season ? sleeper.schedule(season, 12 * 60 * 60_000).then((r) => r.data).catch(() => []) : Promise.resolve([])), [season]);
  return byeMap(s.data);
}
export const isBye = (byes: Map<string, Set<number>>, team: string | null | undefined, week: number) => !!team && !!byes.get(team)?.has(week);
