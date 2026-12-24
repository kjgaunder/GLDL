// @vitest-environment jsdom
// Dec 2026 combines, fourth round: Team analytics, power rankings on the Teams page, one Compare page, the Trade
// center, Keepers in Draft Central, How titles are won in the Hall, the Spoiler report with the close games, the
// scoring sandbox with the rules, and the calendar and every page on the League office page. Old addresses still
// open the right part with their filters and tabs, links into the Trade center use each part's own keys, and the
// menus follow.
import { describe, it, expect, vi, afterEach, beforeAll } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { ToCalendar, ToPart, ToSame, ToStrength, ToTabPart, ToAnchor } from '../components/ToSection';
import { blockHref, calcHref, calcLink, finderHref } from '../lib/tradeLinks';
import { HUBS, hubFor, tabFor } from '../components/hubs';
import { MERGED, pagePath } from '../lib/merged';
import { SECTIONS } from '../pages/SectionHub';

beforeAll(() => {
  (globalThis as unknown as { IntersectionObserver: unknown }).IntersectionObserver = class { observe() {} unobserve() {} disconnect() {} };
  Element.prototype.scrollIntoView = vi.fn();
  window.scrollTo = vi.fn() as never;
});
afterEach(() => { cleanup(); vi.clearAllMocks(); });
function Where() { const l = useLocation(); return <p>at {l.pathname}{l.search}{l.hash}</p>; }
const land = (from: string, path: string, el: React.ReactNode, to: string) => {
  cleanup();
  render(<MemoryRouter initialEntries={[from]}><Routes><Route path={path} element={el} /><Route path={to} element={<Where />} /></Routes></MemoryRouter>);
  return screen.getByText(/^at /).textContent!.slice(3);
};
const TITLES = ['dna', 'graveyard', 'byes'];

describe('Team analytics took in four pages', () => {
  it('opens each old page at its part, its own filters under its own key (season and team stay shared)', () => {
    expect(land('/explore/carry?season=2025&team=3&pos=RB&tab=boards', '/explore/carry', <ToPart to="/explore/analytics" section="carry" embed="carry" prefix />, '/explore/analytics'))
      .toBe('/explore/analytics?season=2025&team=3&carry-pos=RB&carry-tab=boards&tab=carry');
    expect(land('/explore/continuity?upto=9&tab=ranks', '/explore/continuity', <ToPart to="/explore/analytics" section="continuity" embed="cont" prefix />, '/explore/analytics'))
      .toBe('/explore/analytics?cont-upto=9&cont-tab=ranks&tab=continuity');
    expect(land('/explore/exposure?week=5&scope=roster', '/explore/exposure', <ToPart to="/explore/analytics" section="exposure" embed="expo" prefix />, '/explore/analytics'))
      .toBe('/explore/analytics?expo-week=5&expo-scope=roster&tab=exposure');
  });
  it('keeps How points were scored’s parts and filters as they were, at the new address', () => {
    expect(land('/explore/td?tab=bonus&bonus-tab=log&season=2025', '/explore/td', <ToSame to="/explore/analytics" def="td" />, '/explore/analytics')).toBe('/explore/analytics?tab=bonus&bonus-tab=log&season=2025');
    expect(land('/explore/td?season=2025&team=4', '/explore/td', <ToSame to="/explore/analytics" def="td" />, '/explore/analytics')).toBe('/explore/analytics?season=2025&team=4&tab=td');
  });
});

describe('the power rankings live on the Teams page', () => {
  it('opens power, odds and luck at their parts, and a card that opened one tab of luck opens that tab', () => {
    expect(land('/explore/power', '/explore/power', <ToStrength />, '/teams')).toBe('/teams?tab=power');
    expect(land('/explore/power?season=2025&power-week=9', '/explore/power', <ToStrength />, '/teams')).toBe('/teams?season=2025&power-week=9&tab=power');
    expect(land('/explore/power?tab=luck-ranks&season=2025', '/explore/power', <ToStrength />, '/teams')).toBe('/teams?tab=luck&season=2025&luck-tab=ranks');
    expect(land('/explore/power?tab=odds', '/explore/power', <ToStrength />, '/teams')).toBe('/teams?tab=odds');
    expect(land('/explore/odds?asof=9', '/explore/odds', <ToPart to="/teams" section="odds" embed="odds" prefix />, '/teams')).toBe('/teams?odds-asof=9&tab=odds');
  });
});

describe('the Trade center: finder, calculator and trade block on one page', () => {
  it('builds links with each part’s own keys, readable, the shared team kept', () => {
    expect(calcLink(7, 3, ['player:12'], ['pick:2027-1-3'])).toBe('/trade-center?tab=calc&lab-teams=7,3&lab-m=player:12~7,pick:2027-1-3~3');
    expect(calcHref({ tab: 'values' })).toBe('/trade-center?tab=calc&lab-tab=values');
    expect(finderHref({ mode: 'need', pos: 'RB', team: 4 })).toBe('/trade-center?tab=finder&tf-mode=need&tf-pos=RB&team=4');
    expect(finderHref({ want: 'player:9', mode: null })).toBe('/trade-center?tab=finder&tf-want=player:9');
    expect(blockHref('spare')).toBe('/trade-center?tab=block#spare');
  });
  it('sends the old addresses there with their filters, tabs and anchors', () => {
    expect(land('/trade-lab?teams=1,2&m=player:5~1&tab=build', '/trade-lab', <ToPart to="/trade-center" section="calc" embed="lab" prefix />, '/trade-center'))
      .toBe('/trade-center?lab-teams=1%2C2&lab-m=player%3A5%7E1&lab-tab=build&tab=calc');
    expect(land('/trade-finder?mode=need&pos=WR&team=3', '/trade-finder', <ToPart to="/trade-center" section="finder" embed="tf" prefix />, '/trade-center'))
      .toBe('/trade-center?tf-mode=need&tf-pos=WR&team=3&tab=finder');
    expect(land('/trade-block#block-alex-warman', '/trade-block', <ToPart to="/trade-center" section="block" embed="tb" prefix />, '/trade-center')).toBe('/trade-center?tab=block#block-alex-warman');
  });
});

describe('Keepers is a Draft Central tab', () => {
  it('opens the old page’s tab there, and the old cut review inside it', () => {
    expect(land('/keepers?tab=pool', '/keepers', <ToPart to="/draft" section="keepers" embed="keep" />, '/draft')).toBe('/draft?keep-tab=pool&tab=keepers');
    expect(land('/explore/cuts?tab=landed&season=2025', '/explore/cuts', <ToPart to="/draft" section="keepers" embed="cuts" extra={{ 'keep-tab': 'past' }} />, '/draft'))
      .toBe('/draft?cuts-tab=landed&season=2025&tab=keepers&keep-tab=past');
  });
});

describe('How titles are won is a Hall of Fame tab', () => {
  it('reads the old combined page’s ?tab= as the part, and moves an old single page’s tab to its own key', () => {
    expect(land('/explore/dna?tab=graveyard&gy-sort=pts', '/explore/dna', <ToTabPart to="/hall" tab="titles" parts={TITLES} />, '/hall')).toBe('/hall?gy-sort=pts&tab=titles&part=graveyard');
    expect(land('/explore/dna', '/explore/dna', <ToTabPart to="/hall" tab="titles" parts={TITLES} />, '/hall')).toBe('/hall?tab=titles');
    expect(land('/explore/byes?tab=list', '/explore/byes', <ToTabPart to="/hall" tab="titles" parts={TITLES} part="byes" embed="bye" />, '/hall')).toBe('/hall?bye-tab=list&tab=titles&part=byes');
  });
});

describe('the Spoiler report joined Close games & villains; the sandbox joined the rules', () => {
  it('opens the Spoiler report there, its manager following the whole page', () => {
    expect(land('/explore/spoilers?team=kyle-gaunder&last=2&tab=seeds', '/explore/spoilers', <ToPart to="/explore/heartbreak" section="spoilers" embed="spo" prefix alias={{ team: 'who' }} />, '/explore/heartbreak'))
      .toBe('/explore/heartbreak?who=kyle-gaunder&spo-last=2&spo-tab=seeds&tab=spoilers');
  });
  it('opens the scoring sandbox as the Rules page’s tab, with its own keys', () => {
    expect(land('/sandbox?rule=pass_td&to=6&tab=stand', '/sandbox', <ToPart to="/rules" section="sandbox" embed="sbx" prefix />, '/rules')).toBe('/rules?sbx-rule=pass_td&sbx-to=6&sbx-tab=stand&tab=sandbox');
  });
});

describe('the calendar and every page are on the League office page', () => {
  it('lands at their sections, and a link to one date lets the calendar bring it into view', () => {
    expect(land('/calendar', '/calendar', <ToCalendar />, '/s/office')).toBe('/s/office#g-calendar');
    expect(land('/calendar?event=lottery-2027', '/calendar', <ToCalendar />, '/s/office')).toBe('/s/office?event=lottery-2027');
    expect(land('/pages', '/pages', <ToAnchor to="/s/office" anchor="g-every-page" />, '/s/office')).toBe('/s/office#g-every-page');
  });
});

describe('the menus follow', () => {
  it('old addresses light the row of the page that holds them', () => {
    expect(hubFor('/explore/power')?.active.label).toBe('Teams');
    expect(hubFor('/explore/carry')?.active.label).toBe('League tables'); // 4.0: analytics, The Perfect GM and roster building share one row item
    expect(hubFor('/trade-lab')?.active.label).toBe('Front Office'); // 4.0: the trade center is My Team's Front Office
    expect(hubFor('/keepers')?.active.label).toBe('Draft Central');
    expect(hubFor('/players/compare')?.active.label).toBe('Player tables'); // 4.2: values, stats and compare are views of the player tables
    expect(hubFor('/calendar')?.active.label).toBe('Office');
    expect(tabFor('/sandbox')).toBe('league'); // 4.0: the rules are under League
  });
  it('rows got shorter: no Power rankings, Calculator, Keepers or Calendar row of their own', () => {
    const labels = HUBS.flatMap((h) => h.tabs.map((t) => t.label));
    for (const gone of ['Power rankings', 'Calculator', 'Keepers', 'Calendar', 'Finder']) expect(labels, gone).not.toContain(gone);
    // 4.0: six spots; Front Office is My Team's, the draft and trades are League's
    expect(HUBS.map((h) => h.title)).toEqual(['Games', 'My Team', 'Players', 'League', 'History', 'Commissioner’s Office']);
    expect(HUBS.find((h) => h.key === 'my')!.tabs.map((t) => t.label)).toEqual(['Team page', 'Front Office']);
  });
  it('cards point at the new pages and parts', () => {
    const cards = SECTIONS.flatMap((s) => s.groups.flatMap((g) => g.cards.map(([to]) => to)));
    for (const to of ['/explore/analytics', '/compare', '/trade-center', '/draft', '/draft?tab=keepers', '/hall', '/explore/report', '/rules?tab=sandbox', '/s/office#g-calendar', '/teams', '/players/values']) expect(cards, to).toContain(to);
    // the refinement (Dec 23, 2026): one card for each page, and its tabs are on the page
    expect(new Set(cards).size).toBe(cards.length);
    for (const tab of ['/trade-center?tab=calc', '/trade-center?tab=plan', '/trade-center?tab=block', '/hall?tab=titles', '/draft?tab=history']) expect(cards, tab).not.toContain(tab);
  });
  it('knows every new home', () => {
    expect(pagePath('/explore/td?tab=bonus')).toBe('/explore/analytics');
    expect(pagePath('/explore/bonus')).toBe('/explore/analytics');
    expect(pagePath('/trade-block#spare')).toBe('/trade-center');
    expect(pagePath('/explore/graveyard')).toBe('/hall');
    expect(pagePath('/explore/cuts')).toBe('/draft');
    expect(pagePath('/calendar?event=x')).toBe('/s/office');
    expect('/trade-center' in MERGED).toBe(false); // the Trade center is a page again
  });
});
