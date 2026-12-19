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
  recentAllPlayPct: number; power: number; powerRank: number; pastSos: number; remainingSos: number | null; remainingGames: number;
}

/**
 * All-play: each week, a team "plays" every other team's score. Expected wins = Σ weekly (teams outscored + ½ ties) / (n−1).
 * Luck = actual wins − expected wins.
 * Power score (0–100) = 60% season all-play % + 25% all-play % over the last 4 completed weeks + 15% actual win %.
 * Past SOS = opponents' average points per game (season), for opponents faced. Remaining SOS = same, for scheduled opponents.
 */
export function seasonAnalytics(games: Game[], keys: string[], remaining: { a: string; b: string }[] = []): TeamAnalytics[] {
  const ws = weekScores(games);
  const weeks = [...new Set(ws.map((w) => w.week))].sort((a, b) => a - b);
  const recent = new Set(weeks.slice(-4));
  const ppgOf = new Map<string, number>();
  for (const k of keys) { const s = ws.filter((w) => w.key === k); ppgOf.set(k, s.length ? s.reduce((t, w) => t + w.points, 0) / s.length : 0); }
  const out = keys.map((k) => {
    const mine = ws.filter((w) => w.key === k);
    let apW = 0, apL = 0, apT = 0, exp = 0, rW = 0, rG = 0;
    for (const m of mine) {
      const others = ws.filter((w) => w.week === m.week && w.key !== k);
      const w = others.filter((o) => m.points > o.points).length, t = others.filter((o) => m.points === o.points).length, l = others.length - w - t;
      apW += w; apL += l; apT += t;
      if (others.length) exp += (w + t / 2) / others.length;
      if (recent.has(m.week)) { rW += w + t / 2; rG += others.length; }
    }
    const wins = mine.filter((m) => m.points > m.oppPoints).length, ties = mine.filter((m) => m.points === m.oppPoints).length;
    const pf = mine.reduce((s, m) => s + m.points, 0), pa = mine.reduce((s, m) => s + m.oppPoints, 0);
    const ppg = mine.length ? pf / mine.length : 0;
    const sd = mine.length > 1 ? Math.sqrt(mine.reduce((s, m) => s + (m.points - ppg) ** 2, 0) / (mine.length - 1)) : 0;
    const apTot = apW + apL + apT;
    const allPlayPct = apTot ? (apW + apT / 2) / apTot : 0;
    const recentAllPlayPct = rG ? rW / rG : allPlayPct;
    const winPct = mine.length ? (wins + ties / 2) / mine.length : 0;
    const opps = mine.map((m) => ppgOf.get(m.opp) ?? 0);
    const rem = remaining.filter((r) => r.a === k || r.b === k).map((r) => ppgOf.get(r.a === k ? r.b : r.a) ?? 0);
    return {
      key: k, games: mine.length, wins, losses: mine.length - wins - ties, ties, pf, pa, ppg, sd,
      allPlayW: apW, allPlayL: apL, allPlayT: apT, allPlayPct, expectedWins: exp, luck: wins - exp, recentAllPlayPct,
      power: 100 * (0.6 * allPlayPct + 0.25 * recentAllPlayPct + 0.15 * winPct), powerRank: 0,
      pastSos: opps.length ? opps.reduce((a, b) => a + b, 0) / opps.length : 0,
      remainingSos: rem.length ? rem.reduce((a, b) => a + b, 0) / rem.length : null, remainingGames: rem.length,
    };
  });
  [...out].sort((a, b) => b.power - a.power).forEach((t, i) => { t.powerRank = i + 1; });
  return out;
}

// ---------- optimal lineups ----------

const SLOT_ELIGIBLE: Record<string, string[]> = {
  QB: ['QB'], RB: ['RB'], WR: ['WR'], TE: ['TE'], K: ['K'], DEF: ['DEF'],
  FLEX: ['RB', 'WR', 'TE'], WRRB_FLEX: ['RB', 'WR'], REC_FLEX: ['WR', 'TE'], SUPER_FLEX: ['QB', 'RB', 'WR', 'TE'],
  IDP_FLEX: ['DL', 'LB', 'DB'], DL: ['DL'], LB: ['LB'], DB: ['DB'],
};
export interface LineupPlayer { id: string; positions: string[]; points: number }

/**
 * Best legal lineup for the season's starting slots. Slots are filled from most to least restrictive.
 * For nested slot sets (position ⊂ FLEX ⊂ SUPER_FLEX, as in GLDL) this greedy fill is optimal.
 */
export function optimalLineup(players: LineupPlayer[], slots: string[]): { total: number; lineup: { slot: string; id: string | null; points: number }[]; nested: boolean } {
  const starting = slots.filter((s) => s !== 'BN' && s !== 'IR' && s !== 'TAXI');
  const order = [...starting].sort((a, b) => (SLOT_ELIGIBLE[a]?.length ?? 9) - (SLOT_ELIGIBLE[b]?.length ?? 9));
  const used = new Set<string>();
  const lineup = order.map((slot) => {
    const elig = SLOT_ELIGIBLE[slot] ?? [slot];
    const best = players.filter((p) => !used.has(p.id) && p.positions.some((x) => elig.includes(x))).sort((a, b) => b.points - a.points)[0];
    if (best) used.add(best.id);
    return { slot, id: best?.id ?? null, points: best?.points ?? 0 };
  });
  const sets = [...new Set(starting)].map((s) => SLOT_ELIGIBLE[s] ?? [s]);
  const nested = sets.every((a) => sets.every((b) => a.every((x) => b.includes(x)) || b.every((x) => a.includes(x)) || !a.some((x) => b.includes(x))));
  return { total: Math.round(lineup.reduce((s, l) => s + l.points, 0) * 100) / 100, lineup, nested };
}
