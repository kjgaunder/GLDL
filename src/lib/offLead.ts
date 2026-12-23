// The offseason's lead story on Home: the next big date once it's close (the lottery, the draft, the meeting, a deadline),
// and the reigning champion the rest of the time. Everything comes from the calendar and the real Championship.
import { ordinal, scorePair } from './format';
import { teamPeopleLabel, shortTeam, type Game, type SeasonData } from './model';
import type { Resolved } from './calendar';
import { his, joint } from './pronoun';

export interface OffLead { kicker: string; right?: string; head: string; text: string; stats: { v: string; l: string }[]; /** whose colors to use */ people: string[] | null; to: string; go: string }
const NUM = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen'];
const GO: Record<string, [string, string]> = { lottery: ['/draft?tab=lottery', 'Lottery odds'], draft: ['/draft', 'Draft Central'], meeting: ['/meeting', 'The meeting'], deadline: ['/s/office#g-calendar', 'The calendar'], game: ['/scores?tab=next', 'The schedule'] };

export function offLead(I: { season: string; games: Game[]; cur: SeasonData; champion: readonly string[] | null; /** seasons won before this one */ titles: number; events: Resolved[]; now: number; day: (ms: number) => number }): OffLead | null {
  const next = I.events.find((e) => e.at && e.focus && e.at.getTime() > I.now), days = next?.at ? Math.round((I.day(next.at.getTime()) - I.day(I.now)) / 864e5) : 99;
  if (next && days <= 14) {
    const [to, go] = GO[next.focus!] ?? GO.deadline, name = next.title.charAt(0).toLowerCase() + next.title.slice(1), short = next.focus === 'lottery' ? 'the lottery' : next.focus === 'draft' ? 'the draft' : next.focus === 'meeting' ? 'the annual meeting' : name;
    return { kicker: 'Offseason', right: next.whenLabel.replace(/, \d{4}/, '').replace(' · ', ', '), head: days <= 0 ? `Today: ${short.replace(/^the /, '')}` : days === 1 ? `${short.charAt(0).toUpperCase()}${short.slice(1)} is tomorrow` : `${NUM[days]} days to ${short}`, text: `${next.title}, ${next.whenLabel.replace(/, \d{4}/, '').replace(' · ', ' at ')}.${next.note ? ` ${next.note}` : ''}`, stats: [], people: null, to, go };
  }
  const g = I.games.find((x) => x.season === I.season && x.final && /^Championship/.test(x.label ?? '')); if (!I.champion || !g) return null;
  const won = [g.a, g.b].find((s) => s.people.join() === I.champion!.join()), lost = won === g.a ? g.b : g.a; if (!won) return null;
  const T = I.cur.season === I.season ? I.cur.teams.find((t) => t.rosterId === won.rosterId) : undefined, n = I.titles + 1, sl = scorePair(won.points, lost.points);
  return {
    kicker: `${I.season} champion`, head: `${shortTeam(won.people)} won it all`, people: [...won.people], to: `/explore/season/${I.season}`, go: `The ${I.season} season`,
    text: `${teamPeopleLabel(won.people)} beat ${teamPeopleLabel(lost.people)} ${sl} in the Championship for ${his(won.people)} ${n === 1 ? 'first' : ordinal(n)} title${joint(won.people) ? ' together' : ''}.`,
    stats: T ? [{ v: `${T.wins}–${T.losses}${T.ties ? `–${T.ties}` : ''}`, l: 'record' }, { v: Math.round(T.pf).toLocaleString('en-US'), l: `points, ${ordinal(1 + I.cur.teams.filter((x) => x.pf > T.pf).length)}` }] : [],
  };
}
