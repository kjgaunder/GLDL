// Turns an NFL season's play-by-play (nflverse, CC BY 4.0) into fantasy scoring plays with this league's settings
// for that season: who scored, how many points, and the real time it happened.
import { readCsv } from './csv.ts';
import type { Ids } from './ids.ts';

type Sc = Record<string, number>;
const COLS = ['game_id', 'home_team', 'away_team', 'season_type', 'week', 'play_id', 'qtr', 'time', 'time_of_day', 'play_type', 'posteam', 'defteam', 'yards_gained', 'touchdown', 'td_team', 'td_player_id', 'passer_player_id', 'passing_yards', 'receiver_player_id', 'receiving_yards', 'rusher_player_id', 'rushing_yards', 'lateral_receiver_player_id', 'lateral_receiving_yards', 'lateral_rusher_player_id', 'lateral_rushing_yards', 'interception', 'sack', 'fumble_lost', 'fumbled_1_player_id', 'fumbled_1_team', 'fumbled_2_player_id', 'fumbled_2_team', 'fumble_recovery_1_team', 'fumble_recovery_1_player_id', 'fumble_recovery_2_team', 'two_point_attempt', 'two_point_conv_result', 'extra_point_result', 'field_goal_result', 'kick_distance', 'kicker_player_id', 'safety', 'punt_blocked', 'kickoff_returner_player_id', 'punt_returner_player_id', 'forced_fumble_player_1_player_id', 'forced_fumble_player_1_team', 'forced_fumble_player_2_team', 'total_home_score', 'total_away_score', 'home_score', 'away_score', 'start_time', 'game_date', 'defensive_two_point_conv', 'passer_player_name', 'receiver_player_name', 'rusher_player_name', 'kicker_player_name', 'interception_player_id', 'td_player_name', 'play_deleted', 'complete_pass', 'special_teams_play', 'aborted_play', 'desc'] as const;
type Row = Record<(typeof COLS)[number], string>;
export const FIX: Record<string, string> = { LA: 'LAR', WSH: 'WAS', JAC: 'JAX', OAK: 'LV', SD: 'LAC', STL: 'LAR' };
export const tm = (t: string) => FIX[t] ?? t;
const N = (x: string) => (x === '' || x === 'NA' ? 0 : Number(x));

/** One player's part in one play. `c`: r run, c catch, p pass, i interception thrown, f fumble lost, g field goal, G missed
 *  field goal, x extra point, X missed extra point, 2 two-point conversion, k return touchdown, q fumble recovery
 *  touchdown; for a team defense: s sack, n interception, m fumble recovery, o forced fumble, y safety, b blocked
 *  kick, d touchdown, u forced punt, a points or yards allowed. Capital R, C, P: a touchdown. z: final adjustment. */
export interface Part { pid: string; pts: number; c: string; yds: number }
export interface Play { id: string; week: number; game: string; ts: number; q: number; clk: string; parts: Part[]; td: boolean; passer?: string; actor?: string; how?: string }
export interface Game { id: string; week: number; home: string; away: string; kick: number; end: number; hs: number; as: number }

const PTS_ALLOW: [number, string][] = [[0, 'pts_allow_0'], [6, 'pts_allow_1_6'], [13, 'pts_allow_7_13'], [20, 'pts_allow_14_20'], [27, 'pts_allow_21_27'], [34, 'pts_allow_28_34'], [999, 'pts_allow_35p']];
const YDS_ALLOW: [number, string][] = [[99, 'yds_allow_0_100'], [199, 'yds_allow_100_199'], [299, 'yds_allow_200_299'], [349, 'yds_allow_300_349'], [399, 'yds_allow_350_399'], [449, 'yds_allow_400_449'], [499, 'yds_allow_450_499'], [549, 'yds_allow_500_549'], [9999, 'yds_allow_550p']];
const bracket = (t: [number, string][], v: number, sc: Sc) => sc[t.find(([m]) => v <= m)![1]] ?? 0;
const r2 = (x: number) => Math.round(x * 100) / 100;

export function scorePlays(csv: Buffer, sc: Sc, ids: Ids): { plays: Play[]; games: Game[] } {
  const rows = readCsv(csv, COLS).filter((r) => r.season_type === 'REG');
  const byGame = new Map<string, Row[]>();
  for (const r of rows) { const g = byGame.get(r.game_id); if (g) g.push(r); else byGame.set(r.game_id, [r]); }
  const plays: Play[] = [], games: Game[] = [];
  const id = (g: string) => (g && g !== 'NA' ? ids.gsis.get(g) : undefined);
  for (const [gid, rs] of byGame) {
    const f = rs[0], week = Number(f.week), home = tm(f.home_team), away = tm(f.away_team);
    const times = rs.map((r) => (r.time_of_day ? Date.parse(r.time_of_day) : NaN)).filter(Number.isFinite);
    const kick = times.length ? Math.min(...times) : Date.parse(`${f.game_date}T18:00:00Z`);
    // where each defense stands: points and yards allowed so far
    const def = new Map([[home, { pa: 0, ya: 0, now: 0 }], [away, { pa: 0, ya: 0, now: 0 }]]);
    for (const d of def.values()) d.now = bracket(PTS_ALLOW, 0, sc) + bracket(YDS_ALLOW, 0, sc);
    let last = kick;
    const startParts: Part[] = [home, away].map((t) => ({ pid: t, pts: r2(def.get(t)!.now), c: 'a', yds: 0 }));
    plays.push({ id: `${gid}|0`, week, game: gid, ts: kick, q: 1, clk: '15:00', parts: startParts, td: false });
    let prevH = 0, prevA = 0;
    for (const r of rs) {
      const ts = r.time_of_day ? Date.parse(r.time_of_day) : last; if (Number.isFinite(ts)) last = Math.max(last, ts);
      if (r.play_deleted === '1') continue;
      const parts: Part[] = [];
      const add = (pid: string | undefined, pts: number, c: string, yds = 0) => { if (!pid || !pts) return; const e = parts.find((p) => p.pid === pid); if (e) { e.pts = r2(e.pts + pts); if (/[A-Zikqd2]/.test(c)) { e.c = c; e.yds = yds || e.yds; } } else parts.push({ pid, pts: r2(pts), c, yds }); };
      const pos = tm(r.posteam), dt = tm(r.defteam), tdT = tm(r.td_team);
      const two = r.two_point_attempt === '1';
      const offTd = r.touchdown === '1' && tdT === pos && !!pos;
      const kickoff = r.play_type === 'kickoff', punt = r.play_type === 'punt', fg = r.play_type === 'field_goal', xp = r.play_type === 'extra_point';
      let td = false;
      if (two) {
        if (r.two_point_conv_result === 'success') { add(id(r.passer_player_id), sc.pass_2pt ?? 0, '2'); add(id(r.receiver_player_id), sc.rec_2pt ?? 0, '2'); if (!r.passer_player_id) add(id(r.rusher_player_id), sc.rush_2pt ?? 0, '2'); }
        if (r.defensive_two_point_conv === '1') add(dt, sc.def_2pt ?? 0, 'd');
      } else {
        // passing and receiving
        const caught = r.passing_yards !== '';
        const tdP = r.td_player_id;
        if (r.passer_player_id && (caught || r.interception === '1')) {
          const y = N(r.passing_yards), passTd = offTd && caught && (tdP === r.receiver_player_id || (!!r.lateral_receiver_player_id && tdP === r.lateral_receiver_player_id));
          let p = y * (sc.pass_yd ?? 0); if (passTd) { p += sc.pass_td ?? 0; if (y >= 50) p += sc.pass_td_50p ?? 0; }
          if (r.interception === '1') p += sc.pass_int ?? 0;
          add(id(r.passer_player_id), p, passTd ? 'P' : r.interception === '1' ? 'i' : 'p', y);
          td = td || passTd;
        }
        if (caught && r.receiver_player_id) {
          const y = N(r.receiving_yards), mine = offTd && tdP === r.receiver_player_id;
          add(id(r.receiver_player_id), (sc.rec ?? 0) + y * (sc.rec_yd ?? 0) + (mine ? (sc.rec_td ?? 0) + (y >= 50 ? sc.rec_td_50p ?? 0 : 0) : 0), mine ? 'C' : 'c', y);
        }
        if (r.lateral_receiver_player_id) {
          const y = N(r.lateral_receiving_yards), mine = offTd && tdP === r.lateral_receiver_player_id;
          add(id(r.lateral_receiver_player_id), y * (sc.rec_yd ?? 0) + (mine ? sc.rec_td ?? 0 : 0), mine ? 'C' : 'c', y);
        }
        // rushing (kneels count, as in the official stats)
        if (r.rusher_player_id && r.rushing_yards !== '') {
          const y = N(r.rushing_yards), mine = offTd && tdP === r.rusher_player_id;
          add(id(r.rusher_player_id), y * (sc.rush_yd ?? 0) + (mine ? (sc.rush_td ?? 0) + (y >= 50 ? sc.rush_td_50p ?? 0 : 0) : 0), mine ? 'R' : 'r', y); td = td || mine;
        }
        if (r.lateral_rusher_player_id) { const y = N(r.lateral_rushing_yards), mine = offTd && tdP === r.lateral_rusher_player_id; add(id(r.lateral_rusher_player_id), y * (sc.rush_yd ?? 0) + (mine ? sc.rush_td ?? 0 : 0), mine ? 'R' : 'r', y); td = td || mine; }
        // a teammate falling on the ball in the end zone
        if (offTd && tdP && !parts.some((p) => /[RCP]/.test(p.c)) && !kickoff && !punt) { add(id(tdP), sc.fum_rec_td ?? 0, 'q'); td = true; }
      }
      // fumbles lost
      if (r.fumble_lost === '1') {
        const who = r.fumbled_1_team && r.fumble_recovery_1_team && r.fumbled_1_team !== r.fumble_recovery_1_team ? r.fumbled_1_player_id : r.fumbled_2_player_id && r.fumbled_2_team !== r.fumble_recovery_2_team ? r.fumbled_2_player_id : r.fumbled_1_player_id;
        add(id(who), sc.fum_lost ?? 0, 'f');
      }
      // kicking
      if (r.extra_point_result) add(id(r.kicker_player_id), r.extra_point_result === 'good' ? sc.xpm ?? 0 : r.extra_point_result === 'failed' || r.extra_point_result === 'blocked' ? sc.xpmiss ?? 0 : 0, r.extra_point_result === 'good' ? 'x' : 'X');
      if (r.field_goal_result) { const y = N(r.kick_distance); add(id(r.kicker_player_id), r.field_goal_result === 'made' ? y * (sc.fgm_yds ?? 0) : sc.fgmiss ?? 0, r.field_goal_result === 'made' ? 'g' : 'G', y); }
      // returns by a player, and team defense / special teams
      const retTd = r.touchdown === '1' && !offTd && !!tdT;
      const stTd = r.touchdown === '1' && (kickoff || punt || fg) && !!tdT;
      if (stTd) { const w = id(r.td_player_id); if (kickoff || punt) add(w, sc.st_td ?? 0, 'k'); add(tdT, sc.def_st_td ?? 0, 'd'); td = true; }
      else if (retTd) { add(tdT, sc.def_td ?? 0, 'd'); td = true; }
      if (r.sack === '1' && dt) add(dt, sc.sack ?? 0, 's');
      if (r.interception === '1' && dt) add(dt, sc.int ?? 0, 'n');
      if (r.fumble_lost === '1' && r.fumble_recovery_1_team) { const rt = tm(r.fumble_recovery_1_team); if (kickoff || punt || fg) add(rt, sc.def_st_fum_rec ?? 0, 'm'); else if (rt === dt) add(rt, sc.fum_rec ?? 0, 'm'); }
      if (r.forced_fumble_player_1_team) { const ft = tm(r.forced_fumble_player_1_team); if (kickoff || punt || fg) add(ft, sc.def_st_ff ?? 0, 'o'); else if (ft === dt) add(ft, sc.ff ?? 0, 'o'); }
      if (r.safety === '1' && dt) add(dt, sc.safe ?? 0, 'y');
      if ((punt && r.punt_blocked === '1') || r.field_goal_result === 'blocked' || r.extra_point_result === 'blocked') add(dt, sc.blk_kick ?? 0, 'b');
      if (punt && dt) add(dt, sc.def_forced_punts ?? 0, 'u');
      // points and yards allowed: a defense's score moves when it crosses into the next range
      const hs = N(r.total_home_score), as = N(r.total_away_score);
      const scored: [string, number][] = [[away, hs - prevH], [home, as - prevA]]; prevH = Math.max(prevH, hs); prevA = Math.max(prevA, as);
      for (const [d, pts] of scored) if (pts > 0) { const other = d === home ? away : home; if (!(pos === d && (retTd || r.safety === '1' || r.defensive_two_point_conv === '1')) || stTd) def.get(d)!.pa += pts; void other; }
      if (dt && def.has(dt) && !two && ['pass', 'run', 'qb_kneel', 'qb_spike'].includes(r.play_type)) def.get(dt)!.ya += N(r.yards_gained);
      for (const [t, d] of def) { const v = bracket(PTS_ALLOW, d.pa, sc) + bracket(YDS_ALLOW, Math.max(0, d.ya), sc); if (v !== d.now) { add(t, r2(v - d.now), 'a'); d.now = v; } }
      if (parts.length) plays.push({ id: `${gid}|${r.play_id}`, week, game: gid, ts: last, q: N(r.qtr), clk: r.time.replace(/^0/, ''), parts, td, passer: td && !offTd ? undefined : r.passer_player_name || undefined, actor: td && !offTd ? r.td_player_name || undefined : r.receiver_player_name || r.rusher_player_name || r.kicker_player_name || undefined, how: td && !offTd ? (kickoff ? 'kr' : fg || r.punt_blocked === '1' ? 'blk' : punt ? 'pr' : r.interception === '1' ? 'int' : 'fum') : undefined });
      void xp;
    }
    const e = rs[rs.length - 1];
    games.push({ id: gid, week, home, away, kick, end: last, hs: N(e.home_score || e.total_home_score), as: N(e.away_score || e.total_away_score) });
  }
  return { plays, games };
}
