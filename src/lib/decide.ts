// Was it a bad decision, or only a bad result? Every lineup call on the site is judged the same way, using only what was
// known before kickoff: Sleeper's projections for that week and whether the player was available.
import { optimalLineup, SLOT_ELIGIBLE } from './analytics';

export type Call = 'hindsight' | 'questionable' | 'mistake';
export const CALL_LABEL: Record<Call, string> = { hindsight: 'Hindsight', questionable: 'Questionable', mistake: 'Mistake' };
export const CALL_HOW: Record<Call, string> = {
  hindsight: 'A different choice would have worked, but nothing before kickoff pointed to it.',
  questionable: 'The bench player was projected higher, so there was another reasonable choice.',
  mistake: 'A clearly better option was there: the starter was out or on bye, or projected far behind.',
};
export interface CallIn {
  /** projected points before the game; null when Sleeper had none */ startProj: number | null; benchProj: number | null;
  /** what each did that week (see lib/nfl): p played, o out hurt, r injured reserve, b bye, s suspended … */ startSt?: string; pos?: string;
}
const AWAY: Record<string, string> = { b: 'on bye', r: 'on injured reserve', s: 'suspended', n: 'not on an NFL team', d: 'on a practice squad', o: 'ruled out', x: 'away from his team' };
const one = (x: number) => (Math.round(x * 10) / 10).toFixed(1).replace(/\.0$/, '');

/** One bench player who outscored a starter he could have replaced: how fair is it to blame the owner? */
export function judge({ startProj, benchProj, startSt, pos }: CallIn): { call: Call; why: string } {
  const s = startProj ?? 0, b = benchProj ?? 0;
  if (startSt && AWAY[startSt] && s < 1.5 && b >= 1.5) return { call: 'mistake', why: `The starter was ${AWAY[startSt]}.` };
  if (benchProj == null) return { call: 'hindsight', why: 'The bench player had no projection that week.' };
  if (startProj == null) return b >= 5 ? { call: 'questionable', why: `The starter had no projection; the bench player was projected for ${one(b)}.` } : { call: 'hindsight', why: 'Neither had much of a projection.' };
  const d = b - s, close = pos === 'K' || pos === 'DEF' ? 2 : 1;
  if (d >= 5 && b >= s * 1.4) return { call: 'mistake', why: `The bench player was projected for ${one(b)}, the starter for ${one(s)}.` };
  if (d >= close) return { call: 'questionable', why: `The bench player was projected higher, ${one(b)} to ${one(s)}.` };
  return { call: 'hindsight', why: d > -close ? `They were projected about the same (${one(s)} and ${one(b)}).` : `The starter was projected higher, ${one(s)} to ${one(b)}.` };
}

export interface LineupIn { players: string[]; starters: string[]; slots: string[]; positions: (pid: string) => string[]; proj: (pid: string) => number | null; pts: (pid: string) => number }
/** The lineup the projections pointed to, and what it would really have scored: the fair yardstick for an owner's calls.
 *  Swaps worth less than a point on paper don't count, so nobody is graded on a coin flip. */
export function projectedLineup({ players, starters, slots, positions, proj, pts }: LineupIn): { ids: string[]; projected: number; actual: number } {
  const own = new Set(starters);
  const opt = optimalLineup(players.map((id) => ({ id, positions: positions(id), points: (proj(id) ?? 0) + (own.has(id) ? 1 : 0) })), slots);
  const ids = opt.lineup.map((l) => l.id).filter((x): x is string => !!x);
  const r = (x: number) => Math.round(x * 100) / 100;
  return { ids, projected: r(ids.reduce((t, id) => t + (proj(id) ?? 0), 0)), actual: r(ids.reduce((t, id) => t + pts(id), 0)) };
}
export const canFill = (slot: string, positions: string[]) => positions.some((x) => (SLOT_ELIGIBLE[slot] ?? [slot]).includes(x));
