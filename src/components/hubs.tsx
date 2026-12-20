import { HubArt } from './art';
// One place that says how the site is organised: five bottom tabs, and inside them a few tabbed hubs.
// Every page keeps its own address (old links keep working); pages that belong together share a tab strip,
// so they read and work as one page.
import { useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';

export type Tab = 'home' | 'league' | 'players' | 'history' | 'more';
export interface HubTab { to: string; label: string; match?: (path: string) => boolean; views?: [string, string][] }
export interface Hub { key: string; title: string; tab: Tab; tabs: HubTab[] }

const starts = (p: string) => (path: string) => path === p || path.startsWith(`${p}/`);

export const HUBS: Hub[] = [
  // One row of pages per bottom tab (no section layer on top).
  { key: 'league', title: 'League', tab: 'league', tabs: [
    { to: '/league', label: 'Standings', match: (p) => p === '/league' },
    { to: '/teams', label: 'Teams', match: (p) => p === '/teams' || starts('/team')(p) },
    { to: '/scores', label: 'Scores', match: (p) => p === '/scores' || p.startsWith('/matchup/') },
    { to: '/brackets', label: 'Playoffs' },
    { to: '/explore/power', label: 'Power & odds', match: (p) => p === '/explore/power' || p === '/explore/odds' },
    { to: '/explore/recap', label: 'Recaps' },
    { to: '/league/around', label: 'Around the League', match: (p) => p === '/league/around' || p.startsWith('/wrapped/') },
    { to: '/calendar', label: 'Calendar' },
  ] },
  { key: 'players', title: 'Players', tab: 'players', tabs: [
    { to: '/players', label: 'Search & news', match: (p) => p === '/players' || p === '/news' || p.startsWith('/explore/player/'), views: [['/players', 'Search'], ['/news', 'News']] },
    { to: '/players/stats', label: 'Stats' },
    { to: '/players/values', label: 'Values' },
    { to: '/players/compare', label: 'Compare' },
    { to: '/explore/trades', label: 'Trades', match: (p) => p === '/explore/trades' || p.startsWith('/explore/trade/') },
    { to: '/trade-lab', label: 'Trade calculator' },
    { to: '/trade-finder', label: 'Trade finder' },
    { to: '/free-agents', label: 'Free agents' },
    { to: '/rosters', label: 'Rosters', match: (p) => p === '/rosters' || p === '/explore/usage', views: [['/rosters', 'Rosters & strength'], ['/explore/usage', 'Started vs. bench']] },
    { to: '/explore/moves', label: 'All moves' },
  ] },
  { key: 'history', title: 'History', tab: 'history', tabs: [
    { to: '/explore', label: 'Seasons', match: (p) => p === '/explore' || p.startsWith('/explore/season/') },
    { to: '/explore/records', label: 'Records', match: (p) => p === '/explore/records' || p === '/explore/score-records', views: [['/explore/records', 'Record book'], ['/explore/score-records', 'Score records']] },
    { to: '/explore/managers', label: 'Managers', match: (p) => p === '/explore/managers' || p === '/explore/alltime' || p.startsWith('/explore/manager/'), views: [['/explore/managers', 'Managers'], ['/explore/alltime', 'All-time table']] },
    { to: '/explore/h2h', label: 'Head-to-head', match: (p) => starts('/explore/h2h')(p) || p === '/rivals', views: [['/explore/h2h', 'Head-to-head'], ['/rivals', 'Rivalry Week']] },
    { to: '/explore/drafts', label: 'Draft classes' },
    { to: '/explore/whatif-rosters', label: 'What if', match: (p) => p === '/explore/whatif-rosters' || p === '/explore/whatif', views: [['/explore/whatif-rosters', 'What could have been'], ['/explore/whatif', 'Schedule & lineup what-ifs']] },
  ] },
  { key: 'more', title: 'More', tab: 'more', tabs: [
    { to: '/more', label: 'Menu' },
    { to: '/draft', label: 'Draft' },
    { to: '/keepers', label: 'Keepers' },
    { to: '/rules', label: 'Rules', match: starts('/rules') },
    { to: '/meeting', label: 'Meeting' },
    { to: '/vote', label: 'Votes', match: (p) => p === '/vote' || p === '/proposals', views: [['/vote', 'Ballots & results'], ['/proposals', 'Suggest a change']] },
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
  if (['/official', '/account', '/status', '/signin'].some((p) => path.startsWith(p))) return 'more';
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
