import { loadMarket } from '../lib/market';
import { isFixtureMode } from '../lib/fixtures';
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
  const sPrev2 = useAsync(() => (season ? sleeper.seasonStats(String(Number(season) - 2)).then((r) => r.data).catch(() => []) : Promise.resolve([])), [season]);
  // weekly GLDL points this season for players while rostered (recent form and consistency)
  const weekly = useMemo(() => {
    const m = new Map<string, number[]>();
    if (!moves.data || !season) return m;
    const byWeek = new Map<string, Map<number, number>>();
    for (const w of moves.data.wr) if (w.season === season) for (const pid of w.players) { const x = byWeek.get(pid) ?? new Map(); x.set(w.week, w.pp[pid] ?? 0); byWeek.set(pid, x); }
    for (const [pid, x] of byWeek) m.set(pid, [...x.entries()].sort((a, b) => a[0] - b[0]).map((e) => e[1]));
    return m;
  }, [moves.data, season]);
  // outside dynasty market (only for the current season's values; never applied to past seasons)
  const market = useAsync(() => (isFixtureMode() ? Promise.resolve(null) : loadMarket()), []);
  const rostered = useMemo(() => new Set((cur?.rosters ?? []).flatMap((r) => [...(r.players ?? []), ...(r.reserve ?? []), ...(r.taxi ?? [])])), [cur]);
  const vals = useMemo(() => (cur && players.data && (sNow.data || sPrev.data)
    ? playerValues(players.data, sNow.data, sPrev.data, cur.league.scoring_settings ?? {}, cur.league.roster_positions, cur.teams.length, { prev2: sPrev2.data, rostered, weekly, seasons: [season, String(+season - 1), String(+season - 2)], market: market.data ?? undefined })
    : undefined), [cur, players.data, sNow.data, sPrev.data, sPrev2.data, rostered, weekly, season, market.data]);
  const rounds = Number((cur?.league.settings as Record<string, number> | undefined)?.draft_rounds) || 7;
  const curve = useMemo(() => (vals && moves.data ? pickCurve(moves.data.events, vals, cur?.teams.length ?? 10, rounds) : undefined), [vals, moves.data, cur, rounds]);
  const statsMissing = !!(sNow.error && sPrev.error) || (!sNow.loading && !sPrev.loading && !sNow.data?.length && !sPrev.data?.length);
  return { cur, players, all, moves, vals, curve, rounds, market: market.data ?? null, marketLoading: market.loading, states: [current, players, sNow, sPrev], loading: players.loading || sNow.loading || sPrev.loading, statsMissing };
}
