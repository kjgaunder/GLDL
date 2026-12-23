import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { PHASE_OVERRIDE } from '../data/league';
import { sleeper, type SGame, type SLeague, type SNflState } from './sleeper';
import { loadGames, loadSeason, resolveCurrentLeague, type SeasonGames, type SeasonData } from './model';
import { useAsync, type AsyncState } from './hooks';

export type Phase = 'regular' | 'playoffs' | 'offseason' | 'unknown';

export function derivePhase(nfl: SNflState | undefined, league: SLeague | undefined): Phase {
  if (PHASE_OVERRIDE) return PHASE_OVERRIDE;
  if (!league) return 'unknown';
  if (league.status === 'complete' || league.status === 'pre_draft' || league.status === 'drafting') return 'offseason';
  const start = league.settings.playoff_week_start || 15;
  if (league.status === 'post_season') return 'playoffs';
  if (nfl && nfl.season === league.season && nfl.season_type === 'regular') return nfl.week >= start ? 'playoffs' : 'regular';
  if (league.status === 'in_season') return 'regular';
  return 'offseason';
}

/**
 * Sleeper moves its "current week" a day or two after Monday night's game. The site moves on as soon as every NFL
 * game of the week is final (from the NFL schedule), so last week's games show as final and next week's matchups,
 * picks and lineup checks come up right away. Before then, or without the schedule, Sleeper's week stands.
 */
export function advanceWeek(nfl: SNflState | undefined, sched: SGame[] | null | undefined): SNflState | undefined {
  if (!nfl || nfl.season_type !== 'regular' || !sched?.length || nfl.week < 1 || nfl.week >= 18) return nfl;
  const games = sched.filter((g) => g.week === nfl.week);
  if (!games.length || !games.every((g) => g.status === 'complete')) return nfl;
  return { ...nfl, week: nfl.week + 1 };
}

/** How often to re-check the schedule: often while the week's games are on, rarely before, never once all are final. */
export function schedPollMs(sched: SGame[] | null | undefined, week: number | undefined) {
  const games = (sched ?? []).filter((g) => g.week === week);
  if (!games.length) return 30 * 60_000;
  if (games.every((g) => g.status === 'complete')) return 0;
  return games.some((g) => g.status !== 'pre_game') ? 5 * 60_000 : 30 * 60_000;
}

export function weekFor(nfl: SNflState | undefined, league: SLeague | undefined) {
  if (!nfl || !league) return 0;
  if (league.status === 'complete') return 99;
  if (nfl.season === league.season) return nfl.season_type === 'post' ? 99 : Math.min(nfl.week, 18);
  return Number(nfl.season) > Number(league.season) ? 99 : 0;
}

interface Ctx {
  /** Sleeper's NFL state, with the week moved on once all of its games are final (see advanceWeek) */
  nfl: AsyncState<SNflState>;
  /** the week Sleeper itself says it is (for the Data checks page) */
  sleeperWeek: number | undefined;
  resolution: AsyncState<Awaited<ReturnType<typeof resolveCurrentLeague>>>;
  current: AsyncState<SeasonData>;
  games: AsyncState<SeasonGames>;
  phase: Phase; week: number;
}
const C = createContext<Ctx | null>(null);

export function LeagueProvider({ children }: { children: ReactNode }) {
  const sleeperNfl = useAsync((f) => sleeper.state(f).then((r) => r.data), [], { visibleMs: 5 * 60_000 });
  const sn = sleeperNfl.data;
  const regular = sn?.season_type === 'regular';
  // the NFL schedule tells when the week's last game is final: checked every 5 minutes once the week's games have
  // started, every 30 before that, and not again once they're all final (until Sleeper's own week moves)
  const [schedMs, setSchedMs] = useState(30 * 60_000);
  const sched = useAsync((f) => (sn && regular ? sleeper.schedule(sn.season, 4 * 60_000, f).then((r) => r.data).catch(() => null) : Promise.resolve(null)),
    [sn?.season, regular, sn?.week], regular && schedMs ? { visibleMs: schedMs } : undefined);
  useEffect(() => { setSchedMs(schedPollMs(sched.data, sn?.week)); }, [sched.data, sn?.week]);
  const nflData = useMemo(() => advanceWeek(sn, sched.data), [sn, sched.data]);
  const nfl = useMemo(() => (nflData === sn ? sleeperNfl : { ...sleeperNfl, data: nflData }), [sleeperNfl, nflData, sn]);
  const resolution = useAsync(() => resolveCurrentLeague(), []);
  const id = resolution.data?.id;
  const current = useAsync((f) => (id ? loadSeason(id, false, f) : Promise.reject(new Error('waiting'))), [id], { visibleMs: 10 * 60_000 });
  const phase = derivePhase(nfl.data, current.data?.league);
  const week = weekFor(nfl.data, current.data?.league);
  const live = (phase === 'regular' || phase === 'playoffs') && week > 0 && week < 99;
  const games = useAsync(
    () => (current.data ? loadGames(current.data, week || 1, false) : Promise.reject(new Error('waiting'))),
    [current.data?.leagueId, current.data?.fetchedAt, week],
    live ? { visibleMs: 45_000, hiddenMs: 5 * 60_000 } : undefined,
  );
  const sleeperWeek = sn?.week;
  const v = useMemo(() => ({ nfl, sleeperWeek, resolution, current, games, phase, week }), [nfl, sleeperWeek, resolution, current, games, phase, week]);
  return <C.Provider value={v}>{children}</C.Provider>;
}

export function useLeague() {
  const v = useContext(C);
  if (!v) throw new Error('LeagueProvider missing');
  return v;
}
