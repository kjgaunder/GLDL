// Record watch: season and single-game records (league, personal and "bad" ones), who can still reach them
// this season at a chosen scoring pace, records just broken and near misses. Regular season only.
import type { Game } from './model';

export interface TeamSeason { season: string; key: string; who: string; weeks: { week: number; pts: number; opp: number; won: boolean | null }[] }
export function teamSeasons(games: Game[], label: (season: string, key: string) => string, upTo?: { season: string; week: number }): TeamSeason[] {
  const m = new Map<string, TeamSeason>();
  for (const g of games) {
    if (g.type !== 'regular' || !g.final) continue;
    const w = g.weeks[0];
    if (upTo && g.season === upTo.season && w > upTo.week) continue;
    for (const [me, op] of [[g.a, g.b], [g.b, g.a]] as const) {
      const k = `${g.season}|${me.key}`;
      const t = m.get(k) ?? { season: g.season, key: me.key, who: label(g.season, me.key), weeks: [] };
      t.weeks.push({ week: w, pts: me.points, opp: op.points, won: me.points > op.points ? true : me.points < op.points ? false : null });
      m.set(k, t);
    }
  }
  for (const t of m.values()) t.weeks.sort((a, b) => a.week - b.week);
  return [...m.values()];
}
export const pf = (t: TeamSeason) => t.weeks.reduce((s, w) => s + w.pts, 0);
export const wins = (t: TeamSeason) => t.weeks.filter((w) => w.won === true).length;
export function longest(t: TeamSeason, won: boolean) { let best = 0, run = 0; for (const w of t.weeks) { run = w.won === won ? run + 1 : 0; best = Math.max(best, run); } return best; }
export function current(t: TeamSeason, won: boolean) { let run = 0; for (const w of [...t.weeks].reverse()) { if (w.won !== won) break; run++; } return run; }

export type Dir = 'high' | 'low';
export interface RecordDef { id: string; label: string; group: 'league' | 'bad'; dir: Dir; kind: 'season' | 'streak' | 'game'; value: (t: TeamSeason) => number; live?: (t: TeamSeason) => number; unit: string }
export const RECORDS: RecordDef[] = [
  { id: 'pf', label: 'Most points in a season', group: 'league', dir: 'high', kind: 'season', value: pf, unit: 'pts' },
  { id: 'wins', label: 'Most wins', group: 'league', dir: 'high', kind: 'season', value: wins, unit: 'wins' },
  { id: 'wstreak', label: 'Longest win streak', group: 'league', dir: 'high', kind: 'streak', value: (t) => longest(t, true), live: (t) => current(t, true), unit: 'straight' },
  { id: 'hi', label: 'Highest single-game score', group: 'league', dir: 'high', kind: 'game', value: (t) => Math.max(0, ...t.weeks.map((w) => w.pts)), unit: 'pts' },
  { id: 'lowpf', label: 'Fewest points in a season', group: 'bad', dir: 'low', kind: 'season', value: pf, unit: 'pts' },
  { id: 'fewwins', label: 'Fewest wins', group: 'bad', dir: 'low', kind: 'season', value: wins, unit: 'wins' },
  { id: 'lstreak', label: 'Longest losing streak', group: 'bad', dir: 'high', kind: 'streak', value: (t) => longest(t, false), live: (t) => current(t, false), unit: 'straight' },
  { id: 'lo', label: 'Lowest single-game score', group: 'bad', dir: 'low', kind: 'game', value: (t) => Math.min(...t.weeks.map((w) => w.pts)), unit: 'pts' },
];

/** The record from seasons before `season` (full seasons only for season-total records). */
export function recordBefore(def: RecordDef, all: TeamSeason[], season: string, regW: (s: string) => number, who?: string) {
  const pool = all.filter((t) => t.season < season && (!who || t.who === who) && (def.kind === 'season' ? t.weeks.length >= regW(t.season) : t.weeks.length > 0));
  if (!pool.length) return null;
  const best = pool.reduce((b, t) => { const v = def.value(t); return b == null || (def.dir === 'high' ? v > b.v : v < b.v) ? { t, v } : b; }, null as { t: TeamSeason; v: number } | null);
  return best;
}
export function better(def: RecordDef, a: number, b: number) { return def.dir === 'high' ? a > b : a < b; }
