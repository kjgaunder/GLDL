import { dp } from './format';
// Rivalries picked from the matchup record alone: how often two managers meet, how even and close it is,
// and how much of it happened in the playoffs. Managers count, not roster slots.
import type { Game } from './model';
import { RIVALRY_EXCLUDE, personById } from '../data/league';

export interface Rivalry { a: string; b: string; games: number; aw: number; bw: number; ties: number; avgMargin: number; playoff: number; oneScore: number; streak: { who: string; n: number } | null; score: number; why: string }

export function rivalries(games: Game[], active?: Set<string>): Rivalry[] {
  const pairs = new Map<string, Game[]>();
  for (const g of games) {
    if (!g.final || g.a.people.some((p) => g.b.people.includes(p))) continue;
    for (const x of g.a.people) for (const y of g.b.people) {
      const k = [x, y].sort().join('|');
      pairs.set(k, [...(pairs.get(k) ?? []), g]);
    }
  }
  const out: Rivalry[] = [];
  for (const [k, list] of pairs) {
    const [a, b] = k.split('|');
    if (RIVALRY_EXCLUDE.some(([x, y]) => (x === a && y === b) || (x === b && y === a))) continue;
    if (active && (!active.has(a) || !active.has(b))) continue;
    if (personById(a)?.former || personById(b)?.former) continue;
    list.sort((x, y) => x.season.localeCompare(y.season) || x.weeks[0] - y.weeks[0]);
    let aw = 0, bw = 0, ties = 0, margin = 0, playoff = 0, oneScore = 0;
    const results: string[] = [];
    for (const g of list) {
      const aSide = g.a.people.includes(a) ? g.a : g.b, bSide = aSide === g.a ? g.b : g.a;
      const d = aSide.points - bSide.points;
      if (d > 0) { aw++; results.push(a); } else if (d < 0) { bw++; results.push(b); } else { ties++; results.push(''); }
      margin += Math.abs(d); if (Math.abs(d) < 8) oneScore++;
      if (g.type === 'playoff') playoff++;
    }
    let n = 0; const last = results[results.length - 1];
    for (let i = results.length - 1; i >= 0 && results[i] === last && last; i--) n++;
    const games = list.length, avgMargin = margin / games;
    const balance = 1 - Math.abs(aw - bw) / games; // 1 = dead even
    const close = Math.max(0, 1 - avgMargin / 45);
    const score = games * (0.35 + 0.4 * balance + 0.25 * close) + playoff * 2.5 + oneScore * 0.6;
    const bits: string[] = [];
    if (playoff) bits.push(`${playoff} playoff meeting${playoff > 1 ? 's' : ''}`);
    if (Math.abs(aw - bw) <= 1 && games >= 4) bits.push('dead even');
    if (avgMargin < 20) bits.push(`${avgMargin.toFixed(dp())}-point average margin`);
    if (oneScore >= 2) bits.push(`${oneScore} decided by under 8`);
    if (n >= 3) bits.push(`${n}-game streak running`);
    out.push({ a, b, games, aw, bw, ties, avgMargin, playoff, oneScore, streak: last ? { who: last, n } : null, score, why: bits.join(' · ') || `${games} meetings` });
  }
  return out.filter((r) => r.games >= 3).sort((x, y) => y.score - x.score);
}
