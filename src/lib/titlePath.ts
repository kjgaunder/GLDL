// Could I have won? (4.4). Two questions the older page couldn't answer for anyone but the real champion:
//  1. With one change (or his best lineup every week), how far does the SAME season go? The team's weekly points are
//     changed, the standings and seeds are redone with the real tiebreakers, and the whole bracket is played again with
//     every other team's real scores. So a team that missed the playoffs can make them and win it.
//  2. How good was the team's chance to begin with? The season is replayed many times on a random valid schedule, and
//     each playoff game is scored by picking one of each team's own regular-season weeks at random. The real playoff
//     weeks aren't reused, because with those the same team wins almost every replay.
// All of it is hindsight. Nothing here changes a result.
import { altSchedule, playSeason, POST_WEEKS, type SeasonPlay, type UniInput, type Weekly } from './universe';
import { mulberry32 } from './schedule';

export type Reach = 'champion' | 'final' | 'playoffs' | 'out';
export const REACH_N: Record<Reach, number> = { out: 0, playoffs: 1, final: 2, champion: 3 };
export const REACH_TEXT: Record<Reach, string> = { champion: 'Wins the title', final: 'Reaches the final', playoffs: 'Makes the playoffs', out: 'Misses the playoffs' };

/** How far a team gets in one played season. null until that season's playoffs are complete. */
export function reach(p: SeasonPlay, id: string): Reach | null {
  if (!p.champion) return null;
  return p.champion === id ? 'champion' : p.runnerUp === id ? 'final' : p.playoffs.includes(id) ? 'playoffs' : 'out';
}
/** The season with one team's weekly points changed (week 1 = the first regular-season week). */
export function withDeltas(U: UniInput, id: string, deltas: { week: number; gain: number }[]): UniInput {
  const reg = U.reg.map((w) => ({ ...w })), post = U.post.map((w) => ({ ...w }));
  for (const d of deltas) {
    const wk: Weekly | undefined = d.week <= U.regWeeks ? reg[d.week - 1] : post[d.week - U.regWeeks - 1];
    if (wk && id in wk) wk[id] = Math.round((wk[id] + d.gain) * 100) / 100;
  }
  return { ...U, reg, post };
}
/** The real season again with those changes: seeds redone, bracket replayed. */
export const replayReach = (U: UniInput, id: string, deltas: { week: number; gain: number }[]): Reach | null => reach(playSeason(withDeltas(U, id, deltas), U.real), id);

export interface FormOdds { sims: number; teams: Map<string, { po: number; fin: number; ti: number }> }
/** Replays on random schedules with playoff games scored from each team's own regular-season weeks. Same seed, same
 *  answer. Needs a finished regular season. */
export function formOdds(U: UniInput, sims = 2000, seed0 = 7_000_000): FormOdds | null {
  if (U.reg.length < U.regWeeks) return null;
  const ids = U.teams.map((t) => t.id), teams = new Map(ids.map((id) => [id, { po: 0, fin: 0, ti: 0 }])), n = POST_WEEKS(U);
  let done = 0;
  for (let i = 0; done < sims && i < sims * 2; i++) {
    const s = altSchedule(U, seed0 + i); if (!s) continue;
    const rng = mulberry32(seed0 * 3 + i), post: Weekly[] = Array.from({ length: n }, () => Object.fromEntries(ids.map((id) => [id, U.reg[Math.floor(rng() * U.reg.length)][id] ?? 0])));
    const p = playSeason({ ...U, post }, s); done++;
    for (const k of p.playoffs) teams.get(k)!.po++;
    if (p.champion) { teams.get(p.champion)!.ti++; teams.get(p.champion)!.fin++; }
    if (p.runnerUp) teams.get(p.runnerUp)!.fin++;
  }
  return { sims: done, teams };
}

/** The plain answer for one team. It never claims more than the numbers show. */
export function answer(i: { name: string; season: string; over: boolean; champion: boolean; move: { text: string; reach: Reach } | null; lineups: Reach | null; real: Reach | null; ti: number; sims: number; pct: string }): { answer: string; text: string; tone: 'yes' | 'close' | 'no' | 'open' } {
  const odds = i.sims ? `Replayed ${i.sims.toLocaleString('en-US')} times, this team wins the title in ${i.pct}.` : '';
  if (!i.over) return { answer: 'Still being decided.', tone: 'open', text: `The ${i.season} playoffs aren’t finished. ${odds ? `${odds} That is the whole season played again, not a forecast of the games left.` : ''}`.trim() };
  if (i.champion) return { answer: 'He did.', tone: 'yes', text: `${i.name} won the ${i.season} title. ${odds}`.trim() };
  if (i.move?.reach === 'champion') return { answer: 'Yes, with one change.', tone: 'yes', text: `${i.move.text} ${odds}`.trim() };
  if (i.lineups === 'champion') return { answer: 'Yes, with the right lineups.', tone: 'yes', text: `With his best lineup every week, ${i.name} wins the ${i.season} title. No single move does it alone. ${odds}`.trim() };
  const share = i.sims ? i.ti / i.sims : 0;
  if (share >= 0.15) return { answer: 'He had a real shot.', tone: 'close', text: `No single move or lineup wins it, but this was a title-level team. ${odds}` };
  const best = i.move && i.real && REACH_N[i.move.reach] > REACH_N[i.real] ? i.move : null;
  if (best) return { answer: 'Not the title, but further.', tone: 'close', text: `${best.text} ${odds}`.trim() };
  return { answer: share >= 0.05 ? 'A long shot.' : 'Not this year.', tone: 'no', text: `No single move or lineup gets ${i.name} further than he got. ${odds}`.trim() };
}
