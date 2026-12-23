import { useMemo } from 'react';
import { useScopedParams } from '../components/nav';
import { useLeague } from '../lib/context';
import { useAfter, useAsync } from '../lib/hooks';
import { loadAll, loadMoves, loadPlayers, type AllData } from '../lib/allData';
import { seasonRows } from '../lib/history';

export function useAll() {
  const { resolution, week } = useLeague();
  const id = resolution.data?.id;
  return useAfter(resolution, id, () => loadAll(id!, week), [id, week], undefined, id ? `all:${id}:${week}` : undefined);
}
export function useRows(all?: AllData) {
  const { current } = useLeague();
  return useMemo(() => seasonRows(current.data ? { season: current.data.season, teams: current.data.teams, games: all?.games } : undefined), [current.data, all]);
}
/** A season's own GLDL scoring rules; NFL seasons from before the league use today's. Undefined until the rules are in,
 *  so nothing is scored as 0 first. */
export function useScoring() {
  const now = useLeague().current.data, all = useAll(), late = !all.data && (all.loading || !all.error);
  return (season: string): Record<string, number> | undefined => (!now || (late && season !== now.season) ? undefined : (season === now.season ? now : all.data?.seasons.find((s) => s.season === season) ?? now).league.scoring_settings ?? {});
}
export function useMoves(all?: AllData) {
  const key = all ? `moves:${all.seasons.map((s) => s.leagueId).join(',')}` : undefined;
  return useAfter(useAll(), all, () => loadMoves(all!), [all], undefined, key);
}
export function usePlayers(enabled = true) {
  return useAsync(() => (enabled ? loadPlayers() : Promise.resolve(undefined as unknown as Awaited<ReturnType<typeof loadPlayers>>)), [enabled], undefined, enabled ? 'players' : undefined);
}
/** ?season= param with a default of the newest loaded Sleeper season (one that isn't loaded falls back to it).
 *  On a merged page the page's other filters carry its prefix, so two hosted pages never share one by accident. */
export function useSeasonParam(all?: AllData) {
  const S = useScopedParams();
  const want = S.get('season');
  const season = (want && (!all || all.seasons.some((s) => s.season === want)) ? want : null) ?? all?.seasons[0]?.season ?? '';
  return { season, sp: S.P, set: S.set };
}
