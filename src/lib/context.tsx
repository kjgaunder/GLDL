import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { PHASE_OVERRIDE } from '../data/league';
import { sleeper, type SLeague, type SNflState } from './sleeper';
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

export function weekFor(nfl: SNflState | undefined, league: SLeague | undefined) {
  if (!nfl || !league) return 0;
  if (league.status === 'complete') return 99;
  if (nfl.season === league.season) return nfl.season_type === 'post' ? 99 : Math.min(nfl.week, 18);
  return Number(nfl.season) > Number(league.season) ? 99 : 0;
}

interface Ctx {
  nfl: AsyncState<SNflState>;
  resolution: AsyncState<Awaited<ReturnType<typeof resolveCurrentLeague>>>;
  current: AsyncState<SeasonData>;
  games: AsyncState<SeasonGames>;
  phase: Phase; week: number;
}
const C = createContext<Ctx | null>(null);

export function LeagueProvider({ children }: { children: ReactNode }) {
  const nfl = useAsync((f) => sleeper.state(f).then((r) => r.data), [], { visibleMs: 5 * 60_000 });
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
  const v = useMemo(() => ({ nfl, resolution, current, games, phase, week }), [nfl, resolution, current, games, phase, week]);
  return <C.Provider value={v}>{children}</C.Provider>;
}

export function useLeague() {
  const v = useContext(C);
  if (!v) throw new Error('LeagueProvider missing');
  return v;
}
