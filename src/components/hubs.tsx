import { HubArt } from './art';
// One place that says how the site is organised: five bottom tabs, and inside them a few tabbed hubs.
// Every page keeps its own address (old links keep working); pages that belong together share a tab strip,
// so they read and work as one page.
import { useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';

export type Tab = 'home' | 'league' | 'players' | 'trades' | 'history' | 'office';
export interface HubTab { to: string; label: string; match?: (path: string) => boolean; views?: [string, string][] }
export interface Hub { key: string; title: string; tab: Tab; tabs: HubTab[] }

const starts = (p: string) => (path: string) => path === p || path.startsWith(`${p}/`);

// Five bottom tabs (Home, League, Players, Trades & Draft, History) plus the League office,
// which opens from the header. No row has more than six pages; related pages share a row as views.
export const HUBS: Hub[] = [
  { key: 'league', title: 'League', tab: 'league', tabs: [
    { to: '/live', label: 'GLDL LIVE' },
    { to: '/league', label: 'Standings', match: (p) => p === '/league' },
    { to: '/scores', label: 'Scores', match: (p) => p === '/scores' || p === '/next-season' || p === '/weather' || p === '/explore/corrections' || p.startsWith('/matchup/'), views: [['/scores', 'This season'], ['/next-season', 'Next season'], ['/weather', 'Weather'], ['/explore/corrections', 'Score corrections']] },
    { to: '/playoffs', label: 'Playoffs', match: (p) => p === '/playoffs' || p === '/brackets' || p === '/explore/shuffle', views: [['/playoffs', 'Playoff picture'], ['/brackets', 'Bracket'], ['/explore/shuffle', 'Division shuffle']] },
    { to: '/teams', label: 'Teams', match: (p) => p === '/teams' || starts('/team')(p) },
    { to: '/explore/power', label: 'Power rankings', match: (p) => p === '/explore/power' || p === '/explore/odds' || p === '/explore/dynasty' || p === '/explore/luck', views: [['/explore/power', 'Power rankings'], ['/explore/dynasty', 'Dynasty power'], ['/explore/odds', 'Odds'], ['/explore/luck', 'Schedule luck']] },
    { to: '/explore/report', label: 'Analytics', match: (p) => p === '/explore/report' || p === '/explore/continuity' || p === '/explore/carry' || p === '/explore/td' || p === '/explore/bonus' || p === '/explore/exposure', views: [['/explore/report', 'Manager report'], ['/explore/carry', 'Carry Index'], ['/explore/continuity', 'Lineup continuity'], ['/explore/td', 'TD dependency'], ['/explore/bonus', '50+ yard bonus'], ['/explore/exposure', 'NFL exposure']] },
    { to: '/league/around', label: 'Stories', match: (p) => p === '/league/around' || p === '/explore/recap' || p.startsWith('/wrapped/'), views: [['/league/around', 'Around the League'], ['/explore/recap', 'Weekly recap & League Wrap']] },
  ] },
  { key: 'players', title: 'Players', tab: 'players', tabs: [
    { to: '/players', label: 'Search & news', match: (p) => p === '/players' || p === '/news' || p.startsWith('/explore/player/'), views: [['/players', 'Search'], ['/news', 'News']] },
    { to: '/players/values', label: 'Values', match: (p) => p === '/players/values' || p === '/explore/monopoly', views: [['/players/values', 'Values'], ['/explore/monopoly', 'Positional monopoly']] },
    { to: '/players/stats', label: 'Stats & compare', match: (p) => p === '/players/stats' || p === '/players/compare' || p === '/players/boom' || p === '/players/splits' || p === '/players/share', views: [['/players/stats', 'Stats'], ['/players/compare', 'Compare'], ['/players/boom', 'Boom or bust'], ['/players/splits', 'Splits'], ['/players/share', 'Target & touch share']] },
    { to: '/free-agents', label: 'Free agents', match: (p) => p === '/free-agents' || p === '/explore/waivers', views: [['/free-agents', 'Waiver wire'], ['/explore/waivers', 'Waiver returns']] },
    { to: '/rosters', label: 'Rosters', match: (p) => p === '/rosters' || p === '/explore/usage' || p === '/explore/stash' || p === '/explore/revolving', views: [['/rosters', 'Rosters & strength'], ['/explore/usage', 'Started vs. bench'], ['/explore/stash', 'Stash tracker'], ['/explore/revolving', 'Revolving Door']] },
    { to: '/kickoff', label: 'Kickoff planner' },
  ] },
  { key: 'trades', title: 'Trades & Draft', tab: 'trades', tabs: [
    { to: '/trade-center', label: 'Hub' },
    { to: '/explore/trades', label: 'History', match: (p) => p === '/explore/trades' || p === '/explore/partners' || p === '/explore/butterfly' || p.startsWith('/explore/trade/'), views: [['/explore/trades', 'Trade history'], ['/explore/partners', 'Trade partners'], ['/explore/butterfly', 'Butterfly Effect']] },
    { to: '/trade-lab', label: 'Calculator' },
    { to: '/trade-finder', label: 'Finder', match: (p) => p === '/trade-finder' || p === '/explore/expendables', views: [['/trade-finder', 'Trade finder'], ['/explore/expendables', 'The Expendables']] },
    { to: '/draft', label: 'Draft Central', match: (p) => p === '/draft' || p === '/explore/drafts' || p === '/explore/picks' || p === '/explore/board', views: [['/draft', 'Draft Central'], ['/explore/drafts', 'Draft classes'], ['/explore/picks', 'Pick trail'], ['/explore/board', 'Still on the board']] },
    { to: '/keepers', label: 'Keepers', match: (p) => p === '/keepers' || p === '/explore/cuts', views: [['/keepers', 'Keeper tracker'], ['/explore/cuts', 'Keeper cut review']] },
    { to: '/explore/moves', label: 'All moves' },
  ] },
  { key: 'history', title: 'History', tab: 'history', tabs: [
    { to: '/hall', label: 'Hall of Fame', match: (p) => p === '/hall' || p === '/explore' || p === '/explore/byes' || p === '/explore/dna' || p === '/explore/graveyard' || p === '/time-machine' || p.startsWith('/explore/season/'), views: [['/hall', 'Hall of Fame'], ['/time-machine', 'Time Machine'], ['/explore', 'Champions & seasons'], ['/explore/dna', 'Championship DNA'], ['/explore/graveyard', 'Graveyard'], ['/explore/byes', 'Bye week effect']] },
    { to: '/explore/records', label: 'Records', match: (p) => p === '/explore/records' || p === '/explore/score-records' || p === '/explore/watch' || p === '/explore/heartbreak' || p === '/explore/villains' || p === '/explore/spoilers', views: [['/explore/records', 'Record book'], ['/explore/score-records', 'Score records'], ['/explore/watch', 'Record watch'], ['/explore/heartbreak', 'Heartbreak Index'], ['/explore/villains', 'Villains'], ['/explore/spoilers', 'Spoiler report']] },
    { to: '/explore/managers', label: 'Managers', match: (p) => p === '/explore/managers' || p === '/explore/alltime' || p === '/explore/origins' || p === '/explore/churn' || p.startsWith('/explore/manager/'), views: [['/explore/managers', 'Managers'], ['/explore/alltime', 'All-time table'], ['/explore/origins', 'Roster origins'], ['/explore/churn', 'Roster churn']] },
    { to: '/explore/h2h', label: 'Rivalry center', match: (p) => starts('/explore/h2h')(p) || p === '/rivals' || p === '/explore/nemeses', views: [['/explore/h2h', 'Rivalry center'], ['/explore/h2h/all', 'All teams'], ['/explore/nemeses', 'Fantasy nemeses'], ['/rivals', 'Rivalry Week']] },
    { to: '/explore/whatif-rosters', label: 'What if', match: (p) => p === '/explore/whatif-rosters' || p === '/explore/whatif' || p === '/explore/one-player', views: [['/explore/whatif-rosters', 'What could have been'], ['/explore/one-player', 'One player away'], ['/explore/whatif', 'Schedule & lineup what-ifs']] },
  ] },
  { key: 'office', title: 'League office', tab: 'office', tabs: [
    { to: '/more', label: 'Office', match: (p) => p === '/more' || p === '/pages', views: [['/more', 'Office'], ['/pages', 'Every page']] },
    { to: '/rules', label: 'Rules', match: (p) => starts('/rules')(p) || p === '/sandbox', views: [['/rules', 'Rulebook'], ['/sandbox', 'Scoring sandbox']] },
    { to: '/calendar', label: 'Calendar' },
    { to: '/vote', label: 'Votes', match: (p) => p === '/vote' || p === '/proposals', views: [['/vote', 'Ballots & results'], ['/proposals', 'Suggest a change']] },
    { to: '/meeting', label: 'Meeting' },
    { to: '/account', label: 'Account', match: (p) => p === '/account' || p === '/official' || p === '/status' || p === '/signin' },
  ] },
];

const hit = (t: HubTab, path: string) => (t.match ? t.match(path) : path === t.to);
export function hubFor(path: string): { hub: Hub; active: HubTab } | null {
  for (const hub of HUBS) { const active = hub.tabs.find((t) => hit(t, path)); if (active) return { hub, active }; }
  return null;
}
export function tabFor(path: string): Tab {
  if (path === '/') return 'home';
  const h = hubFor(path); if (h) return h.hub.tab;
  return 'home';
}

/** The tab strip shared by every page in a hub. Teams has no single page, so it isn't a link unless you're on one. */
export function HubBar() {
  const { pathname } = useLocation();
  const h = hubFor(pathname);
  const row = useRef<HTMLDivElement>(null);
  // keep the current page's chip in view on phones, where the row scrolls sideways
  useEffect(() => { const el = row.current?.querySelector<HTMLElement>('.on'); el?.scrollIntoView({ block: 'nearest', inline: 'center' }); }, [pathname]);
  if (!h) return null;
  return (
    <nav className="hubbar" aria-label={h.hub.title}>
      <HubArt hub={h.hub.key} title={h.hub.title} />
      <div className="hub-tabs" role="tablist" ref={row}>
        {h.hub.tabs.map((t) => (
          <Link key={t.to} role="tab" aria-selected={t === h.active} className={t === h.active ? 'on' : ''} to={t.to}>{t.label}</Link>
        ))}
      </div>
      {h.active.views && (h.active.views.some(([to]) => to === pathname)) && (
        <div className="page-tabs" role="tablist" style={{ margin: '6px 0 0' }}>
          {h.active.views.map(([to, label]) => <Link key={to} role="tab" aria-selected={to === pathname} className={`pt-link ${to === pathname ? 'on' : ''}`} to={to}>{label}</Link>)}
        </div>
      )}
    </nav>
  );
}
