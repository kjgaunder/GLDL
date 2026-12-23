// Plain words for the Perfect GM's grades: what each one is made of, and the best and worst choice behind it.
import { CALL_LABEL } from './decide';
import type { DraftCall, Exit, GmFile, Grade, GradeKey, TradeSide } from './gm';
import { ordinal, plural, rate } from './format';

export const GRADE_NAME: Record<GradeKey | 'overall', string> = { overall: 'Overall', draft: 'Drafting', trade: 'Trading', wire: 'Waivers', lineup: 'Lineups', keep: 'Cuts', build: 'Roster strength', future: 'Planning ahead' };
export const GRADE_SHORT: Record<GradeKey, string> = { draft: 'Draft', trade: 'Trades', wire: 'Waivers', lineup: 'Lineups', keep: 'Cuts', build: 'Roster', future: 'Future' };
/** What the two halves of each grade measure. */
export const GRADE_HOW: Record<GradeKey, { looked: string; turned: string }> = {
  draft: { looked: 'how close each pick came to the most valuable player left on the board that day (early picks count more)', turned: 'what each pick has been worth since, against what its spot has usually turned into in GLDL drafts' },
  trade: { looked: 'market value received less market value given up, on the day', turned: 'average market value of each side since' },
  wire: { looked: 'projected points a week left on the wire by the best single pickup he didn’t make', turned: 'points his pickups started for him, over what a replacement would have scored' },
  lineup: { looked: 'projected points a game left on the bench (swaps under a point don’t count)', turned: 'points started as a share of his best possible lineup' },
  keep: { looked: 'market value cut while a less valuable player kept his spot', turned: 'what the players he cut have been worth since, per season' },
  build: { looked: 'how much of a lost star’s projected points his bench could cover', turned: 'his usual best projected lineup against the rest of the league’s' },
  future: { looked: 'value of the next two years’ picks held when each season ended, ranked', turned: 'value of players under 25 held when each season ended, ranked' },
};
const n0 = (x: number) => Math.round(x).toLocaleString('en-US'), one = rate, mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

export interface Reason { text: string; best?: { kind: 'draft' | 'trade' | 'cut' | 'add'; pid?: string; id: string; text: string }; worst?: { kind: 'draft' | 'trade' | 'cut' | 'add'; pid?: string; id: string; text: string } }
export const mine = <X extends { m: string }>(xs: X[], m: string) => xs.filter((x) => x.m === m);

/** Why a manager got the grade he did, from the choices behind it. */
export function reasonFor(f: GmFile, m: string, k: GradeKey, name: (pid: string) => string): Reason {
  const two = m.includes('+'), his = two ? 'their' : 'his', him = two ? 'them' : 'him', he = two ? 'they' : 'he', His = two ? 'Their' : 'His';
  if (k === 'draft') {
    const l = mine(f.drafts, m).filter((x) => !x.supp && x.n <= 50), d = mean(l.map((x) => x.since - x.usual)), bad = l.filter((x) => x.call === 'mistake' || x.call === 'questionable').length, s = [...l].sort((a, b) => b.since - b.usual - (a.since - a.usual)), b = s[0], w = [...l].filter((x) => x.call === 'mistake').sort((a, b) => (b.best[0]?.since ?? 0) - b.since - ((a.best[0]?.since ?? 0) - a.since))[0] ?? s[s.length - 1];
    return { text: `${plural(l.length, 'pick')}. On average each has been worth ${n0(Math.abs(d))} ${d >= 0 ? 'more' : 'less'} than its spot usually brings, and the market preferred someone else on ${bad}.`, best: b && { kind: 'draft', pid: b.pid, id: b.id, text: `${name(b.pid)}, ${b.season} ${b.label}` }, worst: w && { kind: 'draft', pid: w.pid, id: w.id, text: `${name(w.pid)}, ${w.season} ${w.label}${w.best[0] && w.call === 'mistake' ? ` (${name(w.best[0].pid)} was there)` : ''}` } };
  }
  if (k === 'trade') {
    const l = mine(f.trades, m), then = mean(l.map((x) => x.then[0] - x.then[1])), since = mean(l.map((x) => x.since[0] - x.since[1])), s = [...l].sort((a, b) => b.since[0] - b.since[1] - (a.since[0] - a.since[1])), top = (x: TradeSide, side: 0 | 1) => (side ? x.gave : x.got).filter((a) => a.startsWith('player:')).map((a) => name(a.slice(7)))[0] ?? 'picks';
    return { text: `${plural(l.length, 'trade')}. The average one was ${n0(Math.abs(then))} ${then >= 0 ? `in ${his} favor` : `against ${him}`} on the market that day, and has been ${n0(Math.abs(since))} ${since >= 0 ? `in ${his} favor` : `against ${him}`} since.`, best: s[0] && s[0].since[0] > s[0].since[1] ? { kind: 'trade', id: s[0].id, text: `getting ${top(s[0], 0)}, ${s[0].season}` } : undefined, worst: s.length && s[s.length - 1].since[0] < s[s.length - 1].since[1] ? { kind: 'trade', id: s[s.length - 1].id, text: `giving up ${top(s[s.length - 1], 1)}, ${s[s.length - 1].season}` } : undefined };
  }
  if (k === 'wire') {
    const l = mine(f.wire, m), best = l.map((x) => ({ x, b: x.best })).filter((y) => y.b).sort((a, b) => b.b!.pts - a.b!.pts)[0];
    return { text: `${one(mean(l.map((x) => x.adds)))} pickups a season, worth ${n0(mean(l.map((x) => x.started)))} started points. The best pickup ${he} passed on would have added ${one(mean(l.map((x) => x.left)))} projected points a week.`, best: best && { kind: 'add', pid: best.b!.pid, id: best.b!.pid, text: `${name(best.b!.pid)}, ${n0(best.b!.pts)} points started in ${best.x.season}` } };
  }
  if (k === 'lineup') {
    const l = mine(f.lines, m), g = l.reduce((s, x) => s + x.games, 0), eff = (100 * l.reduce((s, x) => s + x.actual, 0)) / Math.max(1, l.reduce((s, x) => s + x.best, 0)), mk = l.reduce((s, x) => s + x.calls.mistake, 0), lost = l.reduce((s, x) => s + x.lostFair, 0);
    return { text: `Started ${one(eff)}% of ${his} best possible points over ${plural(g, 'game')} and left ${one(l.reduce((s, x) => s + x.left * x.games, 0) / Math.max(1, g))} projected points a game on the bench. ${plural(mk, 'clear lineup mistake')}${lost ? `; the projections’ lineup would have turned ${plural(lost, 'loss')} into ${lost === 1 ? 'a win' : 'wins'}` : ''}.` };
  }
  if (k === 'keep') {
    const l = mine(f.exits, m).filter((x) => x.kind === 'cut' || x.kind === 'keeper' || x.kind === 'forced'), bad = l.filter((x) => x.call === 'mistake' || x.call === 'questionable'), w = [...(bad.length ? bad : l)].sort((a, b) => b.since - a.since)[0];
    return { text: `${plural(l.length, 'cut')} of players who mattered. ${bad.length ? `${bad.length} ${bad.length === 1 ? 'was' : 'were'} worth clearly more that day than someone who stayed.` : 'None was worth clearly more that day than someone who stayed.'}`, worst: w && { kind: 'cut', pid: w.pid, id: w.id, text: `${name(w.pid)}, ${w.season}${w.next ? '' : ''}` } };
  }
  const l = mine(f.build, m);
  if (k === 'build') { const p = mean(l.map((x) => x.power)), c = mean(l.map((x) => x.cover)); return { text: `${His} usual best lineup projected ${Math.abs(Math.round((p - 1) * 100))}% ${p >= 1 ? 'above' : 'below'} the league’s average. When a key starter went down, ${his} bench could cover ${Math.round(c * 100)}% of those points.` }; }
  const last = l.sort((a, b) => b.season.localeCompare(a.season))[0];
  const now = last?.season === f.week.season && f.week.week < 17, rk = (n: number) => (n === 1 ? 'most' : `${ordinal(n)} most`);
  return { text: last ? `${now ? (two ? 'They hold' : 'He holds') : `When ${last.season} ended ${he} held`} the league’s ${rk(last.youthRank)} value in players under 25 and the ${rk(last.pickRank)} in the next two drafts’ picks.` : '' };
}
/** One line that puts the two halves together. */
export function gradeLine(g: Grade | undefined, name: string): string {
  if (!g) return `${name} hasn’t made enough moves to grade yet.`;
  const d = g.judgment - g.results;
  if (Math.abs(d) < 0.35) return g.score >= 0.3 ? 'Good choices, and they’ve paid off.' : g.score <= -0.6 ? 'The choices and the results have both lagged the league.' : 'Choices and results have been about what the league averages.';
  const His = name.includes('&') ? 'Their' : 'His'; return d > 0 ? `${His} choices looked better on the day than they’ve turned out.` : `${His} choices have turned out better than they looked on the day.`;
}
export const callWord = (c: DraftCall['call'] | Exit['call']) => (c === 'good' ? 'Good call' : c === 'fair' ? 'Fair' : CALL_LABEL[c]);
