import { vsScore, margin as fmtMargin } from './format';
// The weekly recap, built only from what happened: final Sleeper scores and player points for that week,
// records through that week, and moves made that week. Tone: factual summaries with a few fun headlines.
// Wording is picked deterministically from the week, so the same week always reads the same.
import type { Game, Team } from './model';
import type { SMatchup, SPlayer } from './sleeper';
import { optimalLineup } from './analytics';
import { playerName, playerPositions } from './allData';

const pickOf = <T,>(xs: T[], seed: number) => xs[Math.abs(seed) % xs.length];
const f2 = (x: number) => fmtMargin(x);

export interface PlayerLine { pid: string; pts: number; rid: number }
export interface TeamWeek { rid: number; pts: number; optimal: number | null; starters: PlayerLine[]; bench: PlayerLine[] }
export interface MatchStory { game: Game; winner: Game['a'] | null; loser: Game['a'] | null; margin: number; text: string; tags: string[]; stakes: number }
export interface Recap {
  headline: string; dek: string; gotw: MatchStory | null; stories: MatchStory[];
  standouts: PlayerLine[]; duds: (PlayerLine & { avg: number })[]; costly: { rid: number; lostBy: number; left: number; bestBench: PlayerLine | null }[];
  perfect: number[]; median: number; high: { rid: number; pts: number } | null; low: { rid: number; pts: number } | null;
}

export function teamWeek(m: SMatchup, slots: string[], players?: Record<string, SPlayer>): TeamWeek {
  const pp = m.players_points ?? {};
  const st = (m.starters ?? []).filter((p) => p && p !== '0');
  const starters = st.map((pid, i) => ({ pid, pts: m.starters_points?.[i] ?? pp[pid] ?? 0, rid: m.roster_id }));
  const bench = (m.players ?? []).filter((p) => !st.includes(p)).map((pid) => ({ pid, pts: pp[pid] ?? 0, rid: m.roster_id }));
  const optimal = players && m.players?.length && m.players_points ? optimalLineup(m.players.map((id) => ({ id, positions: playerPositions(players, id), points: pp[id] ?? 0 })), slots).total : null;
  return { rid: m.roster_id, pts: m.custom_points ?? m.points ?? 0, optimal, starters, bench };
}

interface Ctx {
  season: string; week: number; games: Game[]; raw: SMatchup[]; prior: Record<number, SMatchup[]>; slots: string[];
  players?: Record<string, SPlayer>; teams: Team[]; rank: (rid: number) => number | null; record: (rid: number) => string; label: (rid: number) => string;
  allTimeHigh?: number; rivalPairs?: Set<string>;
}

export function buildRecap(c: Ctx): Recap | null {
  const wk = c.games.filter((g) => g.final && g.weeks[g.weeks.length - 1] === c.week);
  if (!wk.length) return null;
  const tw = new Map(c.raw.map((m) => [m.roster_id, teamWeek(m, c.slots, c.players)]));
  const name = (pid: string) => playerName(c.players, pid);
  const cents = (x: number) => Math.round(x * 100);
  const seed = Number(c.season) * 31 + c.week;
  const single = wk.filter((g) => g.weeks.length === 1);
  const scores = single.flatMap((g) => [g.a, g.b]).sort((a, b) => b.points - a.points);
  const median = scores.length ? (scores[Math.floor((scores.length - 1) / 2)].points + scores[Math.ceil((scores.length - 1) / 2)].points) / 2 : 0;
  const high = scores[0] ? { rid: scores[0].rosterId, pts: scores[0].points } : null;
  const low = scores.length ? { rid: scores[scores.length - 1].rosterId, pts: scores[scores.length - 1].points } : null;

  // players: season average entering the week, from earlier weeks' lineups
  const avgBefore = new Map<string, { t: number; n: number }>();
  for (const ms of Object.values(c.prior)) for (const m of ms) (m.starters ?? []).forEach((p, i) => { if (!p || p === '0') return; const a = avgBefore.get(p) ?? { t: 0, n: 0 }; a.t += m.starters_points?.[i] ?? m.players_points?.[p] ?? 0; a.n++; avgBefore.set(p, a); });
  const allStarters = [...tw.values()].flatMap((t) => t.starters);
  const standouts = [...allStarters].sort((a, b) => b.pts - a.pts).slice(0, 5);
  const skill = (pid: string) => playerPositions(c.players, pid).some((p) => ['QB', 'RB', 'WR', 'TE'].includes(p));
  const duds = allStarters.filter((s) => skill(s.pid)).map((s) => { const a = avgBefore.get(s.pid); return { ...s, avg: a && a.n >= 3 ? a.t / a.n : 0 }; })
    .filter((s) => s.avg >= 12 && s.pts < s.avg * 0.45).sort((a, b) => (a.pts - a.avg) - (b.pts - b.avg)).slice(0, 4);
  const perfect = [...tw.values()].filter((t) => t.optimal != null && t.optimal > 0 && cents(t.optimal) - cents(t.pts) <= 0).map((t) => t.rid);

  const costly: Recap['costly'] = [];
  const stories: MatchStory[] = wk.map((g) => {
    const tied = cents(g.a.points) === cents(g.b.points);
    const [w, l] = g.a.points >= g.b.points ? [g.a, g.b] : [g.b, g.a];
    const margin = Math.abs(g.a.points - g.b.points);
    const tags: string[] = [];
    const parts: string[] = [];
    const two = g.weeks.length > 1;
    const lw = tw.get(l.rosterId), ww = tw.get(w.rosterId);
    const top = (t?: TeamWeek) => (t ? [...t.starters].sort((a, b) => b.pts - a.pts)[0] : undefined);
    const tW = top(ww), tL = top(lw);
    if (tied) parts.push(`${c.label(g.a.rosterId)} and ${c.label(g.b.rosterId)} tied at ${f2(g.a.points)}.`);
    else {
      const verb = margin < 3 ? pickOf(['survived', 'edged', 'held off'], seed + w.rosterId) : margin > 50 ? pickOf(['ran away from', 'flattened', 'rolled past'], seed + w.rosterId) : pickOf(['beat', 'got past', 'took down'], seed + w.rosterId);
      parts.push(`${c.label(w.rosterId)} ${verb} ${c.label(l.rosterId)} ${vsScore(w.points, l.points)}–${vsScore(l.points, w.points)}${two ? ' over two weeks' : ''}${margin < 1 ? `, a ${fmtMargin(margin)}-point finish` : ''}.`);
    }
    if (!two && tW && tW.pts > 0) parts.push(`${name(tW.pid)} led the winners with ${f2(tW.pts)}${tL && tL.pts > 0 ? `; ${name(tL.pid)} had ${f2(tL.pts)} for ${c.label(l.rosterId)}` : ''}.`);
    if (!two && !tied && lw?.optimal != null && cents(lw.optimal) > cents(w.points)) {
      const left = lw.optimal - lw.pts;
      const bb = [...lw.bench].sort((a, b) => b.pts - a.pts)[0] ?? null;
      parts.push(`The sting: ${c.label(l.rosterId)}’s best possible lineup would have scored ${f2(lw.optimal)} and won${bb ? `, with ${name(bb.pid)} (${f2(bb.pts)}) on the bench` : ''}.`);
      tags.push('Costly bench'); costly.push({ rid: l.rosterId, lostBy: margin, left, bestBench: bb });
    }
    if (!tied && !two) {
      if (w.points < median) tags.push('Lucky win');
      if (l.points > median) tags.push('Tough loss');
    }
    const rw = c.rank(w.rosterId), rl = c.rank(l.rosterId);
    if (!tied && rw && rl && rw - rl >= 4) { tags.push('Upset'); parts.push(`Upset alert: the No. ${rw} power-ranked team took down No. ${rl}.`); }
    if (c.rivalPairs?.has([...w.people, ...l.people].sort().join('|')) || (c.week === 1 && g.type === 'regular' && Number(c.season) >= 2026)) tags.push('Rivalry');
    if (g.type !== 'regular') tags.push(g.label ?? 'Playoffs');
    // records are regular-season only: a playoff result doesn't move them
    if (!tied && g.type === 'regular') parts.push(`${c.label(w.rosterId)} moves to ${c.record(w.rosterId)}; ${c.label(l.rosterId)} falls to ${c.record(l.rosterId)}.`);
    const stakes = (g.type !== 'regular' ? 40 : 0) + (rw && rl ? 20 - rw - rl : 0) + Math.max(0, 30 - margin) + (w.points + l.points) / 40;
    return { game: g, winner: tied ? null : w, loser: tied ? null : l, margin, text: parts.join(' '), tags, stakes };
  });
  stories.sort((a, b) => b.stakes - a.stakes);
  const gotw = stories[0] ?? null;

  // headline: the biggest story of the week
  let headline = '', dek = '';
  const champ = stories.find((s) => /championship/i.test(s.game.label ?? '') && s.winner);
  const close = [...stories].filter((s) => s.winner).sort((a, b) => a.margin - b.margin)[0];
  const upset = stories.find((s) => s.tags.includes('Upset'));
  if (champ) { headline = `${c.label(champ.winner!.rosterId)} wins the ${c.season} championship`; dek = `${vsScore(champ.winner!.points, champ.loser!.points)}–${vsScore(champ.loser!.points, champ.winner!.points)} over ${c.label(champ.loser!.rosterId)}${champ.game.weeks.length > 1 ? ' across the two-week final' : ''}.`; }
  else if (high && c.allTimeHigh != null && high.pts > c.allTimeHigh) { headline = `${c.label(high.rid)} sets a new GLDL record with ${f2(high.pts)}`; dek = 'The highest single-week score the league has seen.'; }
  else if (close && close.margin < 1) { headline = pickOf([`${c.label(close.winner!.rosterId)} wins by ${fmtMargin(close.margin)}. Breathe.`, `Decided by decimals: ${c.label(close.winner!.rosterId)} over ${c.label(close.loser!.rosterId)}`], seed); dek = `${vsScore(close.winner!.points, close.loser!.points)}–${vsScore(close.loser!.points, close.winner!.points)}.`; }
  else if (upset) { headline = `Upset: ${c.label(upset.winner!.rosterId)} knocks off ${c.label(upset.loser!.rosterId)}`; dek = `${vsScore(upset.winner!.points, upset.loser!.points)}–${vsScore(upset.loser!.points, upset.winner!.points)}.`; }
  else if (high) { headline = pickOf([`${c.label(high.rid)} lights up Week ${c.week} with ${f2(high.pts)}`, `Week ${c.week} belongs to ${c.label(high.rid)}`], seed); dek = `The week’s top score; the league median was ${f2(median)}.`; }
  return { headline, dek, gotw, stories, standouts, duds, costly, perfect, median, high, low };
}
