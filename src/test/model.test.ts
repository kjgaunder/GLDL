import { describe, it, expect } from 'vitest';
import { buildTeams, standings, pairWeek, type SeasonData } from '../lib/model';
import { FIXTURES } from '../lib/fixtures';
import { allTime, headToHead, seasonRows } from '../lib/history';
import { HISTORY } from '../data/history';
import type { SLeague, SUser, SRoster, SMatchup } from '../lib/sleeper';

const L = '1316434193596567552';
const league = FIXTURES[`/league/${L}`] as SLeague;
const users = FIXTURES[`/league/${L}/users`] as SUser[];
const rosters = FIXTURES[`/league/${L}/rosters`] as SRoster[];
const teams = buildTeams(league, users, rosters);
const season: SeasonData = { leagueId: L, season: '2026', league, users, rosters, teams, fetchedAt: 0, stale: false };

describe('identities and season model', () => {
  it('keeps IDs as strings and maps every 2026 owner', () => {
    expect(typeof league.league_id).toBe('string');
    expect(teams.flatMap((t) => t.unmapped)).toEqual([]);
  });
  it('gives Curtis and Josiah individual identities on one joint team', () => {
    const f = teams.find((t) => t.teamName === 'The Foreigns')!;
    expect(f.people).toEqual(['curtis-elliot', 'josiah-goff']);
    expect(f.joint).toBe(true);
    expect(f.usernames).toEqual(['curtiebounce', 'josigo1717']);
  });
  it('reproduces the PDF 2026 division seeds (2026–27 F7 tiebreakers)', () => {
    const st = standings(teams, []);
    const names = st.divs.map((d) => d.map((r) => r.team.people[0]));
    expect(names[0]).toEqual(['kyle-gaunder', 'lucas-meyer', 'alex-warman', 'colin-brushwyler', 'john-baird']);
    expect(names[1]).toEqual(['creighton-lee', 'ryan-gaunder', 'kyle-krager', 'curtis-elliot', 'jake-taylor']);
  });
  it('pairs Week 15 matchups and leaves bye teams out', () => {
    const pairs = pairWeek(season, 15, FIXTURES[`/league/${L}/matchups/15`] as SMatchup[]);
    expect(pairs).toHaveLength(4);
    expect(pairs.find((p) => p.matchupId === 1)?.a.people).toEqual(['alex-warman']);
  });
});

describe('history', () => {
  const rows = seasonRows();
  const lines = allTime(rows, []);
  const get = (p: string) => lines.find((l) => l.person === p)!;
  it('preserves both 2022 champions', () => {
    expect(get('ryan-gaunder').titles).toContain('2022');
    expect(get('kyle-krager').titles).toContain('2022');
  });
  it('does not invent 2021 records', () => {
    const r = HISTORY.find((h) => h.season === '2021')!;
    expect(r.standings.filter((x) => x.rank === null)).toHaveLength(4);
    expect(get('josh-bushu').titles).toEqual(['2023', '2021']);
    expect(get('ryan-gaunder').seasons).toContain('2021');
  });
  it('keeps look-alike names separate and never moves wins with a roster slot', () => {
    expect(get('jake-taylor').wins).toBe(8 + 4 + 3); // 2024, 2025, 2026
    expect(get('jake-bushu').wins).toBe(3 + 4); // 2022 (Sleeper's 3–10; the PDF's 4–9 was a typo) and 2023
    expect(get('john-baird').seasons).toEqual(['2026', '2025']);
    expect(get('jacob-gaunder').seasons).toEqual(['2024', '2023', '2022', '2021']);
  });
  it('credits a joint team to each co-manager but counts the game once', () => {
    const g = { id: 'x', season: '2026', weeks: [3], type: 'regular' as const, final: true, winner: 'a' as const,
      a: { rosterId: 9, key: '2026:9', people: ['curtis-elliot', 'josiah-goff'], teamName: 'The Foreigns', points: 120 },
      b: { rosterId: 6, key: '2026:6', people: ['jake-taylor'], teamName: 'Egbuka Bazooka', points: 100 } };
    expect(headToHead('curtis-elliot', 'jake-taylor', [g]).reg).toEqual([1, 0, 0]);
    expect(headToHead('josiah-goff', 'jake-taylor', [g]).reg).toEqual([1, 0, 0]);
    expect(headToHead('jake-taylor', 'curtis-elliot', [g]).games).toHaveLength(1);
  });
});

describe('Jacob fallback for a vanished account', () => {
  const l23 = { ...league, season: '2023', league_id: 'x' } as SLeague;
  const us = users.filter((u) => u.user_id !== '1330579980115021824');
  const r8 = rosters.slice(0, 8).map((r, i) => ({ ...r, co_owners: null, owner_id: i === 7 ? null : r.owner_id }));
  it('credits the single unidentified team to Jacob in a season he played', () => {
    const t = buildTeams(l23, us, r8);
    const j = t.find((x) => x.people.includes('jacob-gaunder'))!;
    expect(j.assumedOwner).toBe(true);
    expect(j.rosterId).toBe(8);
  });
  it('does nothing when two teams are unidentified, or in a season without Jacob', () => {
    const two = r8.map((r, i) => ({ ...r, owner_id: i >= 6 ? null : r.owner_id }));
    expect(buildTeams(l23, us, two).some((x) => x.people.includes('jacob-gaunder'))).toBe(false);
    expect(buildTeams({ ...l23, season: '2025' }, us, r8).some((x) => x.people.includes('jacob-gaunder'))).toBe(false);
  });
});
