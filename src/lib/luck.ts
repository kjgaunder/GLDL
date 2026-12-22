// Schedule luck: how a team's record compares with what its weekly scores "should" have produced, and its
// record with every other manager's schedule. Uses only final regular-season games.
import type { Game } from './model';
import { weekScores, type WeekScore } from './analytics';

export type ExpMode = 'allplay' | 'median';
export interface LuckWeek { week: number; pts: number; opp: string; oppPts: number; result: 'W' | 'L' | 'T'; rank: number; of: number; apW: number; apL: number; apT: number; exp: number; gameId?: string }
export interface LuckRow { key: string; wins: number; losses: number; ties: number; exp: number; luck: number; weeks: LuckWeek[] }

const med = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return s.length ? (s[Math.floor((s.length - 1) / 2)] + s[Math.ceil((s.length - 1) / 2)]) / 2 : 0; };

/** Expected wins per week: share of the other teams you outscored (all-play), or 1 / ½ / 0 against the median. */
export function luckRows(games: Game[], keys: string[], upTo: number, mode: ExpMode): LuckRow[] {
  const ws = weekScores(games).filter((w) => w.week <= upTo);
  const byWeek = new Map<number, WeekScore[]>();
  for (const w of ws) byWeek.set(w.week, [...(byWeek.get(w.week) ?? []), w]);
  const ids = new Map(games.filter((g) => g.type === 'regular' && g.final).flatMap((g) => [[`${g.weeks[0]}|${g.a.key}`, g.id], [`${g.weeks[0]}|${g.b.key}`, g.id]] as [string, string][]));
  return keys.map((k) => {
    const weeks: LuckWeek[] = ws.filter((w) => w.key === k).sort((a, b) => a.week - b.week).map((m) => {
      const all = byWeek.get(m.week) ?? [];
      const others = all.filter((o) => o.key !== k);
      const apW = others.filter((o) => m.points > o.points).length, apT = others.filter((o) => m.points === o.points).length, apL = others.length - apW - apT;
      const md = med(all.map((x) => x.points));
      const exp = mode === 'allplay' ? (others.length ? (apW + apT / 2) / others.length : 0) : m.points > md ? 1 : m.points === md ? 0.5 : 0;
      return { week: m.week, pts: m.points, opp: m.opp, oppPts: m.oppPoints, result: m.points > m.oppPoints ? 'W' : m.points < m.oppPoints ? 'L' : 'T', rank: 1 + others.filter((o) => o.points > m.points).length, of: all.length, apW, apL, apT, exp, gameId: ids.get(`${m.week}|${k}`) };
    });
    const wins = weeks.filter((w) => w.result === 'W').length, ties = weeks.filter((w) => w.result === 'T').length;
    const exp = weeks.reduce((s, w) => s + w.exp, 0);
    return { key: k, wins, losses: weeks.length - wins - ties, ties, exp, luck: wins + ties / 2 - exp, weeks };
  });
}

/** Team `k`'s record if it had played `other`'s schedule: each week, k's score against other's opponent
 *  (and against `other` itself in the week the two met). */
export function recordWithSchedule(games: Game[], k: string, other: string, upTo: number): { w: number; l: number; t: number } {
  const ws = weekScores(games).filter((w) => w.week <= upTo);
  const mine = new Map(ws.filter((w) => w.key === k).map((w) => [w.week, w.points]));
  let w = 0, l = 0, t = 0;
  for (const g of ws.filter((x) => x.key === other)) {
    const me = mine.get(g.week); if (me == null) continue;
    const oppKey = g.opp === k ? other : g.opp;
    const opp = oppKey === other ? g.points : g.oppPoints;
    if (me > opp) w++; else if (me < opp) l++; else t++;
  }
  return { w, l, t };
}
