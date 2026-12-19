// ISOLATED TEST FIXTURES. Loaded only with ?fixture=1 (and in tests). Never mixed with live data.
// Contents are a snapshot of real Sleeper responses read on 2026-12-19 (Week 15 in progress).
// Weeks 1–14 team scores (no player detail) were captured too and reconcile exactly with the
// rosters' season W-L, PF and PA. Player-level points, transactions and drafts were not captured.
import WEEKS from '../data/snapshot/weeks2026.json';

export const isSnapshotBuild = import.meta.env.VITE_SNAPSHOT === '1';
export const isFixtureMode = () => {
  if (isSnapshotBuild) return true;
  try { return new URLSearchParams(location.search).get('fixture') === '1'; } catch { return false; }
};

const L26 = '1316434193596567552', L25 = '1221856925944123392', L24 = '1048258932143177728', L23 = '918228449897078784';
const settings26 = { playoff_week_start: 15, playoff_teams: 6, divisions: 2, num_teams: 10, playoff_round_type: 0 };
const settingsOld = { playoff_week_start: 14, playoff_teams: 4, num_teams: 8, playoff_round_type: 2 };
const u = (user_id: string, display_name: string, team_name: string) => ({ user_id, display_name, metadata: { team_name } });
const r = (roster_id: number, owner_id: string, division: number, wins: number, losses: number, fpts: number, fd: number, fa: number, fad: number, co: string[] | null = null) =>
  ({ roster_id, owner_id, co_owners: co, players: [], settings: { division, wins, losses, ties: 0, fpts, fpts_decimal: fd, fpts_against: fa, fpts_against_decimal: fad } });
const m = (roster_id: number, matchup_id: number | null, points: number) => ({ roster_id, matchup_id, points, custom_points: null });

export const FIXTURES: Record<string, unknown> = {
  '/state/nfl': { week: 15, season: '2026', season_type: 'regular', previous_season: '2025', season_start_date: '2026-09-09' },
  [`/league/${L26}`]: { league_id: L26, name: 'Great Lakes Dynasty League ', season: '2026', status: 'post_season', season_type: 'regular', total_rosters: 10, previous_league_id: L25, draft_id: '1316434193609134080', settings: settings26, roster_positions: ['QB', 'RB', 'WR', 'TE', 'FLEX', 'FLEX', 'FLEX', 'FLEX', 'SUPER_FLEX', 'K', 'DEF'] },
  [`/league/${L25}`]: { league_id: L25, name: 'Legendary Dynasty 1', season: '2025', status: 'complete', total_rosters: 8, previous_league_id: L24, settings: settingsOld, roster_positions: [] },
  [`/league/${L24}`]: { league_id: L24, name: 'Legendary Dynasty 1', season: '2024', status: 'complete', total_rosters: 8, previous_league_id: L23, settings: settingsOld, roster_positions: [] },
  [`/league/${L23}`]: { league_id: L23, name: 'Legendary Dynasty 1', season: '2023', status: 'complete', total_rosters: 8, previous_league_id: null, settings: settingsOld, roster_positions: [] },
  [`/league/${L26}/users`]: [
    u('849704983745138688', 'AlexWarman', 'Aaron Hernadez (Mr. IR)'), u('850148804517789696', 'rgaunder09', 'MCDC’s Kneecaps'),
    u('850179636926185472', 'Krager5', 'Sherlock Mahomes'), u('850180961692913664', 'lucasmeyer22', 'Curt Top Iron Bottom'),
    u('850195419215552512', 'spectsg25', '- Revenge of the Smith'), u('999456095183687680', 'brushy33', 'Brushy Busch'),
    u('1012509387992178688', 'Leezo9', 'Motor City Madman'), u('1126898119972691968', 'JakeTaylor24', 'Egbuka Bazooka'),
    u('1258089113249140736', 'jbaird33', 'Suka My Bazooka'), u('1330405580711411712', 'curtiebounce', 'The Foreigns'), u('1330579980115021824', 'josigo1717', 'The Foreigns'),
  ],
  [`/league/${L26}/rosters`]: [
    r(1, '849704983745138688', 1, 6, 8, 2182, 2, 2146, 84), r(2, '850148804517789696', 2, 9, 5, 2403, 97, 2325, 29),
    r(3, '1258089113249140736', 1, 3, 11, 1795, 29, 2326, 69), r(4, '850179636926185472', 2, 8, 6, 2267, 74, 2144, 60),
    r(5, '999456095183687680', 1, 6, 8, 1998, 18, 2076, 9), r(6, '1126898119972691968', 2, 3, 11, 1806, 93, 2157, 2),
    r(7, '850195419215552512', 1, 11, 3, 2669, 13, 1989, 1), r(8, '850180961692913664', 1, 8, 6, 1897, 92, 1963, 95),
    r(9, '1330405580711411712', 2, 5, 9, 1753, 68, 1960, 18, ['1330579980115021824']), r(10, '1012509387992178688', 2, 11, 3, 2189, 71, 1874, 90),
  ],
  ...Object.fromEntries(Object.entries(WEEKS as Record<string, unknown>).map(([w, v]) => [`/league/${L26}/matchups/${w}`, v])),
  [`/league/${L26}/matchups/15`]: [m(1, 1, 20.85), m(2, 2, 0), m(3, 4, 43.18), m(4, 2, 47.0), m(5, 4, 0), m(6, 5, 3.3), m(7, null, 0), m(8, 1, 0), m(9, 5, 0), m(10, null, 0)],
  [`/league/${L25}/users`]: [
    u('849704983745138688', 'AlexWarman', 'Aaron Hernadez'), u('850148804517789696', 'rgaunder09', "MCDC's Kneecaps"), u('850179636926185472', 'Krager5', 'Sherlock Mahomes'),
    u('850180961692913664', 'lucasmeyer22', 'How Do You Redo'), u('850195419215552512', 'spectsg25', 'To Infinity and Bijan'), u('850207055510896640', 'JBush96', '2 Girls 1 Kupp'),
    u('1126898119972691968', 'TheAbusmentPark22', 'Egbuka Bazooka'), u('1258089113249140736', 'jbaird33', 'Bark Knight Rises'),
  ],
};
