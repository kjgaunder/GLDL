// The NFL side of a player's page (4.3): a full week-by-week log with snap share and his weekly rank at his position,
// his NFL seasons with where he finished, and his NFL team's depth chart and offensive ranks. Everything is counted
// from Sleeper's stat lines and scored with GLDL rules, so a rank here is his rank in this league's scoring.
import type { SPlayer, SStatLine } from './sleeper';
import { fantasyPoints } from './scoring';

type Stats = Record<string, number>;
/** Share of his team's offensive snaps he played, 0 to 100. Null when Sleeper has no snap counts for the game. */
export const snapPct = (s: Stats | undefined): number | null => (s && s.tm_off_snp ? Math.round((100 * (s.off_snp ?? 0)) / s.tm_off_snp) : null);

/** His rank that week among players at his position, by GLDL points. Only players who scored are ranked; null if he didn't. */
export function weekRank(week: Map<string, Stats> | undefined, pid: string, posOf: (pid: string) => string | undefined, sc: Record<string, number>): number | null {
  const pos = posOf(pid), mine = week?.get(pid); if (!week || !pos || !mine) return null;
  const me = fantasyPoints(mine, sc); if (!(me > 0)) return null;
  let above = 0; for (const [id, st] of week) if (id !== pid && posOf(id) === pos && fantasyPoints(st, sc) > me) above++;
  return above + 1;
}
/** Why a week has no stat line: his NFL team didn't play (a bye) or it played without him. Null when the schedule can't say. */
export function gapNote(week: number, team: string | undefined, games: { week: number; home: string; away: string; status?: string }[] | undefined): 'bye' | 'out' | null {
  if (!team || !games?.length) return null; const g = games.find((x) => x.week === week && (x.home === team || x.away === team));
  return !g ? 'bye' : g.status === 'complete' ? 'out' : null;
}
/** Green, yellow or red for a share of snaps. */
export const snapTone = (pct: number | null): 'good' | 'mid' | 'bad' | '' => (pct == null ? '' : pct >= 70 ? 'good' : pct >= 40 ? 'mid' : 'bad');
/** Green, yellow or red for a rank at a position: a starter in a ten-team league, a fringe starter, or neither. */
export const rankTone = (rank: number | null, pos: string): 'good' | 'mid' | 'bad' | '' => { if (rank == null) return ''; const top = pos === 'QB' || pos === 'TE' || pos === 'K' || pos === 'DEF' ? 10 : 24; return rank <= top ? 'good' : rank <= top * 2 ? 'mid' : 'bad'; };

export interface NflSeason { season: string; team: string | null; games: number; pts: number; rank: number | null; of: number }
/** One NFL season for him from that season's stat lines for everyone: games, GLDL points and his finish at his position. */
export function nflSeason(season: string, lines: SStatLine[] | undefined, pid: string, posOf: (pid: string) => string | undefined, sc: Record<string, number>): NflSeason | null {
  const pos = posOf(pid), mine = lines?.find((l) => l.player_id === pid); if (!lines || !mine || !pos) return null;
  const games = mine.stats?.gp ?? mine.stats?.gms_active ?? 0; if (!games) return null;
  const all = lines.filter((l) => l.player_id && posOf(l.player_id) === pos).map((l) => fantasyPoints(l.stats, sc)).filter((p) => p > 0), pts = fantasyPoints(mine.stats, sc);
  return { season, team: mine.team ?? null, games, pts, rank: pts > 0 ? all.filter((p) => p > pts).length + 1 : null, of: all.length };
}

export interface DepthRow { spot: string; players: { pid: string; name: string; age: number | null; status: string | null }[] }
const WR_KEYS = ['LWR', 'RWR', 'SWR', 'WR'];
/** An NFL team's offensive depth chart as Sleeper lists it: starter first, then the players behind him. Sleeper files
 *  receivers under left, right and slot; they are shown as WR1 to WR3 in the order of their starters, as Sleeper's app does. */
export function depthChart(players: Record<string, SPlayer> | undefined, team: string): DepthRow[] {
  const on = Object.values(players ?? {}).filter((p) => p.team === team && p.depth_chart_position && p.depth_chart_order != null && p.active !== false);
  const row = (spot: string, keys: string[]): DepthRow & { first: number } => { const ps = on.filter((p) => keys.includes(p.depth_chart_position!)).sort((a, b) => a.depth_chart_order! - b.depth_chart_order!);
    return { spot, first: ps[0]?.depth_chart_order ?? 99, players: ps.slice(0, 3).map((p) => ({ pid: p.player_id, name: p.full_name ?? `${p.first_name ?? ''} ${p.last_name ?? ''}`.trim(), age: p.age ?? null, status: p.injury_status ?? null })) }; };
  const wr = WR_KEYS.map((k) => row(k, [k])).filter((r) => r.players.length).sort((a, b) => a.first - b.first).map((r, i) => ({ ...r, spot: `WR${i + 1}` }));
  return [row('QB', ['QB']), row('RB', ['RB']), ...wr, row('TE', ['TE']), row('K', ['K', 'PK'])].filter((r) => r.players.length).map(({ spot, players: ps }) => ({ spot, players: ps }));
}

export interface TeamRank { key: string; label: string; value: number; rank: number; of: number }
/** Where an NFL offense ranks, counted from its players' season stat lines. A player traded mid-season counts for the team on his line. */
export function teamRanks(lines: SStatLine[] | undefined, team: string): TeamRank[] {
  if (!lines) return [];
  const sum = new Map<string, Stats>();
  for (const l of lines) { if (!l.team || !l.stats || /^[A-Z]{2,3}$/.test(l.player_id)) continue; const t = sum.get(l.team) ?? {}; for (const k of ['pass_yd', 'rush_yd', 'pass_att', 'pass_td', 'rush_td', 'rec_td', 'rush_rz_att', 'rec_rz_tgt']) t[k] = (t[k] ?? 0) + (l.stats[k] ?? 0); sum.set(l.team, t); }
  const defs: [string, string, (s: Stats) => number][] = [['off', 'Offense (yards)', (s) => s.pass_yd + s.rush_yd], ['pyd', 'Pass yards', (s) => s.pass_yd], ['patt', 'Pass attempts', (s) => s.pass_att], ['ptd', 'Pass TDs', (s) => s.pass_td], ['td', 'Touchdowns', (s) => s.rush_td + s.rec_td], ['rz', 'Red-zone chances', (s) => s.rush_rz_att + s.rec_rz_tgt]];
  const mine = sum.get(team); if (!mine) return [];
  return defs.map(([key, label, f]) => { const all = [...sum.values()].map(f), value = f(mine); return { key, label, value, rank: all.filter((x) => x > value).length + 1, of: all.length }; }).filter((r) => r.value > 0 || r.key !== 'rz');
}

// ---------- 4.4: colour for single-game stat lines ----------
export type Tone = 'great' | 'good' | '' | 'low' | 'bad';
type Cut = [bad: number, low: number, good: number, great: number];
/** More is better. At or under `bad` is red, at or under `low` pale red, from `good` green, from `great` deep green.
 *  Per game, by position; '*' is everyone else. A stat that isn't here gets no colour. */
const UP: Record<string, Record<string, Cut>> = {
  rec_tgt: { WR: [1, 3, 8, 11], TE: [1, 2, 6, 9], RB: [0, 1, 5, 7] },
  rec: { WR: [0, 2, 6, 9], TE: [0, 1, 5, 7], RB: [-1, 0, 4, 6] },
  rec_yd: { WR: [10, 30, 80, 120], TE: [5, 20, 60, 90], RB: [-1, 5, 40, 70] },
  rush_att: { RB: [5, 9, 16, 22], QB: [-1, 1, 6, 10] },
  rush_yd: { RB: [20, 40, 80, 120], QB: [-1, 5, 35, 60] },
  pass_yd: { QB: [150, 200, 275, 340] },
  pass_td: { QB: [-1, 0, 2, 3] },
  cmp_pct: { QB: [0.5, 0.58, 0.68, 0.75] },
  rec_td: { '*': [-1, -1, 1, 2] }, rush_td: { '*': [-1, -1, 1, 2] },
  tot_td: { QB: [-1, 0, 2, 4], '*': [-1, -1, 1, 2] },
  tot_yd: { QB: [160, 215, 300, 370], '*': [15, 35, 90, 130] },
  fg: { K: [-1, 0, 3, 4] }, fgm_50p: { K: [-1, -1, 1, 2] },
  sack: { DEF: [0, 1, 4, 6] }, int: { DEF: [-1, -1, 1, 2] }, takeaways: { DEF: [-1, 0, 2, 3] }, def_td: { DEF: [-1, -1, 1, 2] },
};
/** Fewer is better: at or under `great` deep green, at or under `good` green, from `low` pale red, from `bad` red. */
const DOWN: Record<string, Record<string, [great: number, good: number, low: number, bad: number]>> = {
  pass_int: { QB: [-1, 0, 2, 3] }, pass_sack: { QB: [-1, 0, 4, 6] }, fum_lost: { '*': [-1, -1, 1, 2] }, k_miss: { K: [-1, -1, 1, 2] },
  pts_allow: { DEF: [6, 16, 27, 34] }, yds_allow: { DEF: [250, 310, 400, 450] },
};
/** The colour for one stat in one game (or a per-game average). */
export function gameTone(key: string, v: number | null | undefined, pos: string): Tone {
  if (v == null || !Number.isFinite(v)) return '';
  const up = UP[key]?.[pos] ?? UP[key]?.['*'];
  if (up) return v <= up[0] ? 'bad' : v <= up[1] ? 'low' : v >= up[3] ? 'great' : v >= up[2] ? 'good' : '';
  const dn = DOWN[key]?.[pos] ?? DOWN[key]?.['*'];
  if (dn) return v <= dn[0] ? 'great' : v <= dn[1] ? 'good' : v >= dn[3] ? 'bad' : v >= dn[2] ? 'low' : '';
  return '';
}
/** GLDL points in one game: a starter's week, a fine one, a quiet one or a dud, by position. */
export function pointsTone(pts: number | null | undefined, pos: string): Tone {
  if (pts == null) return '';
  const c: Cut = pos === 'QB' ? [8, 14, 22, 30] : pos === 'K' ? [2, 5, 11, 15] : pos === 'DEF' ? [0, 4, 12, 18] : pos === 'TE' ? [2, 5, 13, 20] : [3, 7, 16, 25];
  return pts <= c[0] ? 'bad' : pts <= c[1] ? 'low' : pts >= c[3] ? 'great' : pts >= c[2] ? 'good' : '';
}
