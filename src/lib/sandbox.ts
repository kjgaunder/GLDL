// Scoring sandbox: recalculate past weeks with one scoring rule changed. Sleeper scoring is linear
// (points = stat × value for every rule), so changing a rule only changes each player by stat × difference.
// Nothing here is saved to the league or Sleeper; official scores never change.
import type { SMatchup, SStatLine } from './sleeper';
import { fantasyPoints } from './scoring';

/** Every scoring option Sleeper offers, in Sleeper's own order and under its own headings (4.4: checked line by line
 *  against the league's Scoring Settings screens, Dec 24, 2026). The key is Sleeper's name for the stat, verified
 *  against its stat feed; the five individual-defender bonuses at the end never appear in that feed, so their keys are
 *  Sleeper's documented names, and since the league starts no individual defenders they can't change a score. */
const RULES: [group: string, key: string, label: string][] = [
  ['Passing', 'pass_yd', 'Passing yards (per yard)'], ['Passing', 'pass_td', 'Passing TD'], ['Passing', 'pass_fd', 'Passing 1st down'], ['Passing', 'pass_2pt', '2-pt conversion (passing)'],
  ['Passing', 'pass_int', 'Pass intercepted'], ['Passing', 'pass_int_td', 'Pick 6 thrown'], ['Passing', 'pass_sack', 'QB sacked'],
  ['Passing', 'pass_cmp_40p', '40+ yard completion bonus'], ['Passing', 'pass_td_40p', '40+ yard pass TD bonus'], ['Passing', 'pass_td_50p', '50+ yard pass TD bonus'],
  ['Passing', 'pass_cmp', 'Pass completed'], ['Passing', 'pass_inc', 'Incomplete pass'], ['Passing', 'pass_att', 'Pass attempts'],
  ['Rushing', 'rush_yd', 'Rushing yards (per yard)'], ['Rushing', 'rush_td', 'Rushing TD'], ['Rushing', 'bonus_rush_td_qb', 'QB rushing TD (extra, on top of Rushing TD)'], ['Rushing', 'rush_fd', 'Rushing 1st down'], ['Rushing', 'rush_2pt', '2-pt conversion (rushing)'],
  ['Rushing', 'rush_40p', '40+ yard rush bonus'], ['Rushing', 'rush_td_40p', '40+ yard rush TD bonus'], ['Rushing', 'rush_td_50p', '50+ yard rush TD bonus'], ['Rushing', 'rush_att', 'Rush attempts'],
  ['Receiving', 'rec', 'Reception'], ['Receiving', 'rec_yd', 'Receiving yards (per yard)'], ['Receiving', 'rec_td', 'Receiving TD'], ['Receiving', 'rec_fd', 'Receiving 1st down'], ['Receiving', 'rec_2pt', '2-pt conversion (receiving)'],
  ['Receiving', 'rec_0_4', '0–4 yard reception bonus'], ['Receiving', 'rec_5_9', '5–9 yard reception bonus'], ['Receiving', 'rec_10_19', '10–19 yard reception bonus'], ['Receiving', 'rec_20_29', '20–29 yard reception bonus'], ['Receiving', 'rec_30_39', '30–39 yard reception bonus'], ['Receiving', 'rec_40p', '40+ yard reception bonus'],
  ['Receiving', 'rec_td_40p', '40+ yard reception TD bonus'], ['Receiving', 'rec_td_50p', '50+ yard reception TD bonus'], ['Receiving', 'bonus_rec_rb', 'Reception bonus, RB'], ['Receiving', 'bonus_rec_wr', 'Reception bonus, WR'], ['Receiving', 'bonus_rec_te', 'Reception bonus, TE'],
  ['Kicking', 'xpm', 'PAT made'], ['Kicking', 'fgm', 'FG made'], ['Kicking', 'fgm_0_19', 'FG made (0–19 yards)'], ['Kicking', 'fgm_20_29', 'FG made (20–29 yards)'], ['Kicking', 'fgm_30_39', 'FG made (30–39 yards)'], ['Kicking', 'fgm_40_49', 'FG made (40–49 yards)'], ['Kicking', 'fgm_50_59', 'FG made (50–59 yards)'], ['Kicking', 'fgm_60p', 'FG made (60+ yards)'], ['Kicking', 'fgm_50p', 'FG made (50+ yards)'],
  ['Kicking', 'xpmiss', 'PAT missed'], ['Kicking', 'fgmiss', 'FG missed'], ['Kicking', 'fgmiss_0_19', 'FG missed (0–19 yards)'], ['Kicking', 'fgmiss_20_29', 'FG missed (20–29 yards)'], ['Kicking', 'fgmiss_30_39', 'FG missed (30–39 yards)'], ['Kicking', 'fgmiss_40_49', 'FG missed (40–49 yards)'], ['Kicking', 'fgmiss_50_59', 'FG missed (50–59 yards)'], ['Kicking', 'fgmiss_50p', 'FG missed (50+ yards)'], ['Kicking', 'fgmiss_60p', 'FG missed (60+ yards)'],
  ['Kicking', 'fgm_yds', 'Points per FG yard'], ['Kicking', 'fgm_yds_over_30', 'Points per FG yard over 30'],
  ['Team defense', 'def_td', 'Defense TD'], ['Team defense', 'sack', 'Sacks'], ['Team defense', 'int', 'Interceptions'], ['Team defense', 'int_ret_yd', 'INT return yards (per yard)'], ['Team defense', 'fum_rec', 'Fumble recovery'], ['Team defense', 'fum_ret_yd', 'Fumble return yards (per yard)'], ['Team defense', 'ff', 'Forced fumble'], ['Team defense', 'safe', 'Safety'], ['Team defense', 'blk_kick', 'Blocked kick'], ['Team defense', 'blk_kick_ret_yd', 'Blocked kick return yards (per yard)'], ['Team defense', 'def_2pt', '2-pt conversion returns'],
  ['Team defense', 'tkl', 'Tackle'], ['Team defense', 'tkl_solo', 'Solo tackle'], ['Team defense', 'tkl_ast', 'Assisted tackle'], ['Team defense', 'tkl_loss', 'Tackle for loss'], ['Team defense', 'sack_yd', 'Sack yards (per yard)'], ['Team defense', 'qb_hit', 'Hit on QB'], ['Team defense', 'def_pass_def', 'Pass defended'],
  ['Team defense', 'pts_allow', 'Points per point allowed'], ['Team defense', 'pts_allow_0', 'Points allowed 0'], ['Team defense', 'pts_allow_1_6', 'Points allowed 1–6'], ['Team defense', 'pts_allow_7_13', 'Points allowed 7–13'], ['Team defense', 'pts_allow_14_20', 'Points allowed 14–20'], ['Team defense', 'pts_allow_21_27', 'Points allowed 21–27'], ['Team defense', 'pts_allow_28_34', 'Points allowed 28–34'], ['Team defense', 'pts_allow_35p', 'Points allowed 35+'],
  ['Team defense', 'yds_allow', 'Points per yard allowed'], ['Team defense', 'yds_allow_0_100', 'Less than 100 total yards allowed'], ['Team defense', 'yds_allow_100_199', '100–199 total yards allowed'], ['Team defense', 'yds_allow_200_299', '200–299 total yards allowed'], ['Team defense', 'yds_allow_300_349', '300–349 total yards allowed'], ['Team defense', 'yds_allow_350_399', '350–399 total yards allowed'], ['Team defense', 'yds_allow_400_449', '400–449 total yards allowed'], ['Team defense', 'yds_allow_450_499', '450–499 total yards allowed'], ['Team defense', 'yds_allow_500_549', '500–549 total yards allowed'], ['Team defense', 'yds_allow_550p', '550+ total yards allowed'],
  ['Team defense', 'def_3_and_out', '3 and out'], ['Team defense', 'def_4_and_stop', '4th down stop'], ['Team defense', 'def_forced_punts', 'Forced punt'],
  ['Special teams (team)', 'def_st_td', 'Special teams TD'], ['Special teams (team)', 'def_st_ff', 'Special teams forced fumble'], ['Special teams (team)', 'def_st_fum_rec', 'Special teams fumble recovery'], ['Special teams (team)', 'def_st_tkl_solo', 'Special teams solo tackle'], ['Special teams (team)', 'def_pr_yd', 'Punt return yards (per yard)'], ['Special teams (team)', 'def_kr_yd', 'Kick return yards (per yard)'], ['Special teams (team)', 'fg_ret_yd', 'Missed FG return yards (per yard)'],
  ['Special teams (player)', 'st_td', 'Special teams player TD'], ['Special teams (player)', 'st_ff', 'Special teams player forced fumble'], ['Special teams (player)', 'st_fum_rec', 'Special teams player fumble recovery'], ['Special teams (player)', 'st_tkl_solo', 'Special teams player solo tackle'], ['Special teams (player)', 'pr_yd', 'Player punt return yards (per yard)'], ['Special teams (player)', 'kr_yd', 'Player kick return yards (per yard)'],
  ['Fumbles', 'fum', 'Fumble'], ['Fumbles', 'fum_lost', 'Fumble lost'], ['Fumbles', 'fum_rec_td', 'Fumble recovery TD'],
  ['Bonuses', 'bonus_rush_yd_100', '100–199 yard rushing game'], ['Bonuses', 'bonus_rush_yd_200', '200+ yard rushing game'], ['Bonuses', 'bonus_rec_yd_100', '100–199 yard receiving game'], ['Bonuses', 'bonus_rec_yd_200', '200+ yard receiving game'], ['Bonuses', 'bonus_pass_yd_300', '300–399 yard passing game'], ['Bonuses', 'bonus_pass_yd_400', '400+ yard passing game'], ['Bonuses', 'bonus_rush_rec_yd_100', '100–199 combined rush + rec yards'], ['Bonuses', 'bonus_rush_rec_yd_200', '200+ combined rush + rec yards'],
  ['Bonuses', 'bonus_pass_cmp_25', '25+ pass completions'], ['Bonuses', 'bonus_rush_att_20', '20+ carries'], ['Bonuses', 'bonus_fd_qb', '1st down bonus, QB'], ['Bonuses', 'bonus_fd_rb', '1st down bonus, RB'], ['Bonuses', 'bonus_fd_wr', '1st down bonus, WR'], ['Bonuses', 'bonus_fd_te', '1st down bonus, TE'],
  ['Individual defenders (IDP)', 'idp_tkl', 'IDP tackle'], ['Individual defenders (IDP)', 'idp_tkl_solo', 'IDP solo tackle'], ['Individual defenders (IDP)', 'idp_tkl_ast', 'IDP assisted tackle'], ['Individual defenders (IDP)', 'idp_tkl_loss', 'IDP tackle for loss'], ['Individual defenders (IDP)', 'idp_sack', 'IDP sack'], ['Individual defenders (IDP)', 'idp_sack_yd', 'IDP sack yards (per yard)'], ['Individual defenders (IDP)', 'idp_qb_hit', 'IDP hit on QB'],
  ['Individual defenders (IDP)', 'idp_int', 'IDP interception'], ['Individual defenders (IDP)', 'idp_int_ret_yd', 'IDP INT return yards (per yard)'], ['Individual defenders (IDP)', 'idp_fum_rec', 'IDP fumble recovery'], ['Individual defenders (IDP)', 'idp_fum_ret_yd', 'IDP fumble return yards (per yard)'], ['Individual defenders (IDP)', 'idp_ff', 'IDP forced fumble'], ['Individual defenders (IDP)', 'idp_safe', 'IDP safety'], ['Individual defenders (IDP)', 'idp_blk_kick', 'IDP blocked punt, PAT or FG'], ['Individual defenders (IDP)', 'idp_def_td', 'IDP TD'], ['Individual defenders (IDP)', 'idp_pass_def', 'IDP pass defended'],
  ['Individual defenders (IDP)', 'bonus_tkl_10p', 'IDP 10+ tackle bonus'], ['Individual defenders (IDP)', 'bonus_sack_2p', 'IDP 2+ sack bonus'], ['Individual defenders (IDP)', 'idp_pass_def_3p', 'IDP 3+ pass defended bonus'], ['Individual defenders (IDP)', 'bonus_def_int_td_50p', 'IDP 50+ yard interception return TD bonus'], ['Individual defenders (IDP)', 'bonus_def_fum_td_50p', 'IDP 50+ yard fumble return TD bonus'],
];
const LABELS: Record<string, string> = Object.fromEntries(RULES.map(([, k, l]) => [k, l]));
const GROUP: Record<string, string> = Object.fromEntries(RULES.map(([g, k]) => [k, g]));
/** Sleeper's headings, in Sleeper's order. */
export const RULE_GROUPS = [...new Set(RULES.map(([g]) => g))];
/** Every scoring setting Sleeper offers, in Sleeper's order, whether or not the league uses it today. */
export const ALL_RULES = () => RULES.map(([, k]) => k);
/** Kept for older callers: every rule is listed now, the individual-defender ones included (see `noEffect`). */
export const usable = (_k: string) => true;
/** Rules for individual defensive players. The league starts none, so changing one can't move a score; the sandbox says so. */
export const noEffect = (k: string) => GROUP[k] === 'Individual defenders (IDP)';
/** The most changes one test can stack: scoring rules and league rules together. */
export const MAX_CHANGES = 5;
/** "rec:1,pass_td:6" in an address, and back. Bad pieces are dropped. */
export const parseMore = (s: string | null): [string, number][] => (s ?? '').split(',').map((x) => x.split(':')).filter((x) => x.length === 2 && x[0] && Number.isFinite(Number(x[1]))).map(([k, v]) => [k, Number(v)] as [string, number]).slice(0, MAX_CHANGES - 1);
export const moreText = (m: [string, number][]) => m.map(([k, v]) => `${k}:${v}`).join(',');
export const ruleGroup = (k: string): string => GROUP[k] ?? 'Other';
export const ruleLabel = (k: string) => LABELS[k] ?? k.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

export interface SGame { week: number; mid: number; a: number; b: number; cur: [number, number]; test: [number, number]; stat: [number, number] }

/** Every finished two-team game in `weeks`, scored with the current rules and with `key` set to `value`. */
export function sandbox(raw: Record<number, SMatchup[]>, statsByWeek: Map<number, SStatLine[]>, scoring: Record<string, number>, key: string, value: number, weeks: number[], more: Record<string, number> = {}): SGame[] {
  // the rule sandbox (4.3) stacks up to five scoring changes: `more` holds the ones after the first
  const test = { ...scoring, ...more, [key]: value };
  const out: SGame[] = [];
  for (const w of weeks) {
    const lines = new Map((statsByWeek.get(w) ?? []).map((l) => [l.player_id, l.stats]));
    // 4.6: the current score is the official one (when Sleeper sent it), and the test score is that plus only what the
    // changes do, so every sandbox page agrees with the rest of the site
    const own = (m: SMatchup, sc: Record<string, number>) => (m.starters ?? []).filter((p) => p && p !== '0').reduce((s, p) => s + fantasyPoints(lines.get(p), sc), 0);
    const score = (m: SMatchup, sc: Record<string, number>) => { const real = m.custom_points ?? m.points; return Math.round((real == null ? own(m, sc) : sc === scoring ? real : real + own(m, sc) - own(m, scoring)) * 100) / 100; };
    const stat = (m: SMatchup) => (m.starters ?? []).reduce((s, p) => s + (lines.get(p)?.[key] ?? 0), 0);
    const by = new Map<number, SMatchup[]>();
    for (const m of raw[w] ?? []) if (m.matchup_id != null) by.set(m.matchup_id, [...(by.get(m.matchup_id) ?? []), m]);
    for (const [mid, pair] of by) {
      if (pair.length !== 2) continue;
      const [x, y] = pair;
      out.push({ week: w, mid, a: x.roster_id, b: y.roster_id, cur: [score(x, scoring), score(y, scoring)], test: [score(x, test), score(y, test)], stat: [stat(x), stat(y)] });
    }
  }
  return out;
}
export const winnerOf = (s: [number, number]) => (s[0] > s[1] ? 0 : s[1] > s[0] ? 1 : -1);
export const flips = (gs: SGame[]) => gs.filter((g) => winnerOf(g.cur) !== winnerOf(g.test));

/** One player under a rule test: his points now and with the change, over the weeks tested. */
export interface PlayerMove { pid: string; pos: string; now: number; test: number; diff: number; /** weeks with a stat line */ games: number; /** place at his position, before and after */ rank: [number, number] }
const FANTASY = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'];
/** Every player whose points change, biggest gain first (4.5.2, Kyle: "the players that either gain the most points or
 *  lose the most points"). `only` limits it to the weeks a player counts (week|player id), such as the weeks he started. */
export function playerMoves(statsByWeek: Map<number, SStatLine[]>, scoring: Record<string, number>, test: Record<string, number>, posOf: (pid: string) => string | undefined, only?: Set<string>): PlayerMove[] {
  return playerTable(statsByWeek, scoring, test, posOf, only).filter((m) => m.diff !== 0).sort((x, y) => y.diff - x.diff || y.test - x.test);
}
/** The players around one player at his position under the test: the one above, him, the one below (the nearest three at either end). */
export function neighbours(table: PlayerMove[], pid: string, each = 1): PlayerMove[] {
  const me = table.find((m) => m.pid === pid); if (!me) return [];
  const g = table.filter((m) => m.pos === me.pos).sort((x, y) => y.test - x.test || y.now - x.now), i = g.indexOf(me), size = 2 * each + 1;
  const from = Math.max(0, Math.min(i - each, g.length - size)); return g.slice(from, from + size);
}
/** Every player with a stat line in those weeks, best first under the test, moved or not. */
export function playerTable(statsByWeek: Map<number, SStatLine[]>, scoring: Record<string, number>, test: Record<string, number>, posOf: (pid: string) => string | undefined, only?: Set<string>): PlayerMove[] {
  const by = new Map<string, PlayerMove>();
  for (const [w, lines] of statsByWeek) for (const l of lines) {
    const pos = posOf(l.player_id) ?? l.player?.position ?? ''; if (!FANTASY.includes(pos) || (only && !only.has(`${w}|${l.player_id}`))) continue;
    const m = by.get(l.player_id) ?? { pid: l.player_id, pos, now: 0, test: 0, diff: 0, games: 0, rank: [0, 0] as [number, number] };
    m.now += fantasyPoints(l.stats, scoring); m.test += fantasyPoints(l.stats, test); if ((l.stats.gp ?? 1) > 0) m.games++;
    by.set(l.player_id, m);
  }
  const all = [...by.values()], r2 = (x: number) => Math.round(x * 100) / 100;
  for (const m of all) { m.now = r2(m.now); m.test = r2(m.test); m.diff = r2(m.test - m.now); }
  for (const pos of FANTASY) {
    const group = all.filter((m) => m.pos === pos);
    (['now', 'test'] as const).forEach((k, i) => { const pts = group.map((m) => m[k]).sort((x, y) => y - x); for (const m of group) m.rank[i] = pts.indexOf(m[k]) + 1; });
  }
  return all.sort((x, y) => y.test - x.test || y.now - x.now);
}

export interface SavedTest { id: string; season: string; key: string; from: number; to: number; weeks: number; flips: number; at: string }
const SKEY = 'gldl.sandbox';
export function savedTests(): SavedTest[] { try { return JSON.parse(localStorage.getItem(SKEY) ?? '[]'); } catch { return []; } }
export function saveTests(t: SavedTest[]) { try { localStorage.setItem(SKEY, JSON.stringify(t.slice(0, 30))); } catch { /* blocked */ } }
