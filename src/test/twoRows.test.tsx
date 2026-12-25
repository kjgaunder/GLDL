// @vitest-environment jsdom
// 4.5, the two-rows rule: a page shows its section buttons and one row of tabs; every deeper level is a drop-down,
// and all of a page's drop-downs sit on one line.
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { CombinedParts } from '../pages/Combined';
import { usePageTab } from '../components/nav';
import { HUBS, repeatsMenu } from '../components/hubs';
import { QUIET_FOR } from '../components/ui';

const Where = () => { const l = useLocation(); return <p>at {l.pathname}{l.search}</p>; };
function Inner() { const [tab, bar] = usePageTab([{ key: 'a', label: 'First' }, { key: 'b', label: 'Second' }]); return <div>{bar}<p>inner {tab}</p></div>; }
const parts = [{ id: 'one', title: 'One', sub: '', embed: 'in', page: Inner }, { id: 'two', title: 'Two', sub: '', embed: 'in2', node: <p>second part</p> }];
const at = (path: string, route: string) => render(<MemoryRouter initialEntries={[path]}><Routes><Route path={route} element={<><CombinedParts label="Parts" parts={parts} /><Where /></>} /></Routes></MemoryRouter>);

afterEach(cleanup);

describe('one row of tabs per page', () => {
  it('a page with no row above it shows its parts as tabs and the tabs inside them as a drop-down', async () => {
    at('/draft', '/draft');
    expect(screen.getAllByRole('tablist')).toHaveLength(1);
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['One', 'Two']);
    const pick = await screen.findByRole('combobox') as HTMLSelectElement;
    expect([...pick.options].map((o) => o.text)).toEqual(['First', 'Second']);
    fireEvent.change(pick, { target: { value: 'b' } });
    expect(screen.getByText('inner b')).toBeTruthy();
    expect(screen.getByText(/^at /).textContent).toBe('at /draft?in-tab=b');
  });
  it('under a section that shows a row of views, the page has no row of its own: both levels are drop-downs on one line', async () => {
    at('/players/stats', '/players/stats');
    await screen.findByText('inner a');
    expect(screen.queryByRole('tablist')).toBeNull();
    const picks = screen.getAllByRole('combobox') as HTMLSelectElement[];
    expect(picks.map((p) => [...p.options].map((o) => o.text))).toEqual([['One', 'Two'], ['First', 'Second']]);
    expect(new Set(picks.map((p) => p.closest('.navpicks'))).size).toBe(1);
    expect(picks[0].closest('.navpicks')).not.toBeNull();
    fireEvent.change(picks[0], { target: { value: 'two' } });
    expect(screen.getByText(/^at /).textContent).toBe('at /players/stats?tab=two');
  });
});

describe('the menu', () => {
  it('History has four buttons, with Managers inside the Hall of Fame', () => {
    const h = HUBS.find((x) => x.key === 'history')!;
    expect(h.tabs.map((t) => t.label)).toEqual(['Hall of Fame', 'Records', 'Rivalry center', 'What If']);
    for (const p of ['/explore/managers', '/explore/alltime', '/explore/manager/kyle-gaunder']) expect(h.tabs[0].match!(p), p).toBe(true);
  });
  it('League has five buttons, with the league tables as views of Teams, and a team page keeps its own tabs', () => {
    const l = HUBS.find((x) => x.key === 'league')!, teams = l.tabs[1];
    expect(l.tabs.map((t) => t.label)).toEqual(['Standings & playoffs', 'Teams', 'Draft Central', 'Trades & moves', 'Rules']);
    expect(teams.views!.map((v) => v[1])).toEqual(['All teams', 'Team analytics', 'Roster building', 'The Perfect GM']);
    const view = (p: string) => teams.views![teams.subOf!.findIndex((f) => f(p))]?.[1];
    expect([view('/teams'), view('/explore/power'), view('/explore/carry'), view('/explore/origins'), view('/explore/report')]).toEqual(['All teams', 'All teams', 'Team analytics', 'Roster building', 'The Perfect GM']);
    for (const p of ['/teams', '/explore/carry', '/explore/report', '/team/2026/1']) expect(teams.match!(p), p).toBe(true);
    expect(teams.subFor!('/teams')).toBe(true); expect(teams.subFor!('/explore/bonus')).toBe(true);
    expect(teams.subFor!('/team/2026/1')).toBe(false);
  });
  it('knows a title that only repeats the menu', () => {
    expect(repeatsMenu('Teams', ['Teams'])).toBe(true);
    expect(repeatsMenu('Player values', ['Player tables', 'Values'])).toBe(true);
    expect(repeatsMenu('Start or Sit', ['Start or sit'])).toBe(true);
    expect(repeatsMenu('Close games & nemeses', ['Rivalry center'])).toBe(false);
    expect(repeatsMenu('2027 Draft', ['Draft Central'])).toBe(false);
    expect(repeatsMenu('', ['Teams'])).toBe(false);
  });
  it('keeps the status line quiet only for fresh data', () => { expect(QUIET_FOR).toBe(600000); });
});

describe('Teams has five tabs', () => {
  it('an old link to one of the four merged tabs opens its new tab on that part', async () => {
    const { TeamsPage } = await import('../pages/Combined');
    const src = (await import('node:fs')).readFileSync('src/pages/Combined.tsx', 'utf8');
    const block = src.slice(src.indexOf('export function TeamsPage'), src.indexOf('/** League · Scores'));
    expect([...block.matchAll(/^    \{ id: '(\w+)'/gm)].map((m) => m[1])).toEqual(['teams', 'outlook', 'luck', 'injuries', 'depth']);
    expect([...block.matchAll(/^      \{ id: '(\w+)'/gm)].map((m) => m[1])).toEqual(['power', 'odds', 'rosters', 'usage']);
    expect(src).toContain("const TEAMS_MOVED: Record<string, string> = { power: 'outlook', odds: 'outlook', rosters: 'depth', usage: 'depth' };");
    expect(typeof TeamsPage).toBe('function');
  });
});
