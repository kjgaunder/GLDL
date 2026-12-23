// The injury tax in words, shared by team pages, matchups, player pages and stories.
import type { Finish, Spell, TaxFile, TaxSeason, TaxTeam } from './injuryTax';
import { plural } from './format';

export const taxOf = (f: TaxFile | null | undefined, season: string, rid: number) => f?.seasons.find((s) => s.season === season)?.teams.find((t) => t.rid === rid) ?? null;
export const seasonTax = (f: TaxFile | null | undefined, season: string) => f?.seasons.find((s) => s.season === season) ?? null;
/** 1 = hit hardest that season. */
export const taxRank = (S: TaxSeason, t: TaxTeam) => 1 + S.teams.filter((x) => x.cost > t.cost + 0.05).length;
export const finText = (f: Finish) => `${f.w}–${f.l}${f.title ? ', champion' : f.made ? ', in the playoffs' : ', out of the playoffs'}`;
/** "Weeks 5–12" (or "Week 5"), with why when it's known. */
export const spellWeeks = (s: Spell) => (s.from === s.to ? `Week ${s.from}` : `Weeks ${s.from}–${s.to}`);
export const spellWhat = (s: Spell) => (s.what ? s.what.toLowerCase() : 'injured reserve');

/** Bad luck, good depth, or neither: the injuries set against how well the bench covered for them. */
export function luckOrDepth(S: TaxSeason, t: TaxTeam): { key: 'hit-held' | 'hit-sank' | 'ok-thin' | 'ok'; title: string; text: string } {
  const r = taxRank(S, t), n = S.teams.length, hard = r <= Math.ceil(n * 0.3) && t.starts >= 8, easy = r > Math.floor(n * 0.6), f = t.fill;
  if (hard && f != null && f >= 0.75) return { key: 'hit-held', title: 'Hit hard, and held up', text: `Few teams lost more, but the players who came in scored ${Math.round(f * 100)}% of what the injured starters were expected to.` };
  if (hard) return { key: 'hit-sank', title: 'Hit hard', text: f != null ? `Few teams lost more, and the players who came in managed only ${Math.round(f * 100)}% of what the injured starters were expected to score.` : 'Few teams lost more to injuries.' };
  if (easy && f != null && f < 0.65) return { key: 'ok-thin', title: 'Healthy, but thin', text: `Injuries cost less than they cost most teams. When they came, the fill-ins managed only ${Math.round(f * 100)}% of what was missing.` };
  return { key: 'ok', title: easy ? 'One of the healthier teams' : 'About an ordinary year', text: f != null ? `The players who came in scored ${Math.round(f * 100)}% of what the injured starters were expected to.` : 'No starter was out long enough to test the bench.' };
}
/** The one line that sums it up. */
export function taxLine(t: TaxTeam, name: (p: string) => string): string {
  const top = t.spells[0], h = t.healthy[1], better = h.w > t.real.w, made = h.made && !t.real.made, title = h.title && !t.real.title;
  if (t.cost < 5) return 'Injuries cost this team almost nothing.';
  return `Injuries cost about ${Math.round(t.cost)} points${top && top.cost >= t.cost * 0.25 ? `, ${Math.round(top.cost)} of them with ${name(top.pid)} out` : ''}. ${title ? `Healthy, the same season most likely ends with a title at ${h.w}–${h.l}.` : made ? `Healthy, the same season most likely goes ${h.w}–${h.l} and makes the playoffs.` : better ? `Healthy, the same season most likely goes ${h.w}–${h.l} instead of ${t.real.w}–${t.real.l}.` : `Healthy, the record most likely comes out ${h.w === t.real.w ? 'the same' : `no better (${h.w}–${h.l})`}.`}`;
}
export interface TaxPeak { season: string; m: string; rid: number }
/** All-time injury lists for the league page. */
export function taxRanks(f: TaxFile) {
  const T = f.seasons.flatMap((S) => S.teams.map((t) => ({ S, t }))), sp = T.flatMap(({ S, t }) => t.spells.map((s) => ({ S, t, s }))), by = <X,>(l: X[], g: (x: X) => number) => [...l].sort((a, b) => g(b) - g(a)), full = T.filter((x) => x.S.weeks >= 14);
  const wk = T.flatMap(({ S, t }) => t.weeks.map((w) => ({ S, t, w }))), mgr = new Map<string, { m: string; cost: number; weeks: number; starts: number; n: number }>(); for (const { S, t } of T) { const o = mgr.get(t.m) ?? { m: t.m, cost: 0, weeks: 0, starts: 0, n: 0 }; o.cost += t.cost; o.weeks += S.weeks; o.starts += t.starts; o.n++; mgr.set(t.m, o); }
  return {
    managers: [...mgr.values()].map((x) => ({ ...x, per: x.cost / x.weeks })).sort((a, b) => b.per - a.per),
    worstSeason: by(full, (x) => x.t.cost)[0], healthiest: by(full, (x) => -x.t.cost)[0], worstInjury: by(sp, (x) => x.s.cost)[0], worstWeek: by(wk, (x) => x.w.cost)[0],
    // most won with the most missing, and the best cover
    despite: by(full.filter((x) => x.t.real.made), (x) => x.t.cost + (x.t.real.title ? 40 : 0))[0], resilient: by(full.filter((x) => x.t.fill != null && x.t.starts >= 15), (x) => x.t.fill!)[0],
    stand: by(T.filter((x) => x.t.stand), (x) => x.t.stand!.pts)[0],
    // a playoff week, or a title, lost to it
    title: by(full.filter((x) => !x.t.real.title && x.t.healthy[1].title), (x) => (x.t.odds.title ? x.t.odds.title[1] - x.t.odds.title[0] : 0))[0], timing: by(wk.filter((x) => x.w.w >= 14 && x.w.cost >= 8), (x) => x.w.cost)[0],
  };
}
export const missed = (n: number) => plural(n, 'game');
