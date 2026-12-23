// Season analytics from completed regular-season games. Every metric documents its formula.
import type { Game } from './model';

export interface WeekScore { week: number; key: string; points: number; opp: string; oppPoints: number }

export function weekScores(games: Game[]): WeekScore[] {
  return games.filter((g) => g.type === 'regular' && g.final).flatMap((g) => [
    { week: g.weeks[0], key: g.a.key, points: g.a.points, opp: g.b.key, oppPoints: g.b.points },
    { week: g.weeks[0], key: g.b.key, points: g.b.points, opp: g.a.key, oppPoints: g.a.points },
  ]);
}

export interface TeamAnalytics {
  key: string; games: number; wins: number; losses: number; ties: number; pf: number; pa: number; ppg: number; sd: number;
  allPlayW: number; allPlayL: number; allPlayT: number; allPlayPct: number; expectedWins: number; luck: number;
  recentAllPlayPct: number; medW: number; medL: number; medT: number; medianPct: number; recentMedianPct: number; power: number; powerRank: number; pastSos: number; remainingSos: number | null; remainingGames: number;
}

/**
 * All-play (the league's one luck measure, Dec 2026): each week a team is credited with the share of other teams it
 * outscored. Expected wins = the sum of those shares; Luck = actual wins − expected wins. (Median results are kept as
 * a labeled second view.) Power score (0–100) = 40% all-play win % + 20% all-play win % over the last 4 weeks +
 * 25% scoring + 15% actual win %.
 * Past SOS = opponents' average points per game (season), for opponents faced. Remaining SOS = same, for scheduled opponents.
 */
const ppg_ = (xs: { points: number }[]) => (xs.length ? xs.reduce((t, w) => t + w.points, 0) / xs.length : 0);
export function seasonAnalytics(games: Game[], keys: string[], remaining: { a: string; b: string }[] = []): TeamAnalytics[] {
  const ws = weekScores(games);
  const weeks = [...new Set(ws.map((w) => w.week))].sort((a, b) => a - b);
  const recent = new Set(weeks.slice(-4));
  const ppgOf = new Map<string, number>();
  for (const k of keys) { const s = ws.filter((w) => w.key === k); ppgOf.set(k, s.length ? s.reduce((t, w) => t + w.points, 0) / s.length : 0); }
  // league median each week: the GLDL "vs. the league median" measure
  const medOf = new Map<number, number>();
  for (const wk of weeks) { const xs = ws.filter((w) => w.week === wk).map((w) => w.points).sort((a, b) => a - b); medOf.set(wk, xs.length ? (xs[Math.floor((xs.length - 1) / 2)] + xs[Math.ceil((xs.length - 1) / 2)]) / 2 : 0); }
  const ppgs = [...ppgOf.values()]; const pMin = Math.min(...ppgs), pMax = Math.max(...ppgs);
  const out = keys.map((k) => {
    const mine = ws.filter((w) => w.key === k);
    let apW = 0, apL = 0, apT = 0, rW = 0, rG = 0, mW = 0, mL = 0, mT = 0, rmW = 0, rmG = 0, expAP = 0;
    for (const m of mine) {
      const others = ws.filter((w) => w.week === m.week && w.key !== k);
      const w = others.filter((o) => m.points > o.points).length, t = others.filter((o) => m.points === o.points).length, l = others.length - w - t;
      apW += w; apL += l; apT += t; if (others.length) expAP += (w + t / 2) / others.length;
      if (recent.has(m.week)) { rW += w + t / 2; rG += others.length; }
      const md = medOf.get(m.week) ?? 0;
      if (m.points > md) mW++; else if (m.points < md) mL++; else mT++;
      if (recent.has(m.week)) { rmW += m.points > md ? 1 : m.points === md ? 0.5 : 0; rmG++; }
    }
    const wins = mine.filter((m) => m.points > m.oppPoints).length, ties = mine.filter((m) => m.points === m.oppPoints).length;
    const pf = mine.reduce((s, m) => s + m.points, 0), pa = mine.reduce((s, m) => s + m.oppPoints, 0);
    const ppg = mine.length ? pf / mine.length : 0;
    const sd = mine.length > 1 ? Math.sqrt(mine.reduce((s, m) => s + (m.points - ppg) ** 2, 0) / (mine.length - 1)) : 0;
    const apTot = apW + apL + apT;
    const allPlayPct = apTot ? (apW + apT / 2) / apTot : 0;
    const recentAllPlayPct = rG ? rW / rG : allPlayPct;
    const medGames = mW + mL + mT; const medianPct = medGames ? (mW + mT / 2) / medGames : 0;
    const recentMedianPct = rmG ? rmW / rmG : medianPct;
    const exp = expAP; // expected wins = each week's share of teams outscored (all-play), the league's one luck measure
    const ppgPct = pMax > pMin ? (ppg_(mine) - pMin) / (pMax - pMin) : 0.5;
    const winPct = mine.length ? (wins + ties / 2) / mine.length : 0;
    const opps = mine.map((m) => ppgOf.get(m.opp) ?? 0);
    const rem = remaining.filter((r) => r.a === k || r.b === k).map((r) => ppgOf.get(r.a === k ? r.b : r.a) ?? 0);
    return {
      key: k, games: mine.length, wins, losses: mine.length - wins - ties, ties, pf, pa, ppg, sd,
      allPlayW: apW, allPlayL: apL, allPlayT: apT, allPlayPct, recentAllPlayPct,
      medW: mW, medL: mL, medT: mT, medianPct, recentMedianPct, expectedWins: exp, luck: wins + ties / 2 - exp,
      // Power (0–100): 40% all-play win %, 20% all-play win % over the last 4 weeks, 25% scoring
      // (points per game, scaled from the league's lowest to highest), 15% actual win %.
      power: 100 * (0.4 * allPlayPct + 0.2 * recentAllPlayPct + 0.25 * ppgPct + 0.15 * winPct), powerRank: 0,
      pastSos: opps.length ? opps.reduce((a, b) => a + b, 0) / opps.length : 0,
      remainingSos: rem.length ? rem.reduce((a, b) => a + b, 0) / rem.length : null, remainingGames: rem.length,
    };
  });
  [...out].sort((a, b) => b.power - a.power).forEach((t, i) => { t.powerRank = i + 1; });
  return out;
}

// ---------- optimal lineups ----------

export const SLOT_ELIGIBLE: Record<string, string[]> = {
  QB: ['QB'], RB: ['RB'], WR: ['WR'], TE: ['TE'], K: ['K'], DEF: ['DEF'],
  FLEX: ['RB', 'WR', 'TE'], WRRB_FLEX: ['RB', 'WR'], REC_FLEX: ['WR', 'TE'], SUPER_FLEX: ['QB', 'RB', 'WR', 'TE'],
  IDP_FLEX: ['DL', 'LB', 'DB'], DL: ['DL'], LB: ['LB'], DB: ['DB'],
};
export interface LineupPlayer { id: string; positions: string[]; points: number }

/**
 * Best legal lineup for the season's starting slots. Slots are filled from most to least restrictive, which is optimal
 * when the slot sets are nested (position ⊂ FLEX ⊂ SUPER_FLEX); otherwise an exact match is found.
 */
export function optimalLineup(players: LineupPlayer[], slots: string[]): { total: number; lineup: { slot: string; id: string | null; points: number }[]; nested: boolean } {
  const starting = slots.filter((s) => s !== 'BN' && s !== 'IR' && s !== 'TAXI');
  const order = [...starting].sort((a, b) => (SLOT_ELIGIBLE[a]?.length ?? 9) - (SLOT_ELIGIBLE[b]?.length ?? 9));
  const sets = [...new Set(starting)].map((s) => SLOT_ELIGIBLE[s] ?? [s]);
  const nested = sets.every((a) => sets.every((b) => a.every((x) => b.includes(x)) || b.every((x) => a.includes(x)) || !a.some((x) => b.includes(x))));
  const ranked = [...players].sort((a, b) => b.points - a.points);
  const fits = (p: LineupPlayer, slot: string) => { const elig = SLOT_ELIGIBLE[slot] ?? [slot]; return p.positions.some((x) => elig.includes(x)); };
  const at: (LineupPlayer | null)[] = order.map(() => null);
  if (nested) {
    const used = new Set<string>();
    order.forEach((slot, i) => { const best = ranked.find((p) => !used.has(p.id) && fits(p, slot)); if (best) { used.add(best.id); at[i] = best; } });
  } else {
    // 2023's overlapping flex spots (WR/RB, WR/TE, RB/WR/TE): take players from the top down whenever everyone chosen so far
    // can still be given a spot, moving earlier picks to another spot they fit. For this kind of problem that is exact.
    const seat = (p: LineupPlayer, seen: Set<number>): boolean => {
      for (let i = 0; i < order.length; i++) { if (seen.has(i) || !fits(p, order[i])) continue; seen.add(i); if (!at[i] || seat(at[i]!, seen)) { at[i] = p; return true; } }
      return false;
    };
    for (const p of ranked) if (at.some((x) => !x)) seat(p, new Set());
  }
  const lineup = order.map((slot, i) => ({ slot, id: at[i]?.id ?? null, points: at[i]?.points ?? 0 }));
  return { total: Math.round(lineup.reduce((s, l) => s + l.points, 0) * 100) / 100, lineup, nested };
}
