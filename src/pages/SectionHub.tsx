// Section pages: each menu section opens a short page of cards, grouped by what you came for. A page is listed once; its
// tabs are on the page itself (Keepers is the one tab with its own card, since it has a deadline).
import { SectionArt } from '../components/art';
import { lazy, Suspense } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { useLeague } from '../lib/context';
import { shortTeam } from '../lib/model';
import { PEOPLE } from '../data/league';
import { useMyPerson } from '../lib/gameday';
import { useAuth } from '../lib/auth';
import { allEvents } from '../lib/calendar';
import { useNow } from '../lib/hooks';
import { inDays } from '../lib/format';
import { DisplaySettings } from '../components/DisplaySettings';
import { Embedded } from '../components/nav';
import { Skeleton, TeamBadge } from '../components/kit';
import { OLD_SECTIONS } from '../components/hubs';
// the League office page also holds the calendar and the list of every page (fourth round of combining)
const Calendar = lazy(() => import('./Calendar'));
const AllTools = lazy(() => import('./AllTools'));
const OFFICE_PARTS: [id: string, title: string][] = [['calendar', 'Calendar'], ['every-page', 'Every page']];

export type Card = [to: string, title: string, sub: string];
/** a team or a manager in the list under the cards */
interface Face { to: string; people: string[]; name: string; sub: string }
export interface Group { q: string; cards: Card[] }
export interface Section { key: string; title: string; intro: string; groups: Group[] }

export const SECTIONS: Section[] = [
  { key: 'league', title: 'League', intro: 'This week, the race, and the numbers behind it.', groups: [
    { q: 'This week', cards: [['/live', 'GLDL LIVE', 'Every score and play as it happens'], ['/scores', 'Scores', 'Every matchup, any week'], ['/league/around', 'Stories', 'Storylines, awards, the weekly recap'], ['/picks', 'Picks & trivia', 'Call the week, test yourself']] },
    { q: 'The race', cards: [['/league', 'Standings & playoffs', 'The table, the picture, the bracket'], ['/teams', 'Teams', 'Rankings, odds, luck, injuries, rosters'], ['/explore/report', 'The Perfect GM', 'Every decision, graded by what was known'], ['/explore/analytics', 'Team analytics', 'Who carries whom, and how']] },
  ] },
  { key: 'players', title: 'Players', intro: 'Find anyone, see what he’s worth, and how he’s done in GLDL.', groups: [
    { q: 'Look someone up', cards: [['/players', 'Player search', 'Everyone, the top 10, the news'], ['/players/values', 'Player values', 'What he’s worth, time bombs, who owns the best'], ['/players/stats', 'Player stats', 'Weekly stats, splits, share'], ['/compare', 'Compare', 'Players, teams or managers']] },
    { q: 'Set your team', cards: [['/kickoff', 'Start or sit', 'Kickoffs, boom or bust, weather'], ['/free-agents', 'Waiver wire', 'Who’s out there, and who fits you'], ['/explore/movement', 'Roster building', 'How every roster came together']] },
  ] },
  { key: 'trades', title: 'Front Office', intro: 'Trades, the draft, keepers, and plans for a rebuild or a run.', groups: [
    { q: 'Trades', cards: [['/trade-center', 'Trade center', 'Find a deal, plan ahead, test any trade, see who’s available'], ['/explore/trades', 'Trades & moves', 'Every deal and what it became']] },
    { q: 'The draft and keepers', cards: [['/draft', 'Draft Central', 'Lottery, order, mock draft, every past class'], ['/draft?tab=keepers', 'Keepers', 'Who stays, who goes']] },
  ] },
  { key: 'history', title: 'History', intro: 'Champions, records, rivalries, and seasons that could have gone another way.', groups: [
    { q: 'What happened', cards: [['/hall', 'Hall of Fame', 'Trophies, every season, how titles are won'], ['/explore/records', 'Record book', 'All-time bests, and records in reach'], ['/explore/h2h', 'Rivalry center', 'Any two managers, every game'], ['/hall?tab=managers', 'Managers', 'Everyone who’s played, ranked']] },
    { q: 'Drama and what-ifs', cards: [['/explore/heartbreak', 'Close games & nemeses', 'Heartbreaks, nemeses, spoilers'], ['/explore/whatif-rosters', 'Alternate history', 'Other schedules, moves undone'], ['/time-machine', 'Time Machine', 'The league on any date'], ['/players/values?tab=bombs&bomb-tab=off', 'Off a cliff', 'Aging stars who fell, and who was holding them']] },
  ] },
  { key: 'office', title: 'Commissioner’s Office', intro: 'Rules, dates, votes and your account.', groups: [
    { q: 'Rules', cards: [['/rules', 'Rulebook', 'Every rule, searchable'], ['/rules?tab=sandbox', 'Rule sandbox', 'Test up to five rule changes on past games'], ['/explore/glossary', 'Stat glossary', 'What every number means']] },
    { q: 'Dates and decisions', cards: [['/s/office#g-calendar', 'Calendar', 'Deadlines, draft, meeting'], ['/meeting', 'Annual meeting', 'Proposals, meeting mode, votes']] },
    { q: 'You and the site', cards: [['/account', 'Account', 'Your profile and password'], ['/app', 'Phone app and alerts', 'Install GLDL, choose your alerts'], ['/status', 'Connection check', 'Is Sleeper reachable?'], ['/s/office#g-every-page', 'Every page', 'The full list, searchable']] },
  ] },
];

export function sectionFor(path: string): Section | undefined {
  const base = path.split('?')[0];
  return SECTIONS.find((s) => s.groups.some((g) => g.cards.some(([to]) => to.split('?')[0] === base)));
}

export default function SectionHub() {
  const { key = '' } = useParams();
  const { current } = useLeague();
  const [me] = useMyPerson();
  const auth = useAuth();
  const now = useNow(60_000);
  const s = SECTIONS.find((x) => x.key === key);
  // the next league date, for the Calendar card (and the meeting's own countdown on its card)
  const upcoming = allEvents().filter((e) => e.at && e.at > now);
  const nextLine = (focus?: string) => { const e = focus ? upcoming.find((x) => x.focus === focus || x.id.includes(focus)) : upcoming[0]; return e?.at ? `${focus ? '' : `${e.title.split(' and ')[0]} `}${inDays(e.at.getTime(), now.getTime())}` : null; };
  // 4.0: only the Commissioner's Office is still a page of its own; the other card pages open their spot's first page
  if (!s || s.key !== 'office') return <Navigate to={OLD_SECTIONS[key] ?? '/'} replace />;
  const cur = current.data;
  // League: every team; History: every manager, in the team colors used everywhere else
  const kind: string = s.key;
  const faces: { q: string; list: Face[] } | null = kind === 'league' && cur ? { q: 'Every team', list: [...cur.teams].sort((a, b) => b.wins - a.wins || b.pf - a.pf).map((t) => ({ to: `/team/${cur.season}/${t.rosterId}`, people: t.people, name: shortTeam(t.people), sub: `${t.wins}–${t.losses}${t.ties ? `–${t.ties}` : ''}` })) }
    : kind === 'history' ? { q: 'Every manager', list: [...PEOPLE].sort((a, b) => Number(!!a.former) - Number(!!b.former) || Number(b.id === me) - Number(a.id === me)).map((p) => ({ to: `/explore/manager/${p.id}`, people: [p.id], name: p.name, sub: p.former ? 'former' : '' })) } : null;
  const base = s.key === 'office' ? officeGroups(s.groups, auth, nextLine) : s.groups;
  const groups = base;
  const display = s.key === 'office'; // the office page ends with this device's display settings
  return (
    <>
      <div className="pagehead sh-head"><div><h1><SectionArt section={({ office: 'commissioners-office', trades: 'my-team' } as Record<string, string>)[s.key] ?? s.key} size={44} /> {s.title}</h1><p className="muted">{s.intro}</p></div></div>
      {display && <nav className="sh-jump" aria-label="Jump to a group">{[...groups, ...OFFICE_PARTS.map(([, q]) => ({ q, cards: [] })), { q: 'Display', cards: [] }].map((g) => <a key={g.q} href={`#g-${slug(g.q)}`} onClick={(e) => { e.preventDefault(); document.getElementById(`g-${slug(g.q)}`)?.scrollIntoView({ behavior: 'smooth' }); }}>{g.q}</a>)}</nav>}
      {groups.map((g) => (
        <section key={g.q} id={`g-${slug(g.q)}`} className="sh-group jump-target">
          <h2>{g.q}</h2>
          <div className="home-tiles sh-tiles">{g.cards.map(([to, t, sub]) => <Link key={to} to={to} className="card home-tile"><b>{t}</b><span>{sub}</span></Link>)}</div>
        </section>
      ))}
      {faces && <section className="sh-group"><h2>{faces.q}</h2><ul className="shf">{faces.list.map((x) => <li key={x.to}><Link to={x.to}><TeamBadge people={x.people} size="sm" /><b>{x.name}</b>{x.sub && <small>{x.sub}</small>}</Link></li>)}</ul></section>}
      {s.key === 'office' && OFFICE_PARTS.map(([id, title]) => (
        <section key={id} id={`g-${id}`} className="sh-group jump-target">
          <h2>{title}</h2>
          <Embedded name={id === 'calendar' ? 'cal' : 'every'}><Suspense fallback={<Skeleton rows={4} />}>{id === 'calendar' ? <Calendar /> : <AllTools />}</Suspense></Embedded>
        </section>
      ))}
      {display && <section id="g-display" className="sh-group jump-target"><h2>Display</h2><DisplaySettings /></section>}
    </>
  );
}
const slug = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** League office extras: the next date on the Calendar card, the meeting's countdown, and links that depend on who
 *  you are (the Official panel for officials, sign-in for everyone else). These came from the old League office page. */
function officeGroups(groups: Group[], auth: ReturnType<typeof useAuth>, nextLine: (focus?: string) => string | null): Group[] {
  return groups.map((g) => {
    const cards = g.cards.map(([to, t, sub]): Card => {
      if (to === '/s/office#g-calendar') { const n = nextLine(); return [to, t, n ? `${sub} · next: ${n}` : sub]; }
      if (to === '/meeting') { const n = nextLine('meeting'); return [to, t, n ? `${sub} · ${n}` : sub]; }
      return [to, t, sub];
    });
    if (g.q === 'You and the site') {
      if (auth.official) cards.push(['/official', 'Official panel', 'Dates, ballots, members, tests']);
      if (!auth.member) cards.push(['/signin', 'Manager sign-in', 'Sign in, or join with the league code']);
    }
    return { ...g, cards };
  });
}
