// @vitest-environment jsdom
// Dec 2026 combines: one League office page (with the display settings), the Expendables on the Trade block page,
// and one Home bulletin row for announcements, the next date, weekly picks and trivia.
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { FIXTURES } from '../lib/fixtures';
import { buildTeams, type SeasonData } from '../lib/model';
import type { SLeague, SUser, SRoster } from '../lib/sleeper';

const L = '1316434193596567552';
const league = FIXTURES[`/league/${L}`] as SLeague;
const users = FIXTURES[`/league/${L}/users`] as SUser[], rosters = FIXTURES[`/league/${L}/rosters`] as SRoster[];
const season: SeasonData = { leagueId: L, season: '2026', league, users, rosters, teams: buildTeams(league, users, rosters), fetchedAt: 0, stale: false };
const ok = <T,>(data: T) => ({ data, loading: false, refresh: () => {}, updatedAt: Date.now() });
const who: { official: boolean; member: boolean } = { official: false, member: false };

vi.mock('../lib/fixtures', async () => ({ ...(await vi.importActual<typeof import('../lib/fixtures')>('../lib/fixtures')), isFixtureMode: () => false }));
vi.mock('../lib/context', () => ({ useLeague: () => ({ current: ok(season), games: ok({ games: [], raw: {}, regularWeeks: 14 }), nfl: ok({ week: 16, season: '2026', season_type: 'regular' }), phase: 'playoffs', week: 16 }) }));
vi.mock('../lib/auth', () => ({ useAuth: () => ({ ready: true, official: who.official, memberReady: true, provisional: false, session: null,
  member: who.member ? { id: 'm1', user_id: 'u1', email: 'k@example.com', person_id: 'kyle-gaunder', display_name: 'Kyle Gaunder', team_id: 'kyle-gaunder', official_rank: who.official ? 3 : null, active: true } : null, signOut: () => {}, reload: () => {} }) }));
vi.mock('../lib/backend', async () => {
  const actual = await vi.importActual<typeof import('../lib/backend')>('../lib/backend');
  return { ...actual, backendReady: true, api: { announcements: async () => [{ id: 'a1', body: 'Draft lottery is February 14.', publish_at: '2026-12-01T00:00:00Z', expires_at: null }, { id: 'a2', body: 'Not yet.', publish_at: '2099-01-01T00:00:00Z', expires_at: null }] } };
});

import SectionHub from '../pages/SectionHub';
import More from '../pages/More';
import { HomeBulletin } from '../pages/HomeTiles';
import { HomeDates } from '../pages/HomeHQ';

afterEach(() => { cleanup(); who.official = false; who.member = false; });
function Where() { const l = useLocation(); return <p>at {l.pathname}{l.search}{l.hash}</p>; }

describe('one League office page', () => {
  it('has the old office page’s links and the display settings, and the old address lands on it', () => {
    render(<MemoryRouter initialEntries={['/more']}><Routes><Route path="/more" element={<More />} /><Route path="/s/:key" element={<><SectionHub /><Where /></>} /></Routes></MemoryRouter>);
    expect(screen.getByText('at /s/office')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Commissioner’s Office' })).toBeTruthy(); // renamed in 4.0
    expect(screen.getByRole('link', { name: /Connection check/ })).toBeTruthy();
    expect(screen.getByRole('link', { name: /Manager sign-in/ })).toBeTruthy(); // not signed in
    expect(screen.queryByRole('link', { name: /Official panel/ })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Display' })).toBeTruthy();
    expect(screen.getByRole('radiogroup', { name: 'Text size' })).toBeTruthy();
    expect(screen.getByRole('radiogroup', { name: 'Numbers' })).toBeTruthy();
    // the Calendar card shows the next date; the calendar itself is a section of this page now (fourth round)
    expect(screen.getAllByRole('link', { name: /Calendar/ }).find((l) => l.classList.contains('home-tile'))!.textContent).toMatch(/next: .+ (today|tomorrow|in \d+ days)$/);
    expect(screen.getByRole('heading', { name: 'Calendar' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Every page' })).toBeTruthy();
  });

  it('shows officials their panel and hides sign-in from members', () => {
    who.official = true; who.member = true;
    render(<MemoryRouter initialEntries={['/s/office']}><Routes><Route path="/s/:key" element={<SectionHub />} /></Routes></MemoryRouter>);
    expect(screen.getByRole('link', { name: /Official panel/ })).toBeTruthy();
    expect(screen.queryByRole('link', { name: /Sign in or join/ })).toBeNull();
  });
});

describe('one Home bulletin row', () => {
  it('puts the officials’ note, this week’s picks and trivia in one box, and the next dates in their own', async () => {
    const next = { id: 'lottery-2027', title: 'Draft lottery and exit notices', whenLabel: 'Sun, Feb 14, 2027 · 5 PM ET', at: new Date(Date.now() + 5 * 86400e3), exact: true, certainty: 'confirmed', focus: 'lottery' } as never;
    render(<MemoryRouter><HomeBulletin inSeason week={16} /><HomeDates events={[next]} /></MemoryRouter>);
    expect(await screen.findByText('Draft lottery is February 14.')).toBeTruthy();
    expect(screen.queryByText('Not yet.')).toBeNull();
    const box = screen.getByRole('region', { name: 'League bulletin' });
    expect(box.querySelectorAll('.bl-tile')).toHaveLength(2);
    expect(screen.getByRole('link', { name: /Weekly picks/ }).textContent).toContain('Week 16');
    expect(screen.getByRole('link', { name: /GLDL trivia/ })).toBeTruthy();
    const date = screen.getByRole('link', { name: /Draft lottery and exit notices/ }); expect(date.getAttribute('href')).toBe('/s/office?event=lottery-2027'); expect(date.textContent).toContain('in 5 days');
  });

  it('drops the picks tile outside the season', async () => {
    render(<MemoryRouter><HomeBulletin inSeason={false} week={99} /></MemoryRouter>);
    expect(await screen.findByText('Draft lottery is February 14.')).toBeTruthy();
    expect(screen.queryByRole('link', { name: /Weekly picks/ })).toBeNull();
    expect(screen.getByRole('link', { name: /GLDL trivia/ })).toBeTruthy();
  });
});
