// @vitest-environment jsdom
// Dec 2026 combines, second round: pages that answered the same question share one page, each old address opens
// the right part with its filters, menus and cards use the new addresses, and team pages show keepers in the offseason.
import { readFileSync } from 'node:fs';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { FIXTURES } from '../lib/fixtures';
import { buildTeams, type SeasonData } from '../lib/model';
import type { SLeague, SUser, SRoster } from '../lib/sleeper';

const L = '1316434193596567552';
const league = FIXTURES[`/league/${L}`] as SLeague;
const users = FIXTURES[`/league/${L}/users`] as SUser[], rosters = FIXTURES[`/league/${L}/rosters`] as SRoster[];
const season: SeasonData = { leagueId: L, season: '2026', league, users, rosters, teams: buildTeams(league, users, rosters), fetchedAt: 0, stale: false };
const ok = <T,>(data: T) => ({ data, loading: false, refresh: () => {}, updatedAt: Date.now() });
const state: { phase: string; deadline: string } = { phase: 'offseason', deadline: '2099-06-30T23:59:00-04:00' };

vi.mock('../lib/context', () => ({ useLeague: () => ({ current: ok(season), games: ok({ games: [], raw: {}, regularWeeks: 14 }), nfl: ok({ week: 18, season: '2026', season_type: 'off' }), phase: state.phase, week: 18 }) }));
vi.mock('../lib/backend', async () => {
  const actual = await vi.importActual<typeof import('../lib/backend')>('../lib/backend');
  return { ...actual, backendReady: true, api: { keeperDeadline: async () => state.deadline } };
});
// one team with 24 players (one on IR, one on taxi), the best of them a kicker, who is never auto-kept
const ids = Array.from({ length: 24 }, (_, i) => String(9000 + i));
const roster = { ...rosters[0], players: ids.slice(0, 22), reserve: ids.slice(22, 23), taxi: ids.slice(23) };
const keeperSeason: SeasonData = { ...season, rosters: [roster, ...rosters.slice(1)] };
vi.mock('../pages/valueData', () => ({ useValues: () => ({ loading: false, vals: new Map(ids.map((id, i) => [id, { pos: i === 0 ? 'K' : 'WR', dyn: 1000 - i, value: 5000 - i * 10 }])) }) }));
vi.mock('../pages/exploreData', () => ({ usePlayers: () => ({ data: Object.fromEntries(ids.map((id, i) => [id, { full_name: `Player ${i}`, position: i === 0 ? 'K' : 'WR' }])), loading: false }) }));

import { ToAnchor, ToPart } from '../components/ToSection';
import { Embedded, Related, usePageTab, useResetParams, useTabHref } from '../components/nav';
import { MERGED, pagePath } from '../lib/merged';
import { HUBS } from '../components/hubs';
import { SECTIONS } from '../pages/SectionHub';
import { EXTRA, pageDirectory, teamSections } from '../components/Search';
import { STATS } from '../lib/glossary';
import { suggestKeepers, MAX_KEEPERS } from '../lib/keeperRules';
import { TeamKeepers } from '../components/TeamKeepers';
import { useKeeperWindow } from '../lib/keeperWindow';

afterEach(() => { cleanup(); state.phase = 'offseason'; state.deadline = '2099-06-30T23:59:00-04:00'; });
function Where() { const l = useLocation(); return <p>at {l.pathname}{l.search}{l.hash}</p>; }
const land = (from: string, path: string, el: React.ReactNode, to: string) => {
  cleanup();
  render(<MemoryRouter initialEntries={[from]}><Routes><Route path={path} element={el} /><Route path={to} element={<Where />} /></Routes></MemoryRouter>);
  return screen.getByText(/^at /).textContent!.slice(3);
};

describe('old addresses open the right part of the combined page', () => {
  it('moves the old page’s tab to its own key and keeps its filters', () => {
    expect(land('/weather?week=3', '/weather', <ToPart to="/kickoff" section="weather" embed="wx" />, '/kickoff')).toBe('/kickoff?week=3&tab=weather');
    expect(land('/playoffs?season=2025&tab=stand', '/playoffs', <ToPart to="/league" section="picture" embed="pic" />, '/league')).toBe('/league?season=2025&pic-tab=stand&tab=picture');
    expect(land('/explore/one-player?season=2025&tab=league', '/explore/one-player', <ToPart to="/explore/whatif-rosters" section="one" embed="opa" />, '/explore/whatif-rosters')).toBe('/explore/whatif-rosters?season=2025&opa-tab=league&tab=one');
  });
  it('gives a page that shares filter names with its neighbour its own names, but keeps season, manager and team shared', () => {
    expect(land('/explore/board?draft=2025&round=2&season=2025&tab=manager', '/explore/board', <ToPart to="/explore/drafts" section="board" embed="board" prefix />, '/explore/drafts'))
      .toBe('/explore/drafts?board-draft=2025&board-round=2&season=2025&board-tab=manager&tab=board');
    expect(land('/explore/watch?week=5&who=kyle-gaunder', '/explore/watch', <ToPart to="/explore/records" section="watch" embed="rw" prefix />, '/explore/records')).toBe('/explore/records?rw-week=5&who=kyle-gaunder&tab=watch');
  });
  it('scrolls to a section that took an old page in', () => {
    expect(land('/proposals', '/proposals', <ToAnchor to="/vote" anchor="proposals" />, '/vote')).toBe('/vote#proposals');
    expect(land('/explore/alltime?who=all', '/explore/alltime', <ToAnchor to="/explore/managers" anchor="alltime" />, '/explore/managers')).toBe('/explore/managers?who=all#alltime');
    expect(land('/pages', '/pages', <ToAnchor to="/s/office" anchor="g-every-page" />, '/s/office')).toBe('/s/office#g-every-page');
  });
  it('has a route for every old address, each sending it to its page', () => {
    const app = readFileSync('src/App.tsx', 'utf8');
    // redirects done by a component name their page there instead of in the route
    const BY_COMPONENT: Record<string, string> = { ToDraftHistory: '/draft', ToVotes: '/meeting', ToSpare: '/trade-center', More: '/s/office', ToStrength: '/teams', ToCalendar: '/s/office' };
    for (const [from, to] of Object.entries(MERGED)) {
      const line = app.split('\n').find((l) => l.includes(`path="${from}"`));
      expect(line, from).toBeTruthy();
      const comp = Object.keys(BY_COMPONENT).find((c) => line!.includes(`<${c} `) || line!.includes(`<${c}/>`) || line!.includes(`<${c} />`));
      if (comp) expect(BY_COMPONENT[comp], from).toBe(to);
      else expect(line, from).toContain(`"${to}"`);
    }
  });
});

describe('a page hosted with its own tabs', () => {
  function Hosted() {
    const [tab, bar] = usePageTab([{ key: 'title', label: 'Title teams' }, { key: 'compare', label: 'Compare' }]);
    const href = useTabHref();
    const reset = useResetParams();
    return <div>{bar}<p>showing {tab}</p><a href={href('compare', { team: '3' })}>link</a><button onClick={() => reset({ season: '2024', tab: 'compare' })}>reset</button></div>;
  }
  const page = (at: string) => render(<MemoryRouter initialEntries={[at]}><Routes><Route path="/x" element={<><Embedded name="dna" tabs><Hosted /></Embedded><Where /></>} /></Routes></MemoryRouter>);

  it('keeps its tab under its own key, so the combined page stays on its part', () => {
    page('/x?tab=dna&dna-tab=compare&gy-sort=pts');
    expect(screen.getByText('showing compare')).toBeTruthy();
    // 4.5: a hosted page's tabs are a drop-down (one row of tabs per page), with the same choices and addresses
    const pick = screen.getByRole('combobox') as HTMLSelectElement;
    expect(pick.value).toBe('compare'); expect([...pick.options].map((o) => o.text)).toEqual(['Title teams', 'Compare']);
    fireEvent.change(pick, { target: { value: 'title' } });
    expect(screen.getByText(/^at /).textContent).toBe('at /x?tab=dna&gy-sort=pts');
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'compare' } });
    expect(screen.getByText(/^at /).textContent).toBe('at /x?tab=dna&gy-sort=pts&dna-tab=compare');
  });
  it('links to its own tabs and starts over without touching the other parts', () => {
    page('/x?tab=dna&gy-sort=pts');
    expect(screen.getByRole('link', { name: 'link' }).getAttribute('href')).toBe('?tab=dna&gy-sort=pts&dna-tab=compare&team=3');
    fireEvent.click(screen.getByRole('button', { name: 'reset' }));
    expect(screen.getByText(/^at /).textContent).toBe('at /x?tab=dna&gy-sort=pts&season=2024&dna-tab=compare');
  });
});

describe('menus, cards and search use the new addresses', () => {
  const old = (to: string) => to.split(/[?#]/)[0] in MERGED;
  it('section cards and hub views', () => {
    for (const s of SECTIONS) for (const g of s.groups) for (const [to, title] of g.cards) expect(old(to), `${s.key}: ${title} → ${to}`).toBe(false);
    for (const h of HUBS) for (const t of h.tabs) { expect(old(t.to), t.label).toBe(false); for (const [to, l] of t.views ?? []) expect(old(to), l).toBe(false); }
  });
  it('search extras and the stat glossary', () => {
    for (const [to, l] of EXTRA) expect(old(to), l).toBe(false);
    for (const g of STATS) if (g.to) expect(old(g.to), g.name).toBe(false);
  });
  it('search still finds each part by its old name, and opens the part', () => {
    const dir = pageDirectory();
    const find = (label: string) => dir.find((d) => d.label === label)?.to;
    expect(find('Game day weather')).toBe('/kickoff?tab=weather');
    expect(find('Boom or bust')).toBe('/kickoff?tab=boom');
    expect(find('Playoff picture')).toBe('/league?tab=picture');
    expect(find('Pick trail')).toBe('/draft?tab=history&part=trail');
    expect(find('Record watch')).toBe('/explore/records?tab=watch');
    expect(find('Championship Graveyard')).toBe('/hall?tab=titles&part=graveyard');
    expect(find('One player away')).toBe('/explore/whatif-rosters?tab=one');
    expect(find('Keeper cut review')).toBe('/draft?tab=keepers&keep-tab=past');
    expect(find('Proposals')).toBe('/meeting?tab=proposals');
    expect(find('Rivalry Week')).toBe('/explore/h2h#rivals');
    expect(find('All-time table')).toBe('/hall?tab=managers#alltime');
    expect(find('Mock draft')).toBe('/draft?tab=mock'); // a part's own entry is no longer folded into its page's
  });
  it('tells two addresses of one page apart from two pages', () => {
    expect(pagePath('/brackets?season=2025')).toBe('/league');
    expect(pagePath('/league?tab=bracket')).toBe('/league');
    expect(pagePath('/explore/records#x')).toBe('/explore/records');
  });
  it('leaves a Related card for the page you are on out', () => {
    render(<MemoryRouter initialEntries={['/league']}><Related items={[{ to: '/brackets', title: 'Brackets' }, { to: '/scores', title: 'Scores' }]} /></MemoryRouter>);
    expect(screen.queryByRole('link', { name: /Brackets/ })).toBeNull();
    expect(screen.getByRole('link', { name: /Scores/ })).toBeTruthy();
  });
});

describe('keepers on team pages', () => {
  it('suggests the best by long-term value, never a kicker or defense, within the limit', () => {
    const many = Array.from({ length: 26 }, (_, i) => `p${i}`);
    const pos = (id: string) => (id === 'p0' ? 'K' : id === 'p1' ? 'DEF' : 'WR');
    const { keep, cut } = suggestKeepers(many, (id) => 100 - Number(id.slice(1)), pos);
    expect(keep).toHaveLength(MAX_KEEPERS);
    expect(keep).not.toContain('p0'); expect(keep).not.toContain('p1');
    expect(cut).toEqual(['p0', 'p1', 'p22', 'p23', 'p24', 'p25']);
  });
  function Win() { const w = useKeeperWindow(season); return <p>open {String(w.open)} {w.cutYear}</p>; }
  it('shows in the offseason before the cut-down deadline, not after it or during the season', async () => {
    render(<Win />);
    expect(await screen.findByText('open true 2027')).toBeTruthy();
    cleanup(); state.deadline = '2001-06-30T23:59:00-04:00';
    render(<Win />);
    expect(await screen.findByText('open false 2027')).toBeTruthy();
    cleanup(); state.deadline = '2099-06-30T23:59:00-04:00'; state.phase = 'regular';
    render(<Win />);
    expect(await screen.findByText('open false 2027')).toBeTruthy();
  });
  it('lists likely keepers and cuts with the deadline, and links to the planner', () => {
    const t = keeperSeason.teams.find((x) => x.rosterId === roster.roster_id)!;
    render(<MemoryRouter><TeamKeepers t={t} cur={keeperSeason} deadline="2027-06-30T23:59:00-04:00" /></MemoryRouter>);
    expect(screen.getByText(/Jun 30, 2027/).textContent).toContain('4 must go');
    const kept = screen.getByRole('heading', { name: 'Likely keepers' }).parentElement!.querySelectorAll('li');
    const cuts = screen.getByRole('heading', { name: 'Likely cuts' }).parentElement!.querySelectorAll('li');
    expect(kept).toHaveLength(MAX_KEEPERS);
    expect([...cuts].map((li) => li.textContent)).toEqual(['KPlayer 0own scale', 'WRPlayer 21979', 'WRPlayer 22978', 'WRPlayer 23977']); // the kicker is never auto-kept
    expect(screen.getByRole('link', { name: /Keeper tracker/ }).getAttribute('href')).toBe('/draft?tab=keepers');
  });
  it('is a team-page section in search only while it shows', () => {
    expect(teamSections(true).some(([id]) => id === 'keepers')).toBe(true);
    expect(teamSections(false).some(([id]) => id === 'keepers')).toBe(false);
  });
});
