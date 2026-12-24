// Scoring sandbox: recalculate past weeks with one scoring rule changed. Sleeper scoring is linear
// (points = stat × value for every rule), so changing a rule only changes each player by stat × difference.
// Nothing here is saved to the league or Sleeper; official scores never change.
import type { SMatchup, SStatLine } from './sleeper';
import { fantasyPoints } from './scoring';

const LABELS: Record<string, string> = {
  pass_yd: 'Passing yards (per yard)', pass_td: 'Passing TD', pass_int: 'Interception thrown', pass_2pt: 'Passing 2-pt', pass_cmp: 'Completion', pass_inc: 'Incompletion', pass_att: 'Pass attempt', pass_sack: 'Sacked',
  rush_yd: 'Rushing yards (per yard)', rush_td: 'Rushing TD', rush_2pt: 'Rushing 2-pt', rush_att: 'Rush attempt', rush_fd: 'Rushing first down',
  rec: 'Reception', rec_yd: 'Receiving yards (per yard)', rec_td: 'Receiving TD', rec_2pt: 'Receiving 2-pt', rec_fd: 'Receiving first down', bonus_rec_te: 'TE reception bonus', bonus_rec_rb: 'RB reception bonus', bonus_rec_wr: 'WR reception bonus',
  fum: 'Fumble', fum_lost: 'Fumble lost', fum_rec_td: 'Fumble recovery TD',
  fgm: 'Field goal made', fgmiss: 'Field goal missed', xpm: 'Extra point made', xpmiss: 'Extra point missed', fgm_0_19: 'FG 0–19', fgm_20_29: 'FG 20–29', fgm_30_39: 'FG 30–39', fgm_40_49: 'FG 40–49', fgm_50p: 'FG 50+', fgm_50_59: 'FG 50–59', fgm_60p: 'FG 60+',
  sack: 'Sack', int: 'Interception', fum_rec: 'Fumble recovery', ff: 'Forced fumble', safe: 'Safety', blk_kick: 'Blocked kick', def_td: 'Defensive TD', def_st_td: 'Return TD', def_forced_punts: 'Forced punt', def_2pt: 'Defensive 2-pt return', def_4_and_stop: '4th-down stop', def_3_and_out: '3-and-out', tkl_loss: 'Tackle for loss', qb_hit: 'QB hit',
  pts_allow_0: 'Points allowed 0', pts_allow_1_6: 'Points allowed 1–6', pts_allow_7_13: 'Points allowed 7–13', pts_allow_14_20: 'Points allowed 14–20', pts_allow_21_27: 'Points allowed 21–27', pts_allow_28_34: 'Points allowed 28–34', pts_allow_35p: 'Points allowed 35+',
  yds_allow_0_100: 'Yards allowed 0–99', yds_allow_100_199: 'Yards allowed 100–199', yds_allow_200_299: 'Yards allowed 200–299', yds_allow_300_349: 'Yards allowed 300–349', yds_allow_350_399: 'Yards allowed 350–399', yds_allow_400_449: 'Yards allowed 400–449', yds_allow_450_499: 'Yards allowed 450–499', yds_allow_500_549: 'Yards allowed 500–549', yds_allow_550p: 'Yards allowed 550+',
  st_td: 'Special teams TD', st_fum_rec: 'Special teams fumble recovery', st_ff: 'Special teams forced fumble', kr_yd: 'Kick return yards', pr_yd: 'Punt return yards',
  // 4.3 double check: the rest of what Sleeper lets a league score, including the three the league itself uses (the 50+ yard touchdown bonuses)
  pass_td_40p: '40+ yard passing TD bonus', pass_td_50p: '50+ yard passing TD bonus', pass_cmp_40p: '40+ yard completion bonus', pass_fd: 'Passing first down', pass_int_td: 'Interception thrown and returned for a TD', bonus_pass_cmp_25: '25+ completions bonus',
  rush_td_40p: '40+ yard rushing TD bonus', rush_td_50p: '50+ yard rushing TD bonus', rush_40p: '40+ yard rush bonus', bonus_rush_att_20: '20+ carries bonus', bonus_rush_rec_yd_100: '100+ rushing and receiving yards bonus', bonus_rush_rec_yd_200: '200+ rushing and receiving yards bonus',
  rec_td_40p: '40+ yard receiving TD bonus', rec_td_50p: '50+ yard receiving TD bonus', rec_40p: '40+ yard catch bonus', rec_0_4: 'Catch of 0–4 yards', rec_5_9: 'Catch of 5–9 yards', rec_10_19: 'Catch of 10–19 yards', rec_20_29: 'Catch of 20–29 yards', rec_30_39: 'Catch of 30–39 yards',
  bonus_fd_qb: 'First down bonus, QB', bonus_fd_rb: 'First down bonus, RB', bonus_fd_wr: 'First down bonus, WR', bonus_fd_te: 'First down bonus, TE',
  fgm_yds: 'Field goal yards (per yard)', fgm_yds_over_30: 'Field goal yards past 30 (per yard)', fgmiss_0_19: 'Missed FG 0–19', fgmiss_20_29: 'Missed FG 20–29', fgmiss_30_39: 'Missed FG 30–39', fgmiss_40_49: 'Missed FG 40–49', fgmiss_50p: 'Missed FG 50+',
  def_st_ff: 'Special teams forced fumble (defense)', def_st_fum_rec: 'Special teams fumble recovery (defense)', def_pass_def: 'Pass defended', def_kr_yd: 'Kick return yards (defense)', def_pr_yd: 'Punt return yards (defense)', int_ret_yd: 'Interception return yards', fum_ret_yd: 'Fumble return yards', sack_yd: 'Sack yards',
  bonus_pass_yd_300: '300+ passing yards bonus', bonus_pass_yd_400: '400+ passing yards bonus', bonus_rush_yd_100: '100+ rushing yards bonus', bonus_rush_yd_200: '200+ rushing yards bonus', bonus_rec_yd_100: '100+ receiving yards bonus', bonus_rec_yd_200: '200+ receiving yards bonus',
};
/** Every scoring setting Sleeper offers that the site can name, whether or not the league uses it today. */
export const ALL_RULES = () => Object.keys(LABELS);
/** Settings for individual defensive players: the league has none, and the site doesn't load their stats, so changing one could never move a score. */
export const usable = (k: string) => !k.startsWith('idp_');
/** The most changes one test can stack: scoring rules and league rules together. */
export const MAX_CHANGES = 5;
/** "rec:1,pass_td:6" in an address, and back. Bad pieces are dropped. */
export const parseMore = (s: string | null): [string, number][] => (s ?? '').split(',').map((x) => x.split(':')).filter((x) => x.length === 2 && x[0] && Number.isFinite(Number(x[1]))).map(([k, v]) => [k, Number(v)] as [string, number]).slice(0, MAX_CHANGES - 1);
export const moreText = (m: [string, number][]) => m.map(([k, v]) => `${k}:${v}`).join(',');
export function ruleGroup(k: string): string {
  if (k.startsWith('bonus_fd_')) return 'First downs';
  if (k.startsWith('pass_') || k.startsWith('bonus_pass')) return 'Passing';
  if (k.startsWith('rush_') || k.startsWith('bonus_rush')) return 'Rushing';
  if (k === 'rec' || k.startsWith('rec_') || k.startsWith('bonus_rec')) return 'Receiving';
  if (k.startsWith('fg') || k.startsWith('xp')) return 'Kicking';
  if (k.startsWith('st_') || k.startsWith('kr_') || k.startsWith('pr_')) return 'Special teams';
  if (k.startsWith('def_') || k.startsWith('pts_allow') || k.startsWith('yds_allow') || ['sack', 'int', 'fum_rec', 'ff', 'safe', 'blk_kick', 'tkl_loss', 'qb_hit', 'sack_yd', 'int_ret_yd', 'fum_ret_yd'].includes(k)) return 'Defense';
  return 'Other';
}
export const ruleLabel = (k: string) => LABELS[k] ?? k.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

export interface SGame { week: number; mid: number; a: number; b: number; cur: [number, number]; test: [number, number]; stat: [number, number] }

/** Every finished two-team game in `weeks`, scored with the current rules and with `key` set to `value`. */
export function sandbox(raw: Record<number, SMatchup[]>, statsByWeek: Map<number, SStatLine[]>, scoring: Record<string, number>, key: string, value: number, weeks: number[], more: Record<string, number> = {}): SGame[] {
  // the rule sandbox (4.3) stacks up to five scoring changes: `more` holds the ones after the first
  const test = { ...scoring, ...more, [key]: value };
  const out: SGame[] = [];
  for (const w of weeks) {
    const lines = new Map((statsByWeek.get(w) ?? []).map((l) => [l.player_id, l.stats]));
    const score = (m: SMatchup, sc: Record<string, number>) => Math.round((m.starters ?? []).filter((p) => p && p !== '0').reduce((s, p) => s + fantasyPoints(lines.get(p), sc), 0) * 100) / 100;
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

export interface SavedTest { id: string; season: string; key: string; from: number; to: number; weeks: number; flips: number; at: string }
const SKEY = 'gldl.sandbox';
export function savedTests(): SavedTest[] { try { return JSON.parse(localStorage.getItem(SKEY) ?? '[]'); } catch { return []; } }
export function saveTests(t: SavedTest[]) { try { localStorage.setItem(SKEY, JSON.stringify(t.slice(0, 30))); } catch { /* blocked */ } }
