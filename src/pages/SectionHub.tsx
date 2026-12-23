// Card hubs (league decision, Dec 2026): each bottom-bar section opens a page of big colored cards, grouped by the
// question you came with. Tap a card, land on the page. No tab rows or sub-view chips; every old address still works.
import { lazy, Suspense } from 'react';
import { Link, Navigate, useParams } from 'react-router-dom';
import { useLeague } from '../lib/context';
import { teamPeopleLabel } from '../lib/model';
import { PEOPLE } from '../data/league';
import { useMyPerson } from '../lib/gameday';
import { useAuth } from '../lib/auth';
import { allEvents } from '../lib/calendar';
import { useNow } from '../lib/hooks';
import { DisplaySettings } from '../components/DisplaySettings';
import { Embedded } from '../components/nav';
import { Skeleton } from '../components/kit';
// the League office page also holds the calendar and the list of every page (fourth round of combining)
const Calendar = lazy(() => import('./Calendar'));
const AllTools = lazy(() => import('./AllTools'));
const OFFICE_PARTS: [id: string, title: string][] = [['calendar', 'Calendar'], ['every-page', 'Every page']];

export type Card = [to: string, title: string, sub: string];
export interface Group { q: string; cards: Card[] }
export interface Section { key: string; title: string; intro: string; groups: Group[] }

export const SECTIONS: Section[] = [
  { key: 'league', title: 'League', intro: 'This week, the standings, every team and the numbers behind them.', groups: [
    { q: 'What’s happening this week?', cards: [['/live', 'GLDL LIVE', 'Fantasy RedZone: live scores, TV mode'], ['/scores', 'Scores', 'Every matchup, corrections, next season'], ['/kickoff', 'Start or sit', 'Kickoff times, boom or bust, game day weather'], ['/league/around?tab=recap', 'Weekly recap', 'League Wrap: who won, who choked']] },
    { q: 'Who’s winning?', cards: [['/league', 'Standings & playoffs', 'The table, the playoff picture and the bracket'], ['/teams', 'Teams', 'Every team ranked, power rankings, odds and luck, rosters, starters vs. bench'], ['/teams?tab=power', 'Power rankings', 'Who’s best right now, playoff odds, schedule luck']] },
    { q: 'What’s the story?', cards: [['/league/around', 'Around the League', 'Storylines, awards, season reports, weekly recaps'], ['/explore/shuffle', 'Division shuffle', 'Other divisions, other outcomes']] },
    { q: 'Compare every team', cards: [['/explore/analytics', 'Team analytics', 'Carry Index, how points were scored, lineup continuity, NFL exposure'], ['/explore/report', 'Manager report', 'Lineup calls, waivers, drafting'], ['/compare', 'Compare', 'Players, teams or managers side by side']] },
  ] },
  { key: 'players', title: 'Players', intro: 'Find anyone, see what they’re worth, and how they’ve done in GLDL.', groups: [
    { q: 'Find a player', cards: [['/players', 'Players', 'Search every player, the top 10, the news'], ['/compare', 'Compare', 'Players side by side on any stats, or two teams or managers']] },
    { q: 'What’s he worth?', cards: [['/players/values', 'Player values', 'Three ratings, and who owns the top players']] },
    { q: 'How good is he?', cards: [['/players/stats', 'Player stats', 'Weekly stats, splits, target and touch share'], ['/kickoff', 'Start or sit', 'Boom or bust chances, kickoffs, weather']] },
    { q: 'Who’s available, who’s stashed?', cards: [['/free-agents', 'Waiver wire', 'Best free agents, what past claims produced'], ['/teams?tab=rosters', 'Rosters & strength', 'Every roster, compared, side by side'], ['/explore/movement', 'Roster building', 'Churn, the Revolving Door, stashes, origins']] },
  ] },
  { key: 'trades', title: 'Trades & Draft', intro: 'Make a deal, judge the old ones, and get ready for the draft.', groups: [
    { q: 'Make a deal', cards: [['/trade-center', 'Trade center', 'Find a deal, test it in the calculator, every trade block and the Expendables'], ['/trade-center?tab=calc', 'Trade calculator', 'Test any trade']] },
    { q: 'How did the old trades turn out?', cards: [['/explore/trades', 'Trades & moves', 'Every deal, partners, every move, the Butterfly Effect']] },
    { q: 'The draft and keepers', cards: [['/draft', 'Draft Central', 'Lottery, order, picks, mock draft, keepers, every past draft'], ['/draft?tab=keepers', 'Keeper tracker', 'Who stays, who goes, where past cuts landed']] },
  ] },
  { key: 'history', title: 'History', intro: 'Champions, records, rivalries and every manager since 2021.', groups: [
    { q: 'Champions', cards: [['/hall', 'Hall of Fame', 'Trophy room, banners, every season'], ['/hall?tab=titles', 'How titles are won and lost', 'Championship DNA, the Graveyard, byes'], ['/time-machine', 'Time Machine', 'The league on any date']] },
    { q: 'Records', cards: [['/explore/records', 'Record book', 'All-time, score records, records in reach'], ['/explore/heartbreak', 'Close games & villains', 'Heartbreaks, closest finishes, villains, nemeses, spoilers'], ['/explore/heartbreak?tab=spoilers', 'Spoiler report', 'Eliminated teams that mattered']] },
    { q: 'Rivalries', cards: [['/explore/h2h', 'Rivalry center', 'Any two managers, every pair, this year’s Rivalry Week']] },
    { q: 'Managers', cards: [['/explore/managers', 'Managers', 'Everyone who’s played, the all-time table'], ['/explore/movement', 'Roster building', 'Origins, moves, tenure and stashes']] },
    { q: 'Things to do', cards: [['/picks', 'Picks & trivia', 'Weekly picks and today’s trivia, with leaderboards'], ['/compare', 'Compare', 'Players, teams or managers side by side']] },
    { q: 'What if?', cards: [['/explore/whatif-rosters', 'What if', 'Moves undone, one player away, other schedules']] },
  ] },
  { key: 'office', title: 'League office', intro: 'Rules, calendar, votes, the annual meeting and your account.', groups: [
    { q: 'Rules', cards: [['/rules', 'Rulebook', 'Every rule, searchable'], ['/rules?tab=sandbox', 'Scoring sandbox', 'Test a rule change on past games'], ['/explore/glossary', 'Stat glossary', 'What every number means']] },
    { q: 'Dates and decisions', cards: [['/s/office#g-calendar', 'Calendar', 'Deadlines, draft, meeting'], ['/meeting', 'Annual meeting', 'Proposals, meeting mode, votes and results']] },
    { q: 'You and the site', cards: [['/account', 'Account', 'Your profile, password, leaving'], ['/app', 'Phone app and alerts', 'Install GLDL, choose your alerts'], ['/status', 'Connection check', 'Is Sleeper reachable?'], ['/s/office#g-every-page', 'Every page', 'The full list, searchable']] },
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
  const days = (at: Date) => { const d = Math.ceil((at.getTime() - now.getTime()) / 86400000); return `${d} day${d === 1 ? '' : 's'}`; };
  const nextLine = (focus?: string) => { const e = focus ? upcoming.find((x) => x.focus === focus || x.id.includes(focus)) : upcoming[0]; return e?.at ? `${focus ? '' : `${e.title.split(' and ')[0]} `}in ${days(e.at)}` : null; };
  if (!s) return <Navigate to="/" replace />;
  const cur = current.data;
  // League: every team as a card; History: every current manager as a card
  const extra: Group | null = s.key === 'league' && cur ? { q: 'Teams', cards: [...cur.teams].sort((a, b) => b.wins - a.wins || b.pf - a.pf).map((t) => [`/team/${cur.season}/${t.rosterId}`, teamPeopleLabel(t.people), `${t.teamName} · ${t.wins}–${t.losses}`] as Card) }
    : s.key === 'history' ? { q: 'Every manager', cards: [...PEOPLE].sort((a, b) => Number(!!a.former) - Number(!!b.former) || Number(b.id === me) - Number(a.id === me)).map((p) => [`/explore/manager/${p.id}`, p.name, p.former ? 'Former manager' : 'Franchise report and history'] as Card) } : null;
  const base = s.key === 'office' ? officeGroups(s.groups, auth, nextLine) : s.groups;
  const groups = extra ? (s.key === 'league' ? [base[0], base[1], extra, ...base.slice(2)] : [...base.slice(0, 3), extra, ...base.slice(3)]) : base;
  const display = s.key === 'office'; // the office page ends with this device's display settings
  return (
    <>
      <div className="pagehead sh-head"><div><h1>{s.title}</h1><p className="muted">{s.intro}</p></div></div>
      <nav className="sh-jump" aria-label="Jump to a group">{[...groups, ...(s.key === 'office' ? OFFICE_PARTS.map(([, q]) => ({ q, cards: [] })) : []), ...(display ? [{ q: 'Display', cards: [] }] : [])].map((g) => <a key={g.q} href={`#g-${slug(g.q)}`} onClick={(e) => { e.preventDefault(); document.getElementById(`g-${slug(g.q)}`)?.scrollIntoView({ behavior: 'smooth' }); }}>{g.q}</a>)}</nav>
      {groups.map((g) => (
        <section key={g.q} id={`g-${slug(g.q)}`} className="sh-group jump-target">
          <h2>{g.q}</h2>
          <div className="home-tiles sh-tiles">{g.cards.map(([to, t, sub]) => <Link key={to} to={to} className="card home-tile"><b>{t}</b><span>{sub}</span></Link>)}</div>
        </section>
      ))}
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
 *  you are (the Official panel for officials, sign-in for guests). These came from the old League office page. */
function officeGroups(groups: Group[], auth: ReturnType<typeof useAuth>, nextLine: (focus?: string) => string | null): Group[] {
  return groups.map((g) => {
    const cards = g.cards.map(([to, t, sub]): Card => {
      if (to === '/s/office#g-calendar') { const n = nextLine(); return [to, t, n ? `${sub} · next: ${n}` : sub]; }
      if (to === '/meeting') { const n = nextLine('meeting'); return [to, t, n ? `${sub} · ${n}` : sub]; }
      return [to, t, sub];
    });
    if (g.q === 'You and the site') {
      if (auth.official) cards.push(['/official', 'Official panel', 'Dates, ballots, members, tests']);
      if (!auth.member) cards.push(['/signin', 'Sign in or join', 'Owner sign-in with the league code']);
    }
    return { ...g, cards };
  });
}
