// What the alternate schedules say, in words: used on the What if page, team pages, season pages, the Hall and stories.
import type { SeasonPlay, Universe, UniTeam } from './universe';
import { sharedTitle } from './coChamps';

export const share = (n: number, of: number) => n / Math.max(1, of);
/** A share of simulations as people say it: never "0%" or "100%" when it did or didn't happen at least once. */
export const pctOf = (n: number, of: number) => { const x = (100 * n) / Math.max(1, of); return n === 0 ? '0%' : n === of ? '100%' : x < 1 ? 'under 1%' : x > 99 ? 'over 99%' : `${Math.round(x)}%`; };
/** The same share, short, for a table or a label on a bar. */
export const pctIn = (n: number, of: number) => pctOf(n, of).replace('under ', '<').replace('over ', '>');
export const rec = (w: number, weeks: number) => `${w}–${weeks - w}`;

/** Was the real schedule kind or cruel? By how often another schedule gave more wins. */
export function kindness(t: UniTeam): { key: 'easy' | 'kind' | 'typical' | 'tough' | 'cruel'; text: string } {
  const h = t.harder;
  return h >= 0.9 ? { key: 'cruel', text: 'One of the hardest schedules possible' } : h >= 0.7 ? { key: 'tough', text: 'A harder schedule than most' } : h <= 0.1 ? { key: 'easy', text: 'One of the easiest schedules possible' } : h <= 0.3 ? { key: 'kind', text: 'An easier schedule than most' } : { key: 'typical', text: 'A fairly typical schedule' };
}
export interface Fact { rid: string; text: string; weight: number; kind: 'missed' | 'lucky' | 'champ' | 'denied' | 'hard' | 'easy' | 'punished' }
/** The season's schedule stories, biggest first. `name` gives the short name for a roster id. */
export function uniFacts(u: Universe, name: (rid: string) => string): Fact[] {
  const out: Fact[] = [], n = u.sims, S = u.season;
  for (const t of u.teams) {
    const po = share(t.po, n), ti = share(t.ti, n), who = name(t.id), champ = u.champion === t.id || sharedTitle(S, t.id);
    if (u.full && !t.made && po >= 0.5) out.push({ rid: t.id, kind: 'missed', weight: 60 + po * 35, text: `${who} missed the ${S} playoffs, but would have made them in ${pctOf(t.po, n)} of the schedules the season could have had.` });
    if (u.full && t.made && po <= 0.4) out.push({ rid: t.id, kind: 'lucky', weight: 60 + (1 - po) * 32, text: `${who} made the ${S} playoffs with a schedule that worked out: it happens in only ${pctOf(t.po, n)} of the ones the season could have had.` });
    if (u.post && champ) out.push({ rid: t.id, kind: 'champ', weight: ti < 0.35 ? 90 : ti >= 0.7 ? 82 : 55, text: ti >= 0.995 ? `${who}’s ${S} team wins the title under every schedule we tried.` : `${who}’s ${S} champions win the title in ${pctOf(t.ti, n)} of possible schedules${ti < 0.35 ? '. Most of the time, someone else does' : ''}.` });
    if (u.post && !champ && ti >= 0.25) out.push({ rid: t.id, kind: 'denied', weight: 62 + ti * 40, text: `${who} would have won the ${S} title in ${pctOf(t.ti, n)} of possible schedules. The one he got wasn’t one of them.` });
    if (u.full && t.harder >= 0.95) out.push({ rid: t.id, kind: 'hard', weight: 58 + (t.avg - t.w) * 6, text: `${who} got one of the hardest ${S} schedules possible: ${t.w} wins, against ${t.avg.toFixed(1)} on average.` });
    if (u.full && t.harder <= 0.05) out.push({ rid: t.id, kind: 'easy', weight: 54 + (t.w - t.avg) * 6, text: `${who} got one of the easiest ${S} schedules possible: ${t.w} wins, against ${t.avg.toFixed(1)} on average.` });
  }
  return out.sort((a, b) => b.weight - a.weight);
}
/** What's different in another version of the season. */
export function changes(real: SeasonPlay, alt: SeasonPlay, name: (id: string) => string, season?: string): string[] {
  const out: string[] = [], dif = (a: string[], b: string[]) => a.filter((x) => !b.includes(x)), list = (l: string[]) => l.map(name).join(l.length > 2 ? ', ' : ' and ');
  const dot = (s: string) => (s.endsWith('.') ? s : `${s}.`);
  if (alt.champion && real.champion && alt.champion !== real.champion && season && sharedTitle(season, alt.champion)) out.push(`${name(alt.champion)} wins the final here. The real ${season} title belongs to both ${name(alt.champion)} and ${name(real.champion)}.`);
  else if (alt.champion && real.champion && alt.champion !== real.champion) out.push(dot(`${name(alt.champion)} wins the title instead of ${name(real.champion)}`)); else if (alt.champion && alt.champion === real.champion) out.push(`${name(alt.champion)} still wins the title.`);
  const inn = dif(alt.playoffs, real.playoffs), gone = dif(real.playoffs, alt.playoffs); if (inn.length) out.push(`${list(inn)} ${inn.length > 1 ? 'make' : 'makes'} the playoffs; ${list(gone)} ${gone.length > 1 ? 'miss' : 'misses'} them.`); else out.push('The same teams make the playoffs.');
  const d = dif(alt.divs, real.divs); if (d.length) out.push(`${list(d)} ${d.length > 1 ? 'win their divisions' : 'wins his division'} and the bye that comes with it.`);
  if (alt.punished && real.punished && alt.punished !== real.punished) out.push(dot(`${name(alt.punished)} takes the punishment instead of ${name(real.punished)}`));
  const un = alt.table.filter((t) => t.l === 0 && !real.table.find((x) => x.id === t.id && x.l === 0)); if (un.length) out.push(`${list(un.map((t) => t.id))} ${un.length > 1 ? 'go' : 'goes'} unbeaten in the regular season.`);
  return out;
}
export const biggest = (real: SeasonPlay, alt: SeasonPlay) => { const d = alt.table.map((t) => ({ id: t.id, d: t.w - real.table.find((x) => x.id === t.id)!.w })).sort((a, b) => b.d - a.d); return { up: d.filter((x) => x.d > 0 && x.d === d[0].d), down: d.filter((x) => x.d < 0 && x.d === d[d.length - 1].d) }; };
