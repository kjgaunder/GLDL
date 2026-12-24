// One place that says how the site is organised (4.0): six spots (Home, Games, My Team, Players, League, History) and the
// Commissioner's Office. Every page belongs to exactly one of them and keeps its own address, so old links keep working.
// Each spot opens a real page; the row under the header lists the rest of that spot's pages.
import { NavLink, useLocation } from 'react-router-dom';
import { useMyTeam } from '../lib/myTeam';
import { SectionArt } from './art';

export type Tab = 'home' | 'games' | 'my' | 'players' | 'league' | 'history' | 'office';
export interface HubTab { to: string; label: string; match?: (path: string) => boolean; views?: [string, string][]; /** show the views as a second row under the spot's row */ sub?: boolean; /** which view an address belongs to, in the order of `views` */ subOf?: ((path: string) => boolean)[] }
export interface Hub { key: string; title: string; tab: Tab; tabs: HubTab[] }

const starts = (p: string) => (path: string) => path === p || path.startsWith(`${p}/`);

export const HUBS: Hub[] = [
  { key: 'games', title: 'Games', tab: 'games', tabs: [
    // 4.2: the week's games in one place: scores, GLDL LIVE and the recap are views of it
    { to: '/scores', label: 'This week', sub: true, match: (p) => p === '/scores' || p === '/next-season' || p === '/explore/corrections' || p.startsWith('/matchup/') || p === '/live' || p === '/league/around' || p === '/explore/recap' || p.startsWith('/wrapped/'),
      views: [['/scores', 'Scores'], ['/live', 'GLDL LIVE'], ['/league/around', 'Recap & stories']],
      subOf: [(p) => p === '/scores' || p === '/next-season' || p === '/explore/corrections' || p.startsWith('/matchup/'), (p) => p === '/live', (p) => p === '/league/around' || p === '/explore/recap' || p.startsWith('/wrapped/')] },
    { to: '/kickoff', label: 'Start or sit', match: (p) => p === '/kickoff' || p === '/weather' || p === '/players/boom' },
    { to: '/picks', label: 'Picks & trivia', match: (p) => p === '/picks' || p === '/trivia' },
  ] },
  // My Team is the viewer's own team page (or a picker at /my); Front Office is his trades, waivers and keepers.
  { key: 'my', title: 'My Team', tab: 'my', tabs: [
    { to: '/my', label: 'Team page' },
    { to: '/trade-center', label: 'Front Office', match: (p) => p === '/trade-center' || p === '/trade-finder' || p === '/trade-lab' || p === '/trade-block' || p === '/explore/expendables' },
  ] },
  { key: 'players', title: 'Players', tab: 'players', tabs: [
    // 4.4: the tables come first and are what the Players button opens; risers and the rookie class have their own spots
    { to: '/players/stats', label: 'Player tables', sub: true, match: (p) => p === '/players/values' || p === '/explore/monopoly' || p === '/players/stats' || p === '/compare' || p === '/players/compare' || p === '/players/splits' || p === '/players/share' || p === '/players/risers' || p === '/players/rookies' || p.startsWith('/explore/prospect/'),
      views: [['/players/stats', 'Stats'], ['/players/values', 'Values'], ['/players/risers', 'Risers & fallers'], ['/players/rookies', 'Rookies'], ['/compare', 'Compare']],
      subOf: [(p) => p === '/players/stats' || p === '/players/splits' || p === '/players/share', (p) => p === '/players/values' || p === '/explore/monopoly', (p) => p === '/players/risers', (p) => p === '/players/rookies' || p.startsWith('/explore/prospect/'), (p) => p === '/compare' || p === '/players/compare'] },
    { to: '/players', label: 'Search & news', match: (p) => p === '/players' || p === '/news' || p.startsWith('/explore/player/') },
    { to: '/free-agents', label: 'Waiver wire', match: (p) => p === '/free-agents' || p === '/explore/waivers' },
  ] },
  { key: 'league', title: 'League', tab: 'league', tabs: [
    { to: '/league', label: 'Standings & playoffs', match: (p) => p === '/league' || p === '/playoffs' || p === '/brackets' },
    { to: '/teams', label: 'Teams', match: (p) => p === '/teams' || starts('/team')(p) || p === '/rosters' || p === '/explore/dynasty' || p === '/explore/usage' || p === '/explore/power' || p === '/explore/odds' || p === '/explore/luck' },
    { to: '/draft', label: 'Draft Central', match: (p) => p === '/draft' || p === '/explore/drafts' || p === '/explore/picks' || p === '/explore/board' || p === '/keepers' || p === '/explore/cuts' },
    { to: '/explore/trades', label: 'Trades & moves', match: (p) => p === '/explore/trades' || p === '/explore/partners' || p === '/explore/butterfly' || p === '/explore/moves' || p.startsWith('/explore/trade/') },
    // one place for the league-wide tables that used to be three menu items (4.0)
    { to: '/explore/report', label: 'League tables', sub: true, match: (p) => p === '/explore/report' || p === '/explore/analytics' || p === '/explore/continuity' || p === '/explore/carry' || p === '/explore/td' || p === '/explore/bonus' || p === '/explore/exposure' || p === '/explore/movement' || p === '/explore/churn' || p === '/explore/revolving' || p === '/explore/stash' || p === '/explore/origins',
      views: [['/explore/report', 'The Perfect GM'], ['/explore/analytics', 'Team analytics'], ['/explore/movement', 'Roster building']],
      subOf: [(p) => p === '/explore/report', (p) => /^\/explore\/(analytics|continuity|carry|td|bonus|exposure)$/.test(p), (p) => /^\/explore\/(movement|churn|revolving|stash|origins)$/.test(p)] },
    { to: '/rules', label: 'Rules', match: (p) => starts('/rules')(p) || p === '/sandbox' || p === '/explore/glossary', views: [['/rules', 'Rulebook & scoring sandbox'], ['/explore/glossary', 'Stat glossary']] },
  ] },
  { key: 'history', title: 'History', tab: 'history', tabs: [
    { to: '/hall', label: 'Hall of Fame', match: (p) => p === '/hall' || p === '/explore' || p === '/explore/season-2021' || p === '/explore/byes' || p === '/explore/dna' || p === '/explore/graveyard' || p.startsWith('/explore/season/') },
    { to: '/explore/records', label: 'Records', match: (p) => p === '/explore/records' || p === '/explore/score-records' || p === '/explore/watch' },
    { to: '/explore/managers', label: 'Managers', match: (p) => p === '/explore/managers' || p === '/explore/alltime' || p.startsWith('/explore/manager/') },
    { to: '/explore/h2h', label: 'Rivalry center', match: (p) => starts('/explore/h2h')(p) || p === '/rivals' || p === '/explore/heartbreak' || p === '/explore/villains' || p === '/explore/nemeses' || p === '/explore/spoilers', views: [['/explore/h2h', 'Any two managers'], ['/explore/heartbreak', 'Close games, villains & spoilers']] },
    // 4.4: the Time Machine is a third way of looking back, so it sits with the other two instead of taking a spot of its own
    { to: '/explore/whatif-rosters', label: 'What If', sub: true, match: (p) => p === '/explore/whatif-rosters' || p === '/explore/whatif' || p === '/explore/one-player' || p === '/explore/shuffle' || p === '/time-machine',
      views: [['/explore/whatif-rosters', 'Alternate history'], ['/explore/shuffle', 'Division shuffle'], ['/time-machine', 'Time Machine']],
      subOf: [(p) => p === '/explore/whatif-rosters' || p === '/explore/whatif' || p === '/explore/one-player', (p) => p === '/explore/shuffle', (p) => p === '/time-machine'] },
  ] },
  { key: 'office', title: 'Commissioner’s Office', tab: 'office', tabs: [
    { to: '/s/office', label: 'Office', match: (p) => p === '/s/office' || p === '/more' || p === '/pages' || p === '/calendar' },
    { to: '/meeting', label: 'Annual meeting', match: (p) => p === '/meeting' || p === '/vote' || p === '/proposals' },
    { to: '/account', label: 'Account', match: (p) => p === '/account' || p === '/official' || p === '/status' || p === '/signin' || p === '/app', views: [['/account', 'My account'], ['/app', 'Phone app and alerts']] },
  ] },
];

/** Each spot's drawing in the graphics kit. */
const SECTION_OF: Record<string, string> = { my: 'my-team', office: 'commissioners-office' };
const hit = (t: HubTab, path: string) => (t.match ? t.match(path) : path === t.to);
export function hubFor(path: string): { hub: Hub; active: HubTab } | null {
  for (const hub of HUBS) { const active = hub.tabs.find((t) => hit(t, path)); if (active) return { hub, active }; }
  return null;
}
/** Where each old card page (/s/league and the rest) opens now: the first real page of its spot. */
export const OLD_SECTIONS: Record<string, string> = { league: '/league', players: '/players/stats', trades: '/trade-center', history: '/hall' };
/** `mine`: the address of the viewer's own current team page, which belongs to My Team. */
export function tabFor(path: string, mine?: string | null): Tab {
  if (path === '/') return 'home';
  if (path === '/my' || (mine && path === mine)) return 'my';
  if (path.startsWith('/s/')) { const k = path.slice(3); return k === 'office' ? 'office' : k === 'trades' ? 'my' : k === 'league' || k === 'players' || k === 'history' ? k : 'home'; }
  const h = hubFor(path); if (h) return h.hub.tab;
  return 'home';
}

/** The row under the header: the other pages of the spot you're in. The same row on every page (4.0); it took the
 *  place of the card pages, so no spot opens a page of buttons any more. */
export function HubBar() {
  const { pathname } = useLocation(), { to } = useMyTeam();
  // your own team page has Front Office as its last tab, so it needs no row above it (4.1)
  if ((!!to && pathname === to) || pathname === '/my') return null;
  const h = hubFor(pathname);
  if (!h) return null;
  const sub = h.active.sub ? h.active.views : undefined, at = sub && (sub[h.active.subOf?.findIndex((f) => f(pathname)) ?? -1] ?? sub.find(([v]) => v === pathname) ?? sub[0]);
  return (
    <>
      <nav className="secrow" aria-label={h.hub.title}>
        <span className="secrow-art" title={h.hub.title}><SectionArt section={SECTION_OF[h.hub.key] ?? h.hub.key} size={34} /></span>
        {h.hub.tabs.map((t) => <NavLink key={t.to} to={t.to === '/my' && to ? to : t.to} className={() => (t === h.active ? 'on' : '')} aria-current={t === h.active ? 'page' : undefined}>{t.label}</NavLink>)}
      </nav>
      {sub && <nav className="subrow" aria-label={h.active.label}>{sub.map((v) => <NavLink key={v[0]} to={v[0]} className={() => (v === at ? 'on' : '')} aria-current={v === at ? 'page' : undefined}>{v[1]}</NavLink>)}</nav>}
    </>
  );
}
