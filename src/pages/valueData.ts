import { useMemo } from 'react';
import { useLeague } from '../lib/context';
import { useAsync } from '../lib/hooks';
import { sleeper } from '../lib/sleeper';
import { pickCurve, playerValues } from '../lib/values';
import { useAll, useMoves, usePlayers } from './exploreData';

/** Values for every player plus the pick curve. Loads two seasons of Sleeper stats once per hour. */
export function useValues() {
  const { current } = useLeague();
  const cur = current.data;
  const players = usePlayers();
  const all = useAll();
  const moves = useMoves(all.data);
  const season = cur?.season ?? '';
  const sNow = useAsync(() => (season ? sleeper.seasonStats(season).then((r) => r.data) : Promise.resolve([])), [season]);
  const sPrev = useAsync(() => (season ? sleeper.seasonStats(String(Number(season) - 1)).then((r) => r.data) : Promise.resolve([])), [season]);
  const vals = useMemo(() => (cur && players.data && (sNow.data || sPrev.data) ? playerValues(players.data, sNow.data, sPrev.data, cur.league.scoring_settings ?? {}, cur.league.roster_positions, cur.teams.length) : undefined), [cur, players.data, sNow.data, sPrev.data]);
  const rounds = Number((cur?.league.settings as Record<string, number> | undefined)?.draft_rounds) || 7;
  const curve = useMemo(() => (vals && moves.data ? pickCurve(moves.data.events, vals, cur?.teams.length ?? 10, rounds) : undefined), [vals, moves.data, cur, rounds]);
  const statsMissing = !!(sNow.error && sPrev.error) || (!sNow.loading && !sPrev.loading && !sNow.data?.length && !sPrev.data?.length);
  return { cur, players, all, moves, vals, curve, rounds, states: [current, players, sNow, sPrev], loading: players.loading || sNow.loading || sPrev.loading, statsMissing };
}
