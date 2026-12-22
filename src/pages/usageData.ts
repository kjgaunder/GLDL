// Shared loading for usage and share (Usage page, Player stats, player game log).
import { useMemo } from 'react';
import { useAll, usePlayers } from './exploreData';
import { useWeekStats } from './statsData';
import { allowedByPos, buildUsage } from '../lib/share';
import { fantasyPoints } from '../lib/scoring';
import { memoOn } from '../lib/memo';

export function useUsage(season: string, lastWeek: number, enabled = true) {
  const all = useAll(); const players = usePlayers();
  const weeks = useMemo(() => Array.from({ length: Math.max(0, Math.min(18, lastWeek)) }, (_, i) => i + 1), [lastWeek]);
  const S = useWeekStats(season, weeks, enabled);
  const sd = all.data?.seasons.find((s) => s.season === season) ?? all.data?.seasons[0];
  const data = useMemo(() => {
    if (!S.data || !players.data) return null;
    const sc = sd?.league.scoring_settings ?? {};
    const posOf = (p: string) => players.data![p]?.position; const pts = (st: Record<string, number>) => fantasyPoints(st, sc);
    return memoOn([S.data, players.data], `usage:${season}`, () => ({ ...buildUsage(S.data!.stats, S.data!.meta, posOf, pts), allowed: allowedByPos(S.data!.stats, S.data!.meta, posOf, pts) }));
  }, [S.data, players.data, sd, season]);
  return { data, loading: S.loading || players.loading, error: S.error ?? players.error, missing: S.data?.missing ?? [], S, players };
}
