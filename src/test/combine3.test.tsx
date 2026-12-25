// @vitest-environment jsdom
// Dec 2026 combines, third round: more pages share one page, old addresses still open the right part (with their
// filters and tabs), a part that moved inside another section keeps its old link, and the menus follow.
import { describe, it, expect, vi, afterEach, beforeAll } from 'vitest';
import { render, screen, cleanup, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { ToDraftHistory, ToVotes } from '../components/ToSection';
import { JSection, JumpCards } from '../components/JumpCards';
import { CombinedParts } from '../pages/Combined';
import { HUBS, hubFor, tabFor } from '../components/hubs';
import { MERGED, pagePath } from '../lib/merged';

beforeAll(() => {
  // jsdom has no layout: sections draw when asked, scrolling is recorded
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

describe('old draft history addresses open Draft Central’s History tab at the part', () => {
  it('moves an old page’s tab and filters, and names the part', () => {
    expect(land('/explore/picks?tab=owner&draft=2025', '/explore/picks', <ToDraftHistory part="trail" embed="trail" />, '/draft')).toBe('/draft?trail-tab=owner&draft=2025&tab=history&part=trail');
    expect(land('/explore/board?draft=2025&tab=manager&season=2025', '/explore/board', <ToDraftHistory part="board" embed="board" prefix />, '/draft'))
      .toBe('/draft?board-draft=2025&board-tab=manager&season=2025&tab=history&part=board');
  });
  it('reads the second round’s ?tab= as the part, and opens History alone without one', () => {
    expect(land('/explore/drafts?tab=trail&trail-tab=owner', '/explore/drafts', <ToDraftHistory />, '/draft')).toBe('/draft?trail-tab=owner&tab=history&part=trail');
    expect(land('/explore/drafts?season=2025', '/explore/drafts', <ToDraftHistory />, '/draft')).toBe('/draft?season=2025&tab=history');
  });
});

describe('the old Votes address opens the Annual meeting page', () => {
  it('at the votes, or at proposals for the old #proposals link', () => {
    expect(land('/vote', '/vote', <ToVotes />, '/meeting')).toBe('/meeting?tab=votes');
    expect(land('/vote#proposals', '/vote', <ToVotes />, '/meeting')).toBe('/meeting?tab=proposals');
  });
});

describe('a section’s parts keep their old links', () => {
  it('a part that moved inside another section has no card, and its old ?tab= still scrolls to it', async () => {
    render(<MemoryRouter initialEntries={['/team/2026/1?tab=future']}><Routes><Route path="/team/:s/:r" element={<>
      <JumpCards items={[{ id: 'outlook', title: 'Dynasty outlook' }, { id: 'future', at: 'outlook', title: 'Future', hidden: true }]} />
      <JSection id="outlook" title="Dynasty outlook"><p>trade outlook</p><div id="sec-future">future</div></JSection>
    </>} /></Routes></MemoryRouter>);
    expect(screen.getByRole('navigation', { name: 'Jump to' }).querySelectorAll('a')).toHaveLength(1);
    await waitFor(() => expect(Element.prototype.scrollIntoView).toHaveBeenCalled());
    const scrolled = (Element.prototype.scrollIntoView as unknown as { mock: { contexts: Element[] } }).mock.contexts.map((e) => e.id);
    expect(scrolled).toContain('sec-future');
  });
  it('an old link naming the first part’s own tab moves it to the part’s key', async () => {
    render(<MemoryRouter initialEntries={['/free-agents?tab=watch']}><Routes><Route path="/free-agents" element={<>
      <CombinedParts label="Parts" parts={[{ id: 'wire', title: 'Free agents', sub: '', embed: 'fa', node: <p>wire</p>, oldTabs: ['fits', 'all', 'watch'] }, { id: 'returns', title: 'Waiver returns', sub: '', embed: 'wr', node: <p>returns</p> }]} />
      <Where /></>} /></Routes></MemoryRouter>);
    await waitFor(() => expect(screen.getByText(/^at /).textContent).toBe('at /free-agents?tab=wire&fa-tab=watch'));
  });
  it('a page’s tab can hold tabs of its own under another address key', async () => {
    render(<MemoryRouter initialEntries={['/draft?tab=history&part=trail']}><Routes><Route path="/draft" element={
      <CombinedParts label="Parts of draft history" param="part" parts={[{ id: 'firsts', title: 'First rounds', sub: '', embed: 'f', node: <p>firsts</p> }, { id: 'trail', title: 'Pick trail', sub: '', embed: 't', node: <p>trail</p> }]} />
    } /></Routes></MemoryRouter>);
    expect(await screen.findByText('trail')).toBeTruthy(); expect(screen.queryByText('firsts')).toBeNull();
    // 4.5: the tabs inside a tab are a drop-down
    expect((screen.getByRole('combobox', { name: 'Parts of draft history' }) as HTMLSelectElement).value).toBe('trail');
    expect(screen.queryByRole('tab', { name: 'Pick trail' })).toBeNull();
  });
});

describe('the menus follow the combined pages', () => {
  it('old addresses light the tab of the page that holds them', () => {
    expect(hubFor('/explore/h2h/all')?.active.label).toBe('Rivalry center');
    expect(hubFor('/trivia')?.active.label).toBe('Picks & trivia');
    expect(hubFor('/vote')?.active.label).toBe('Annual meeting');
    expect(hubFor('/explore/moves')?.active.label).toBe('Trades & moves');
    expect(hubFor('/explore/dynasty')?.active.label).toBe('Teams');
    expect(tabFor('/explore/origins')).toBe('league'); // 4.0: roster building's league tables sit under League
    expect(tabFor('/news')).toBe('players');
  });
  it('no tab or view is an old address, and every row stays short', () => {
    for (const h of HUBS) {
      expect(h.tabs.length, h.title).toBeLessThanOrEqual(8);
      for (const t of h.tabs) { expect(t.to in MERGED, t.to).toBe(false); for (const [to] of t.views ?? []) expect(to in MERGED, to).toBe(false); }
    }
  });
  it('knows every new home', () => {
    expect(pagePath('/rosters?tab=ir')).toBe('/teams');
    expect(pagePath('/explore/butterfly?e=1')).toBe('/explore/trades');
    expect(pagePath('/explore/nemeses')).toBe('/explore/heartbreak');
    expect(pagePath('/proposals')).toBe('/meeting');
    expect(pagePath('/explore/picks')).toBe('/draft');
  });
});
