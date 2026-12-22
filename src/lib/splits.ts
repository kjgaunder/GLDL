// Player splits: how a player scores by time of year, by NFL week and against each NFL team.
// Built from Sleeper's weekly stat lines (games actually played) scored with GLDL rules.
export interface GameLine { season: string; week: number; date: string | null; team: string | null; opp: string | null; home: boolean | null; pts: number }
export interface Bucket { key: string; label: string; games: number; avg: number; best: number; worst: number; diff: number; lines: GameLine[] }

export const STRETCHES: [string, number, number][] = [['Weeks 1–4', 1, 4], ['Weeks 5–9', 5, 9], ['Weeks 10–14', 10, 14], ['Weeks 15–17', 15, 17], ['Week 18', 18, 18]];
export const MONTHS = ['Sep', 'Oct', 'Nov', 'Dec', 'Jan'];
const MONTH_NUM: Record<string, number> = { '09': 0, '10': 1, '11': 2, '12': 3, '01': 4, '02': 4, '08': 0 };

export const avgOf = (ls: GameLine[]) => (ls.length ? ls.reduce((s, l) => s + l.pts, 0) / ls.length : 0);

/** Group games by a key; every bucket carries its difference from the player's overall average. */
export function splitBy(lines: GameLine[], key: (l: GameLine) => string | null, label: (k: string) => string = (k) => k, order?: string[]): Bucket[] {
  const all = avgOf(lines);
  const m = new Map<string, GameLine[]>();
  for (const l of lines) { const k = key(l); if (k != null) m.set(k, [...(m.get(k) ?? []), l]); }
  const keys = order ? order.filter((k) => m.has(k)) : [...m.keys()];
  return keys.map((k) => { const ls = m.get(k)!; const pts = ls.map((l) => l.pts); const avg = avgOf(ls); return { key: k, label: label(k), games: ls.length, avg, best: Math.max(...pts), worst: Math.min(...pts), diff: avg - all, lines: ls }; });
}

export const stretchOf = (l: GameLine) => STRETCHES.find(([, a, b]) => l.week >= a && l.week <= b)?.[0] ?? null;
export const monthOf = (l: GameLine) => (l.date ? MONTHS[MONTH_NUM[l.date.slice(5, 7)]] ?? null : null);

export const byStretch = (lines: GameLine[]) => splitBy(lines, stretchOf, (k) => k, STRETCHES.map((s) => s[0]));
export const byMonth = (lines: GameLine[]) => splitBy(lines, monthOf, (k) => k, MONTHS);
export const byWeek = (lines: GameLine[]) => splitBy(lines, (l) => String(l.week), (k) => `Wk ${k}`, Array.from({ length: 18 }, (_, i) => String(i + 1)));
export const byOpp = (lines: GameLine[]) => splitBy(lines, (l) => l.opp).sort((a, b) => b.avg - a.avg || b.games - a.games);
export const byVenue = (lines: GameLine[]) => splitBy(lines, (l) => (l.home == null ? null : l.home ? 'Home' : 'Away'), (k) => k, ['Home', 'Away']);
/** Fantasy playoff weeks against the rest, using the league's own playoff start week. */
export const byFantasyPart = (lines: GameLine[], playoffStart: number) => splitBy(lines, (l) => (l.week >= playoffStart && l.week < playoffStart + 3 ? 'Fantasy playoffs' : l.week < playoffStart ? 'Fantasy regular season' : null), (k) => (k === 'Fantasy playoffs' ? `Fantasy playoffs (Wk ${playoffStart}–${playoffStart + 2})` : `Fantasy regular season (Wk 1–${playoffStart - 1})`), ['Fantasy regular season', 'Fantasy playoffs']);
