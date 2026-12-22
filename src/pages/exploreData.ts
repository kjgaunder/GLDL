import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useLeague } from '../lib/context';
import { useAsync } from '../lib/hooks';
import { loadAll, loadMoves, loadPlayers, type AllData } from '../lib/allData';
import { seasonRows } from '../lib/history';

export function useAll() {
  const { resolution, week } = useLeague();
  const id = resolution.data?.id;
  return useAsync(() => (id ? loadAll(id, week) : Promise.reject(new Error('waiting'))), [id, week], undefined, id ? `all:${id}:${week}` : undefined);
}
export function useRows(all?: AllData) {
  const { current } = useLeague();
  return useMemo(() => seasonRows(current.data ? { season: current.data.season, teams: current.data.teams } : undefined), [current.data, all]);
}
export function useMoves(all?: AllData) {
  const key = all ? `moves:${all.seasons.map((s) => s.leagueId).join(',')}` : undefined;
  return useAsync(() => (all ? loadMoves(all) : Promise.reject(new Error('waiting'))), [all], undefined, key);
}
export function usePlayers(enabled = true) {
  return useAsync(() => (enabled ? loadPlayers() : Promise.resolve(undefined as unknown as Awaited<ReturnType<typeof loadPlayers>>)), [enabled], undefined, enabled ? 'players' : undefined);
}
/** ?season= param with a default of the newest loaded Sleeper season. */
export function useSeasonParam(all?: AllData) {
  const [sp, setSp] = useSearchParams();
  const season = sp.get('season') ?? all?.seasons[0]?.season ?? '';
  const set = (k: string, v: string | null) => setSp((prev) => { const n = new URLSearchParams(prev); if (v == null) n.delete(k); else n.set(k, v); return n; }, { replace: true });
  return { season, sp, set };
}
