import { HubArt } from './art';
// One place that says how the site is organised: five bottom tabs, and inside them a few tabbed hubs.
// Every page keeps its own address (old links keep working); pages that belong together share a tab strip,
// so they read and work as one page.
import { Link, useLocation } from 'react-router-dom';

export type Tab = 'home' | 'league' | 'players' | 'history' | 'more';
export interface HubTab { to: string; label: string; match?: (path: string) => boolean }
export interface Hub { key: string; title: string; tab: Tab; tabs: HubTab[] }

const starts = (p: string) => (path: string) => path === p || path.startsWith(`${p}/`);

export const HUBS: Hub[] = [
  { key: 'league', title: 'League', tab: 'league', tabs: [
    { to: '/league', label: 'Standings', match: (p) => p === '/league' },
    { to: '/team/', label: 'Teams', match: starts('/team') },
    { to: '/calendar', label: 'Calendar' },
  ] },
  { key: 'scores', title: 'Scores & Records', tab: 'league', tabs: [
    { to: '/scores', label: 'Scores', match: (p) => p === '/scores' || p.startsWith('/matchup/') },
    { to: '/brackets', label: 'Brackets' },
    { to: '/explore/score-records', label: 'Score records' },
    { to: '/explore/records', label: 'Record book' },
  ] },
  { key: 'insights', title: 'Season Insights', tab: 'league', tabs: [
    { to: '/league/around', label: 'Around the League', match: (p) => p === '/league/around' || p.startsWith('/wrapped/') },
    { to: '/explore/recap', label: 'Weekly recap' },
    { to: '/explore/power', label: 'Power' },
    { to: '/explore/odds', label: 'Playoff odds' },
    { to: '/explore/whatif', label: 'What If' },
    { to: '/explore/whatif-rosters', label: 'What could have been' },
  ] },
  { key: 'players', title: 'Players', tab: 'players', tabs: [
    { to: '/players', label: 'Search', match: (p) => p === '/players' || p.startsWith('/explore/player/') },
    { to: '/players/values', label: 'Values' },
    { to: '/free-agents', label: 'Free agents' },
    { to: '/rosters', label: 'Rosters & strength' },
    { to: '/explore/usage', label: 'Started vs. bench' },
    { to: '/news', label: 'News' },
  ] },
  { key: 'trades', title: 'Trades', tab: 'players', tabs: [
    { to: '/explore/trades', label: 'Every trade', match: (p) => p === '/explore/trades' || p.startsWith('/explore/trade/') },
    { to: '/trade-lab', label: 'Trade calculator' },
    { to: '/explore/moves', label: 'All moves' },
  ] },
  { key: 'history', title: 'History', tab: 'history', tabs: [
    { to: '/explore', label: 'Seasons', match: (p) => p === '/explore' || p.startsWith('/explore/season/') },
    { to: '/explore/alltime', label: 'All-time' },
    { to: '/explore/h2h', label: 'Head-to-head', match: starts('/explore/h2h') },
    { to: '/explore/managers', label: 'Managers', match: (p) => p === '/explore/managers' || p.startsWith('/explore/manager/') },
    { to: '/explore/drafts', label: 'Draft classes' },
  ] },
  { key: 'more', title: 'More', tab: 'more', tabs: [
    { to: '/more', label: 'All' },
    { to: '/draft', label: 'Draft' },
    { to: '/rules', label: 'Rules', match: starts('/rules') },
    { to: '/meeting', label: 'Meeting' },
    { to: '/vote', label: 'Votes' },
    { to: '/proposals', label: 'Proposals' },
    { to: '/keepers', label: 'Keepers' },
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
  if (!h) return null;
  const siblings = HUBS.filter((x) => x.tab === h.hub.tab && x.tab !== 'more' && x.tab !== 'history');
  return (
    <nav className="hubbar" aria-label={h.hub.title}>
      <HubArt hub={h.hub.key} title={h.hub.title} />
      {siblings.length > 1 && <div className="hub-groups">{siblings.map((x) => <Link key={x.key} to={x.tabs[0].to === '/team/' ? '/league' : x.tabs[0].to} className={x.key === h.hub.key ? 'on' : ''}>{x.title}</Link>)}</div>}
      <div className="hub-tabs" role="tablist">
        {h.hub.tabs.filter((t) => t.to !== '/team/' || t === h.active).map((t) => (
          <Link key={t.to} role="tab" aria-selected={t === h.active} className={t === h.active ? 'on' : ''} to={t.to}>{t.label}</Link>
        ))}
      </div>
    </nav>
  );
}
