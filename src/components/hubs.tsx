import { HubArt } from './art';
// One place that says how the site is organised (Dec 23, 2026): Home, League, My Team, Players, Front Office, History and the
// League Office. Every page belongs to exactly one of them and keeps its own address, so old links keep working.
import { Link, useLocation } from 'react-router-dom';
import { useMyTeam } from '../lib/myTeam';

export type Tab = 'home' | 'league' | 'my' | 'players' | 'trades' | 'history' | 'office';
export interface HubTab { to: string; label: string; match?: (path: string) => boolean; views?: [string, string][] }
export interface Hub { key: string; title: string; tab: Tab; tabs: HubTab[] }

const starts = (p: string) => (path: string) => path === p || path.startsWith(`${p}/`);

// My Team is the viewer's own team page (or a picker at /my), so it has no list here. The League Office opens from the header.
export const HUBS: Hub[] = [
  { key: 'league', title: 'League', tab: 'league', tabs: [
    { to: '/live', label: 'GLDL LIVE' },
    { to: '/league', label: 'Standings & playoffs', match: (p) => p === '/league' || p === '/playoffs' || p === '/brackets' || p === '/explore/shuffle', views: [['/league', 'Standings & playoffs'], ['/explore/shuffle', 'Division shuffle']] },
    { to: '/scores', label: 'Scores', match: (p) => p === '/scores' || p === '/next-season' || p === '/explore/corrections' || p.startsWith('/matchup/') },
    { to: '/teams', label: 'Teams', match: (p) => p === '/teams' || starts('/team')(p) || p === '/rosters' || p === '/explore/dynasty' || p === '/explore/usage' || p === '/explore/power' || p === '/explore/odds' || p === '/explore/luck' },
    { to: '/explore/analytics', label: 'Analytics', match: (p) => p === '/explore/analytics' || p === '/explore/continuity' || p === '/explore/carry' || p === '/explore/td' || p === '/explore/bonus' || p === '/explore/exposure' },
    { to: '/explore/report', label: 'The Perfect GM' },
    { to: '/league/around', label: 'Stories', match: (p) => p === '/league/around' || p === '/explore/recap' || p.startsWith('/wrapped/') },
    { to: '/picks', label: 'Picks & trivia', match: (p) => p === '/picks' || p === '/trivia' },
  ] },
  { key: 'players', title: 'Players', tab: 'players', tabs: [
    { to: '/players', label: 'Search & news', match: (p) => p === '/players' || p === '/news' || p.startsWith('/explore/player/') },
    { to: '/players/values', label: 'Values', match: (p) => p === '/players/values' || p === '/explore/monopoly' },
    { to: '/players/stats', label: 'Stats & compare', match: (p) => p === '/players/stats' || p === '/compare' || p === '/players/compare' || p === '/players/splits' || p === '/players/share', views: [['/players/stats', 'Stats, splits & share'], ['/compare', 'Compare players, teams, managers']] },
    { to: '/free-agents', label: 'Waiver wire', match: (p) => p === '/free-agents' || p === '/explore/waivers' },
    { to: '/explore/movement', label: 'Roster building', match: (p) => p === '/explore/movement' || p === '/explore/churn' || p === '/explore/revolving' || p === '/explore/stash' || p === '/explore/origins' },
    { to: '/kickoff', label: 'Start or sit', match: (p) => p === '/kickoff' || p === '/weather' || p === '/players/boom' },
  ] },
  { key: 'trades', title: 'Front Office', tab: 'trades', tabs: [
    { to: '/trade-center', label: 'Trade center', match: (p) => p === '/trade-center' || p === '/trade-finder' || p === '/trade-lab' || p === '/trade-block' || p === '/explore/expendables' },
    { to: '/explore/trades', label: 'Trades & moves', match: (p) => p === '/explore/trades' || p === '/explore/partners' || p === '/explore/butterfly' || p === '/explore/moves' || p.startsWith('/explore/trade/') },
    { to: '/draft', label: 'Draft Central', match: (p) => p === '/draft' || p === '/explore/drafts' || p === '/explore/picks' || p === '/explore/board' || p === '/keepers' || p === '/explore/cuts' },
  ] },
  { key: 'history', title: 'History', tab: 'history', tabs: [
    { to: '/hall', label: 'Hall of Fame', match: (p) => p === '/hall' || p === '/explore' || p === '/explore/byes' || p === '/explore/dna' || p === '/explore/graveyard' || p === '/time-machine' || p.startsWith('/explore/season/'), views: [['/hall', 'Hall of Fame'], ['/time-machine', 'Time Machine']] },
    { to: '/explore/records', label: 'Records', match: (p) => p === '/explore/records' || p === '/explore/score-records' || p === '/explore/watch' || p === '/explore/heartbreak' || p === '/explore/villains' || p === '/explore/nemeses' || p === '/explore/spoilers', views: [['/explore/records', 'Record book'], ['/explore/heartbreak', 'Close games, villains & spoilers']] },
    { to: '/explore/managers', label: 'Managers', match: (p) => p === '/explore/managers' || p === '/explore/alltime' || p.startsWith('/explore/manager/') },
    { to: '/explore/h2h', label: 'Rivalry center', match: (p) => starts('/explore/h2h')(p) || p === '/rivals' },
    { to: '/explore/whatif-rosters', label: 'Alternate history', match: (p) => p === '/explore/whatif-rosters' || p === '/explore/whatif' || p === '/explore/one-player' },
  ] },
  { key: 'office', title: 'League Office', tab: 'office', tabs: [
    { to: '/s/office', label: 'Office', match: (p) => p === '/more' || p === '/pages' || p === '/calendar' },
    { to: '/rules', label: 'Rules', match: (p) => starts('/rules')(p) || p === '/sandbox' || p === '/explore/glossary', views: [['/rules', 'Rulebook & scoring sandbox'], ['/explore/glossary', 'Stat glossary']] },
    { to: '/meeting', label: 'Annual meeting', match: (p) => p === '/meeting' || p === '/vote' || p === '/proposals' },
    { to: '/account', label: 'Account', match: (p) => p === '/account' || p === '/official' || p === '/status' || p === '/signin' || p === '/app', views: [['/account', 'My account'], ['/app', 'Phone app and alerts']] },
  ] },
];

const hit = (t: HubTab, path: string) => (t.match ? t.match(path) : path === t.to);
export function hubFor(path: string): { hub: Hub; active: HubTab } | null {
  for (const hub of HUBS) { const active = hub.tabs.find((t) => hit(t, path)); if (active) return { hub, active }; }
  return null;
}
/** `mine`: the address of the viewer's own current team page, which belongs to My Team. */
export function tabFor(path: string, mine?: string | null): Tab {
  if (path === '/') return 'home';
  if (path === '/my' || (mine && path === mine)) return 'my';
  const sec = path.match(/^\/s\/(league|players|trades|history|office)/); if (sec) return sec[1] as Tab;
  const h = hubFor(path); if (h) return h.hub.tab;
  return 'home';
}

/** Card hubs replaced the tab rows (Dec 2026): pages show one slim link back to their section's card page. */
export function HubBar() {
  const { pathname } = useLocation(), { to } = useMyTeam();
  const h = hubFor(pathname);
  if (!h || pathname === to) return null; // your own team page is its own section
  return (
    <nav className="hubbar slim" aria-label={h.hub.title}>
      <Link to={`/s/${h.hub.tab}`} className="hub-back"><HubArt hub={h.hub.key} title={`‹ ${h.hub.title}`} /></Link>
    </nav>
  );
}
