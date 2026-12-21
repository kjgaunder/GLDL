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
    { to: '/league', label: 'Standings', match: (p) => p === '/league' },
    { to: '/scores', label: 'Scores', match: (p) => p === '/scores' || p === '/next-season' || p.startsWith('/matchup/'), views: [['/scores', 'This season'], ['/next-season', 'Next season']] },
    { to: '/brackets', label: 'Playoffs' },
    { to: '/teams', label: 'Teams', match: (p) => p === '/teams' || starts('/team')(p) },
    { to: '/explore/power', label: 'Power & odds', match: (p) => p === '/explore/power' || p === '/explore/odds' },
    { to: '/league/around', label: 'Stories', match: (p) => p === '/league/around' || p === '/explore/recap' || p.startsWith('/wrapped/'), views: [['/league/around', 'Around the League'], ['/explore/recap', 'Weekly recap']] },
  ] },
  { key: 'players', title: 'Players', tab: 'players', tabs: [
    { to: '/players', label: 'Search & news', match: (p) => p === '/players' || p === '/news' || p.startsWith('/explore/player/'), views: [['/players', 'Search'], ['/news', 'News']] },
    { to: '/players/values', label: 'Values' },
    { to: '/players/stats', label: 'Stats & compare', match: (p) => p === '/players/stats' || p === '/players/compare', views: [['/players/stats', 'Stats'], ['/players/compare', 'Compare']] },
    { to: '/free-agents', label: 'Free agents' },
    { to: '/rosters', label: 'Rosters', match: (p) => p === '/rosters' || p === '/explore/usage', views: [['/rosters', 'Rosters & strength'], ['/explore/usage', 'Started vs. bench']] },
  ] },
  { key: 'trades', title: 'Trades & Draft', tab: 'trades', tabs: [
    { to: '/explore/trades', label: 'Trades', match: (p) => p === '/explore/trades' || p.startsWith('/explore/trade/') },
    { to: '/trade-lab', label: 'Calculator' },
    { to: '/trade-finder', label: 'Trade finder' },
    { to: '/draft', label: 'Draft center', match: (p) => p === '/draft' || p === '/explore/drafts', views: [['/draft', 'Draft center'], ['/explore/drafts', 'Draft classes']] },
    { to: '/keepers', label: 'Keepers' },
    { to: '/explore/moves', label: 'All moves' },
  ] },
  { key: 'history', title: 'History', tab: 'history', tabs: [
    { to: '/explore', label: 'Seasons', match: (p) => p === '/explore' || p.startsWith('/explore/season/') },
    { to: '/explore/records', label: 'Records', match: (p) => p === '/explore/records' || p === '/explore/score-records', views: [['/explore/records', 'Record book'], ['/explore/score-records', 'Score records']] },
    { to: '/explore/managers', label: 'Managers', match: (p) => p === '/explore/managers' || p === '/explore/alltime' || p.startsWith('/explore/manager/'), views: [['/explore/managers', 'Managers'], ['/explore/alltime', 'All-time table']] },
    { to: '/explore/h2h', label: 'Head-to-head', match: (p) => starts('/explore/h2h')(p) || p === '/rivals', views: [['/explore/h2h', 'Head-to-head'], ['/explore/h2h/all', 'All teams'], ['/rivals', 'Rivalry Week']] },
    { to: '/explore/whatif-rosters', label: 'What if', match: (p) => p === '/explore/whatif-rosters' || p === '/explore/whatif', views: [['/explore/whatif-rosters', 'What could have been'], ['/explore/whatif', 'Schedule & lineup what-ifs']] },
  ] },
  { key: 'office', title: 'League office', tab: 'office', tabs: [
    { to: '/more', label: 'Office' },
    { to: '/rules', label: 'Rules', match: starts('/rules') },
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
