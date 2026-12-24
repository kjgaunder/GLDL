// Why a season went the way it did: schedule, injuries and lineup calls put side by side, then in one sentence. When more
// than one is mentioned together, the number behind it is the whole season played again with both changed at once.
import type { LineSeason } from './gm';
import { sharedTitle } from './coChamps';
import type { TaxSeason, TaxTeam } from './injuryTax';
import type { Universe, UniTeam } from './universe';
import { kindness, pctOf } from './universeText';
import { taxRank } from './injuryText';
import { ordinal } from './format';

export interface Why { key: 'schedule' | 'injuries' | 'lineups'; tone: 'good' | 'bad' | 'even'; title: string; text: string; section: string }
export interface WhyIn { season: string; name: string; joint?: boolean; u: Universe | null; S: TaxSeason | null; t: TaxTeam | null; line: LineSeason | null; rid: number }
const n0 = (x: number) => Math.round(x).toLocaleString('en-US'), p = (x: number) => `${Math.round(x * 100)}%`;

export function whyParts({ u, S, t, line, rid }: WhyIn): Why[] {
  const out: Why[] = [], ut = u?.teams.find((x) => x.id === String(rid));
  if (u && ut) {
    // "Luck" elsewhere on the site counts every team every week, so a typical schedule gets words here, not a second small number
    const k = kindness(ut), d = ut.w - ut.avg, avg = `The average one gives ${ut.avg.toFixed(1)} wins.`;
    out.push({ key: 'schedule', tone: d >= 0.8 ? 'good' : d <= -0.8 ? 'bad' : 'even', title: k.key === 'typical' ? 'Schedule: about average' : `Schedule: ${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(1)} ${Math.abs(d).toFixed(1) === '1.0' ? 'win' : 'wins'}`,
      text: k.key === 'typical' ? `The matchups fell about as you’d expect. ${avg}` : ut.harder >= 0.985 ? `${k.text}: almost any other would have given more wins. ${avg}` : ut.harder <= 0.015 ? `${k.text}: almost no other would have given as many wins. ${avg}` : `${k.text}, harder than ${Math.round(ut.harder * 100)}% of the ones it could have had. ${avg}`, section: 'range' });
  }
  if (S && t) { const r = taxRank(S, t), n = S.teams.length; out.push({ key: 'injuries', tone: r <= Math.ceil(n * 0.3) && t.cost >= 40 ? 'bad' : r > n * 0.7 ? 'good' : 'even', title: `Injuries: −${n0(t.cost)} points`, text: `${r === 1 ? 'Hit hardest in the league' : r === n ? 'The healthiest team in the league' : `${ordinal(r)} most in the league`}, with ${t.starts} starter ${t.starts === 1 ? 'game' : 'games'} missed.`, section: 'injuries' }); }
  if (line) { const eff = (100 * line.actual) / Math.max(1, line.best), d = line.alt ? line.alt.fair.w - line.alt.real.w : 0; out.push({ key: 'lineups', tone: d >= 1 ? 'bad' : line.wonBold > 0 || d <= -1 ? 'good' : 'even', title: `Lineups: ${eff.toFixed(0)}% of the best possible`, text: d >= 1 ? `The projections’ own lineups would have won ${d} more ${d === 1 ? 'game' : 'games'}.` : d <= -1 ? `Beat the projections’ own lineups by ${-d} ${d === -1 ? 'win' : 'wins'}.` : 'About what the projections’ own lineups would have done.', section: 'lineups' }); }
  return out;
}
/** The one-sentence story, or null when nothing stands out. */
export function whyHeadline({ season, name, joint, u, t, line, rid }: WhyIn): string | null {
  const ut: UniTeam | undefined = u?.teams.find((x) => x.id === String(rid)); if (!u || !ut) return null;
  const made = ut.made, po = ut.po / u.sims, he = joint ? 'they' : 'he', his = joint ? 'their' : 'his', both = t?.odds.both.po, healthy = t?.odds.po[1];
  if (!u.full) return null;
  if (!made) {
    if (both != null && healthy != null && healthy - po >= 0.15 && po >= 0.15) return `${name} missed the ${season} playoffs through injuries and the schedule together: healthy, ${his} team makes them in ${p(healthy)} of the schedules it could have had.`;
    if (po >= 0.5) return `${name} missed the ${season} playoffs mostly because of the schedule. The same scores make them in ${pctOf(ut.po, u.sims)} of the ones it could have had.`;
    if (healthy != null && healthy >= 0.4 && healthy - po >= 0.25) return `Injuries ended ${name}’s ${season}: healthy, ${he} ${joint ? 'make' : 'makes'} the playoffs in ${p(healthy)} of possible schedules, up from ${p(po)}.`;
    if (line?.alt?.fair.made) return `${name} missed the ${season} playoffs on lineup calls: the projections’ own lineups go ${line.alt.fair.w}–${line.alt.fair.l} and get in.`;
    if (po <= 0.1 && (both ?? 0) <= 0.25) return `No other schedule, clean bill of health or better lineup was likely to save ${name}’s ${season}.`;
    return null;
  }
  if (u.post && (u.champion === ut.id || sharedTitle(season, ut.id))) { const ti = ut.ti / u.sims; return ti >= 0.9 ? `Nothing about ${name}’s ${season} title was luck: ${he} ${joint ? 'win' : 'wins'} it in ${pctOf(ut.ti, u.sims)} of possible schedules.` : ti < 0.4 ? `${name}’s ${season} title took some luck: ${he} ${joint ? 'win' : 'wins'} it in ${pctOf(ut.ti, u.sims)} of possible schedules.` : `${name} earned the ${season} title: ${he} ${joint ? 'win' : 'wins'} it in ${pctOf(ut.ti, u.sims)} of possible schedules.`; }
  if (u.post && t?.healthy[1].title && !t.real.title && !sharedTitle(season, ut.id)) return `Injuries may have cost ${name} the ${season} title: healthy, the same season most likely ends with it.`;
  if (t && t.cost >= 90 && made) return `${name} made the ${season} playoffs despite losing about ${n0(t.cost)} points to injuries${po <= 0.4 ? ', with help from the schedule' : ''}.`;
  if (po <= 0.4) return `The schedule was kind to ${name} in ${season}: these scores make the playoffs in only ${pctOf(ut.po, u.sims)} of the ones it could have had.`;
  if (po >= 0.95 && ut.w - ut.avg <= -1.5) return `${name} was better in ${season} than ${his} record: the same scores average ${ut.avg.toFixed(1)} wins.`;
  return null;
}
