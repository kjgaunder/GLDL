// Weekly NFL stat lines for a season (Sleeper), loaded once per season and shared by Touchdown Dependency,
// the 50+ Yard Bonus Tracker and Boom or Bust.
import { useLeague } from '../lib/context';
import { useAfter } from '../lib/hooks';
import { sleeper, type SStatLine } from '../lib/sleeper';

export type WeekStats = Map<number, Map<string, Record<string, number>>>;
export type WeekMeta = Map<number, Map<string, { team?: string; opp?: string }>>;
const cache = new Map<string, Promise<{ stats: WeekStats; meta: WeekMeta; missing: number[] }>>();
export function loadWeekStats(season: string, weeks: number[]) {
  const key = `${season}:${weeks.join(',')}`;
  if (!cache.has(key)) cache.set(key, (async () => {
    const lines = await Promise.all(weeks.map((w) => sleeper.weekStats(season, w, 6 * 3_600_000).then((r) => r.data ?? []).catch(() => [] as SStatLine[])));
    const stats: WeekStats = new Map(); const meta: WeekMeta = new Map();
    weeks.forEach((w, i) => { if (lines[i].length) { stats.set(w, new Map(lines[i].map((l) => [l.player_id, l.stats ?? {}]))); meta.set(w, new Map(lines[i].map((l) => [l.player_id, { team: l.team, opp: l.opponent }]))); } });
    return { stats, meta, missing: weeks.filter((_, i) => !lines[i].length) };
  })());
  return cache.get(key)!;
}
export function useWeekStats(season: string, weeks: number[], enabled = true) {
  return useAfter(useLeague().current, season || !enabled, () => (enabled && weeks.length ? loadWeekStats(season, weeks) : Promise.resolve(null)), [season, weeks.join(','), enabled], undefined, enabled && season && weeks.length ? `wk:${season}:${weeks.join(',')}` : undefined);
}
