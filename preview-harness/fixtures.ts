// LOCAL PREVIEW ONLY (never uploaded): adds made-up sample lineups to the Week 14 game between
// rosters 1 and 7 so the matchup tabs have player-level data to draw in the claude.ai preview.
import * as real from '../src/lib/fixtures';
export const isSnapshotBuild = real.isSnapshotBuild;
export const isFixtureMode = real.isFixtureMode;
const ROOT = 'https://api.sleeper.app';
const POS_Q = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'].map((p) => `&position[]=${p}`).join('');
const L26 = '1316434193596567552';
const SLOTS = ['QB', 'RB', 'WR', 'TE', 'FLEX', 'FLEX', 'FLEX', 'FLEX', 'SUPER_FLEX', 'K', 'DEF'];
const NFL = ['DET', 'CHI', 'GB', 'MIN', 'KC', 'BUF', 'PHI', 'DAL', 'SF', 'LAR', 'MIA', 'NYJ', 'BAL', 'CIN'];
const players: Record<string, unknown> = {};
const stats: unknown[] = [], projs: unknown[] = [];
type Spec = [string, number, number]; // position, actual, projected
function team(prefix: string, start: Spec[], bench: Spec[], target: number) {
  const scale = target / start.reduce((t, s) => t + s[1], 0);
  const mk = (s: Spec, i: number, b: boolean) => {
    const id = `${prefix}${b ? 'b' : 's'}${i}`; const pos = s[0];
    const pid = pos === 'DEF' ? NFL[(prefix.charCodeAt(1) + i) % NFL.length] : id;
    const nflTeam = pos === 'DEF' ? pid : NFL[(prefix.charCodeAt(1) * 3 + i * 5) % NFL.length];
    if (pos !== 'DEF') players[pid] = { player_id: pid, first_name: 'Sample', last_name: `${pos} ${prefix.toUpperCase()}${b ? 'B' : ''}${i + 1}`, full_name: `Sample ${pos} ${prefix.toUpperCase()}${b ? 'B' : ''}${i + 1}`, position: pos, fantasy_positions: [pos], team: nflTeam, number: 10 + i * 3, age: 23 + i % 6, years_exp: 1 + i % 5, gsis_id: i === 0 && !b ? '00-0039164' : null };
    const act = Math.round((b ? s[1] : s[1] * scale) * 100) / 100;
    stats.push({ player_id: pid, team: nflTeam, stats: { sample_pts: act } });
    projs.push({ player_id: pid, team: nflTeam, stats: { sample_pts: s[2] } });
    return [pid, act] as const;
  };
  const st = start.map((s, i) => mk(s, i, false)), bn = bench.map((s, i) => mk(s, i, true));
  const pp = Object.fromEntries([...st, ...bn]);
  const total = Math.round(st.reduce((t, x) => t + x[1], 0) * 100) / 100;
  return { starters: st.map((x) => x[0]), starters_points: st.map((x) => x[1]), players: [...st, ...bn].map((x) => x[0]), players_points: pp, points: total };
}
const A = team('ta', [['QB', 13.8, 19.5], ['RB', 21.2, 15.1], ['WR', 6.4, 14.8], ['TE', 12.5, 9.2], ['RB', 9.1, 12.0], ['WR', 24.8, 16.3], ['WR', 11.6, 12.9], ['RB', 8.4, 10.4], ['QB', 14.9, 18.2], ['K', 4.0, 8.1], ['DEF', 3.3, 6.5]],
  [['QB', 20.75, 17.0], ['WR', 20.1, 11.0], ['RB', 3.2, 6.0], ['TE', 1.4, 4.0]], 130.01);
const B = team('tb', [['QB', 28.4, 21.5], ['RB', 31.2, 17.4], ['WR', 22.0, 15.5], ['TE', 13.8, 9.9], ['RB', 18.5, 13.4], ['WR', 19.3, 13.1], ['WR', 15.7, 12.8], ['TE', 9.2, 8.1], ['QB', 24.6, 19.7], ['K', 9.0, 8.4], ['DEF', 12.1, 6.9]],
  [['WR', 16.95, 10.2], ['RB', 4.8, 7.5], ['K', 8.0, 7.9], ['QB', 2.1, 9.0]], 203.77);
// sample schedule: Thursday, Sunday and Monday games for Week 14
const days = ['2026-12-10', '2026-12-13', '2026-12-13', '2026-12-13', '2026-12-13', '2026-12-14', '2026-12-13'];
const sched = NFL.reduce<unknown[]>((acc, t, i) => (i % 2 ? acc : [...acc, { week: 14, date: days[(i / 2) % days.length], home: t, away: NFL[i + 1], status: 'complete', game_id: `g${i}` }]), []);
const base = real.FIXTURES as Record<string, unknown>;
const w14 = (base[`/league/${L26}/matchups/14`] as Record<string, unknown>[]).map((m) => (m.roster_id === 1 ? { ...m, ...A } : m.roster_id === 7 ? { ...m, ...B } : m));
const league = base[`/league/${L26}`] as Record<string, unknown>;
// sample weekly lines for one sample RB (tas1), 2025–2026, with a mid-2025 team change
const wk = (season: number, proj: boolean) => Object.fromEntries(Array.from({ length: season === 2026 ? 15 : 17 }, (_, i) => {
  const w = i + 1; if (w === 7) return [String(w), null];
  const r = Math.abs(Math.sin(w * 1.7 + season)); const team = season === 2025 && w < 9 ? 'CHI' : 'GB';
  const ra = Math.round(12 + r * 10), ry = Math.round(45 + r * 70), rc = Math.round(2 + r * 5), rcy = Math.round(15 + r * 45), td = r > 0.7 ? 2 : r > 0.35 ? 1 : 0;
  const st = proj ? { sample_pts: 16 + (w % 4), rush_att: 15, rush_yd: 70, rec: 3, rec_yd: 25 } : { sample_pts: Math.round((ry / 10 + rcy / 10 + rc + td * 6) * 100) / 100, rush_att: ra, rush_yd: ry, rush_td: td, rec: rc, rec_tgt: rc + 2, rec_yd: rcy, rec_td: 0 };
  return [String(w), { player_id: 'tas1', week: w, team, opponent: NFL[(w * 3) % NFL.length], stats: st }];
}));
const weekly: Record<string, unknown> = {};
for (const y of [2025, 2026]) { weekly[`${ROOT}/stats/nfl/player/tas1?season_type=regular&season=${y}&grouping=week`] = wk(y, false); weekly[`${ROOT}/projections/nfl/player/tas1?season_type=regular&season=${y}&grouping=week`] = wk(y, true); }
// sample free agents (preview only): weekly usage for weeks 12–14, season totals, Week 15 projections, a Week 15 schedule with byes
const FA: [string, string, string, number][] = [['faR1', 'RB', 'BUF', 9.4], ['faR2', 'RB', 'MIA', 8.7], ['faR3', 'RB', 'LAR', 7.8], ['faW1', 'WR', 'PHI', 10.1], ['faW2', 'WR', 'BAL', 6.2], ['faQ1', 'QB', 'SF', 14.3], ['faT1', 'TE', 'KC', 5.9]];
const faNames: Record<string, string> = { faR1: 'Sample Back One', faR2: 'Sample Back Two', faR3: 'Sample Back Three', faW1: 'Sample Wideout One', faW2: 'Sample Wideout Two', faQ1: 'Sample Passer', faT1: 'Sample Tight End' };
for (const [id, pos, team] of FA) players[id] = { player_id: id, first_name: faNames[id].split(' ')[0], last_name: faNames[id].split(' ').slice(1).join(' '), full_name: faNames[id], position: pos, fantasy_positions: [pos], team, age: 24, years_exp: 2, search_rank: 300 };
const faWeek = (w: number) => FA.map(([id, pos], i) => ({ player_id: id, stats: { gp: 1, sample_pts: Math.round((5 + ((w * 7 + i * 3) % 9)) * 10) / 10, rush_att: pos === 'RB' ? 6 + ((w + i) % 6) : pos === 'QB' ? 4 : 0, rec: pos === 'QB' ? 0 : 2 + ((w + i) % 4), rec_tgt: pos === 'QB' ? 0 : 4 + ((w + i) % 4), pass_att: pos === 'QB' ? 31 : 0, off_snp: 20 + ((w * 5 + i * 7) % 30), tm_off_snp: 64 } }));
const sched15 = NFL.slice(2).reduce<unknown[]>((acc, t, i) => (i % 2 ? acc : [...acc, { week: 15, date: '2026-12-20', home: t, away: NFL.slice(2)[i + 1], status: 'pre_game', game_id: `h${i}` }]), []);
export const FIXTURES: Record<string, unknown> = {
  ...weekly,
  ...base,
  [`/league/${L26}`]: { ...league, roster_positions: league.roster_positions ?? [...SLOTS, 'BN', 'BN', 'BN', 'BN'], scoring_settings: { sample_pts: 1 } },
  [`/league/${L26}/matchups/14`]: w14,
  '/players/nfl': players,
  [`${ROOT}/schedule/nfl/regular/2026`]: [...sched, ...sched15],
  [`${ROOT}/stats/nfl/2026/12?season_type=regular${POS_Q}`]: faWeek(12),
  [`${ROOT}/stats/nfl/2026/13?season_type=regular${POS_Q}`]: faWeek(13),
  [`${ROOT}/stats/nfl/2026?season_type=regular${POS_Q}`]: FA.map(([id], i) => ({ player_id: id, stats: { gp: 13, sample_pts: 80 + i * 9 } })),
  [`${ROOT}/projections/nfl/2026/15?season_type=regular${POS_Q}`]: FA.map(([id, , , pr]) => ({ player_id: id, stats: { sample_pts: pr } })),
  [`${ROOT}/stats/nfl/2026/14?season_type=regular${POS_Q}`]: [...(stats as unknown[]), ...faWeek(14)],
  [`${ROOT}/projections/nfl/2026/14?season_type=regular${POS_Q}`]: projs,
};
