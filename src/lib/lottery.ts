// G1 lottery entries and odds, a client-only simulator, and G2 draft order. No network or database access.
import type { Rng } from './schedule';

export interface LotteryPick {
  pick_id: string; original_team: string; current_team: string; rank: number; // 7–10 overall
  base: number; bonus: number; entries: number; traded: boolean; bonusKnown: boolean;
}
export interface DrawResult { slot: string; pick_id: string; original_team: string; current_team: string; entries: number; pool_total: number; ticket: number }

export const BASE = [11, 12, 13, 14];
export const BONUS: Record<number, number> = { 7: 2, 8: 1, 9: 0, 10: 0 };

/**
 * Build the four lottery picks. nonPlayoff: the four non-playoff teams in overall regular-season order (7th→10th).
 * losersFinish: final placement 7–10 when the losers bracket is complete.
 * owner(orig): current owner of that team's first-round pick (traded picks go to current owners).
 */
export function buildPicks(draftSeason: string, nonPlayoff: { team: string; roster: number }[], losersFinish: Record<string, number | undefined>, owner: (roster: number) => { team: string; traded: boolean }, label: (team: string) => string = (t) => t, tradedNote = 'confirm it froze at its original entries (G1) and whether any bonus was earned before the trade') {
  const flags: string[] = [];
  const picks: LotteryPick[] = nonPlayoff.map((t, i) => {
    const o = owner(t.roster);
    const finish = losersFinish[t.team];
    const earned = finish ? BONUS[finish] ?? 0 : 0;
    let bonus = earned;
    if (!finish) flags.push(`${label(t.team)}: losers-bracket finish not final, bonus unknown`);
    if (o.traded) { bonus = 0; flags.push(`${label(t.team)}’s pick was traded to ${label(o.team)}: ${tradedNote}`); }
    return { pick_id: `${draftSeason}-1-${t.roster}`, original_team: t.team, current_team: o.team, rank: 7 + i, base: BASE[i], bonus, entries: BASE[i] + bonus, traded: o.traded, bonusKnown: !!finish };
  });
  return { picks, flags };
}

/** Exact probability of each pick landing at 1.01–1.04, by enumerating every draw order. */
export function exactOdds(picks: Pick<LotteryPick, 'pick_id' | 'entries'>[]): Record<string, number[]> {
  const out: Record<string, number[]> = Object.fromEntries(picks.map((p) => [p.pick_id, [0, 0, 0, 0]]));
  const rec = (left: typeof picks, slot: number, prob: number) => {
    if (slot === 4 || !left.length) return;
    const total = left.reduce((s, p) => s + p.entries, 0);
    for (const p of left) {
      const pr = prob * (p.entries / total);
      out[p.pick_id][slot] += pr;
      rec(left.filter((x) => x !== p), slot + 1, pr);
    }
  };
  rec(picks, 0, 1);
  return out;
}

/** Simulation only: illustrates the odds. It cannot prove the official draw was fair. */
export function simulateDraw(picks: LotteryPick[], rng: Rng): DrawResult[] {
  let pool = [...picks];
  const res: DrawResult[] = [];
  for (let i = 0; i < 4 && pool.length; i++) {
    const total = pool.reduce((s, p) => s + p.entries, 0);
    const ticket = Math.floor(rng() * total);
    let acc = 0;
    const win = pool.find((p) => (acc += p.entries) > ticket)!;
    res.push({ slot: `1.0${i + 1}`, pick_id: win.pick_id, original_team: win.original_team, current_team: win.current_team, entries: win.entries, pool_total: total, ticket: ticket + 1 });
    pool = pool.filter((p) => p !== win); // remove only the winning pick's entries
  }
  return res;
}

export const cryptoRng: Rng = () => { const a = new Uint32Array(1); crypto.getRandomValues(a); return a[0] / 4294967296; };

/**
 * G2 order for one round, as original team ids. finals: team -> final placement 1–10.
 * wildCardLosers: the two Wild Card losers, ordered by reverse regular-season standing (worse first) under the
 * 2027–28 G2. Pass [] for the 2026–27 edition, where picks 5–10 follow reverse bracket finish.
 * lottery: the drawn original teams for 1.01–1.04 (round 1 only).
 */
export function roundOrder(round: number, finals: Record<string, number>, wildCardLosers: string[], lottery?: string[]): string[] {
  const at = (place: number) => Object.keys(finals).find((t) => finals[t] === place)!;
  const tail = [...wildCardLosers, at(4), at(3), at(2), at(1)];
  if (!wildCardLosers.length) { // 2026–27 edition (E3, F6): 1.05–1.10 by reverse Championship bracket finish; rounds 2–7 reverse final standings
    if (round === 1) return [...(lottery ?? ['TBD', 'TBD', 'TBD', 'TBD']), at(6), at(5), at(4), at(3), at(2), at(1)];
    return [10, 9, 8, 7, 6, 5, 4, 3, 2, 1].map(at);
  }
  if (round === 1) return [...(lottery ?? [at(10), at(9), at(8), at(7)].map(() => 'TBD')), ...tail];
  return [at(10), at(9), at(8), at(7), ...tail];
}

/** Keeper cuts (D2): IR players count toward the 20-player limit. */
export function keeperCuts(players: number, reserve: number, limit = 20) {
  const total = players; // the roster's players list already includes IR (reserve) players
  return { total, ir: reserve, cuts: Math.max(0, total - limit) };
}
