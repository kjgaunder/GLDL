import { int } from './format';
// Position stat columns, shared by Player stats, the player page and the week-by-week log.
// Each position gets its own stats first, then the other kinds of work it can do (a back's receiving,
// a quarterback's running, a receiver's carries or returns). A column nobody in view has a number for is hidden.
export type St = Record<string, number>;
export interface StatCol { key: string; label: string; info: string; get: (s: St) => number | null; fmt?: 'int' | 'pct' | 'rate' | 'pair'; pair?: (s: St) => [number, number] | null; group: string }

const n = (s: St, k: string) => s[k] ?? 0;
const has = (s: St, ...ks: string[]) => ks.some((k) => s[k] != null);
const sum = (s: St, ...ks: string[]) => (has(s, ...ks) ? ks.reduce((t, k) => t + n(s, k), 0) : null);
const ratio = (a: number, b: number) => (b > 0 ? a / b : null);
const c = (key: string, label: string, info: string, get: (s: St) => number | null, group: string, fmt: StatCol['fmt'] = 'int', pair?: StatCol['pair']): StatCol => ({ key, label, info, get, group, fmt, pair });
const k = (stat: string, label: string, info: string, group: string) => c(stat, label, info, (s) => (s[stat] == null ? null : s[stat]), group);

// building blocks
const PASS = [
  c('cmp_att', 'Cmp/Att', 'Completions / pass attempts', (s) => (has(s, 'pass_att') ? n(s, 'pass_cmp') : null), 'Passing', 'pair', (s) => (has(s, 'pass_att') ? [n(s, 'pass_cmp'), n(s, 'pass_att')] : null)),
  c('cmp_pct', 'Cmp %', 'Completion percentage', (s) => ratio(n(s, 'pass_cmp'), n(s, 'pass_att')), 'Passing', 'pct'),
  k('pass_yd', 'Pass yds', 'Passing yards', 'Passing'), k('pass_td', 'Pass TD', 'Passing touchdowns', 'Passing'), k('pass_int', 'INT', 'Interceptions thrown', 'Passing'),
  k('pass_sack', 'Sacked', 'Times sacked', 'Passing'),
];
const RUSH = [
  k('rush_att', 'Carries', 'Rushing attempts', 'Rushing'), k('rush_yd', 'Rush yds', 'Rushing yards', 'Rushing'),
  c('ypc', 'Yds/car', 'Rushing yards per carry', (s) => ratio(n(s, 'rush_yd'), n(s, 'rush_att')), 'Rushing', 'rate'), k('rush_td', 'Rush TD', 'Rushing touchdowns', 'Rushing'),
];
const REC = [
  k('rec_tgt', 'Targets', 'Times thrown to', 'Receiving'), k('rec', 'Rec', 'Receptions', 'Receiving'),
  c('catch_pct', 'Catch %', 'Receptions per target', (s) => ratio(n(s, 'rec'), n(s, 'rec_tgt')), 'Receiving', 'pct'),
  k('rec_yd', 'Rec yds', 'Receiving yards', 'Receiving'), c('ypr', 'Yds/rec', 'Receiving yards per catch', (s) => ratio(n(s, 'rec_yd'), n(s, 'rec')), 'Receiving', 'rate'),
  k('rec_td', 'Rec TD', 'Receiving touchdowns', 'Receiving'),
];
const TOTAL = (withPass: boolean) => [
  c('tot_yd', withPass ? 'Total yds' : 'Scrim yds', withPass ? 'Passing + rushing + receiving yards' : 'Rushing + receiving yards (scrimmage yards)', (s) => (withPass ? sum(s, 'pass_yd', 'rush_yd', 'rec_yd') : sum(s, 'rush_yd', 'rec_yd')), 'Totals'),
  c('tot_td', 'Total TD', withPass ? 'Passing + rushing + receiving touchdowns' : 'Rushing + receiving + return touchdowns', (s) => (withPass ? sum(s, 'pass_td', 'rush_td', 'rec_td') : sum(s, 'rush_td', 'rec_td', 'st_td')), 'Totals'),
  c('two_pt', '2-pt', 'Two-point conversions (passing, rushing and receiving)', (s) => sum(s, 'pass_2pt', 'rush_2pt', 'rec_2pt'), 'Totals'),
  k('fum_lost', 'Fum lost', 'Fumbles lost', 'Totals'),
];
const RET = [c('ret_yd', 'Ret yds', 'Kick and punt return yards', (s) => sum(s, 'kr_yd', 'pr_yd'), 'Returns')];

export const POS_COLS: Record<string, StatCol[]> = {
  QB: [...PASS, ...RUSH.filter((x) => x.key !== 'ypc'), ...TOTAL(true), ...REC.filter((x) => ['rec', 'rec_yd', 'rec_td'].includes(x.key))],
  RB: [...RUSH, ...REC, ...TOTAL(false), ...RET, ...PASS.filter((x) => ['pass_yd', 'pass_td'].includes(x.key))],
  WR: [...REC, ...RUSH, ...TOTAL(false), ...RET, ...PASS.filter((x) => ['pass_yd', 'pass_td'].includes(x.key))],
  TE: [...REC, ...RUSH.filter((x) => x.key !== 'ypc'), ...TOTAL(false), ...PASS.filter((x) => ['pass_yd', 'pass_td'].includes(x.key))],
  K: [
    c('fg', 'FG', 'Field goals made / attempted', (s) => (has(s, 'fga', 'fgm') ? n(s, 'fgm') : null), 'Kicking', 'pair', (s) => (has(s, 'fga', 'fgm') ? [n(s, 'fgm'), n(s, 'fga')] : null)),
    c('fg_pct', 'FG %', 'Field goal percentage', (s) => ratio(n(s, 'fgm'), n(s, 'fga')), 'Kicking', 'pct'),
    c('fg_0_39', '0–39', 'Field goals made from under 40 yards', (s) => sum(s, 'fgm_0_19', 'fgm_20_29', 'fgm_30_39'), 'Kicking'),
    k('fgm_40_49', '40–49', 'Field goals made from 40–49 yards', 'Kicking'), k('fgm_50p', '50+', 'Field goals made from 50+ yards', 'Kicking'),
    c('xp', 'XP', 'Extra points made / attempted', (s) => (has(s, 'xpa', 'xpm') ? n(s, 'xpm') : null), 'Kicking', 'pair', (s) => (has(s, 'xpa', 'xpm') ? [n(s, 'xpm'), n(s, 'xpa')] : null)),
    c('k_miss', 'Missed', 'Field goals plus extra points missed', (s) => sum(s, 'fgmiss', 'xpmiss'), 'Kicking'),
  ],
  DEF: [
    k('sack', 'Sacks', 'Sacks', 'Defense'), k('int', 'INT', 'Interceptions', 'Defense'), k('fum_rec', 'Fum rec', 'Fumble recoveries', 'Defense'),
    c('takeaways', 'Takeaways', 'Interceptions + fumble recoveries', (s) => sum(s, 'int', 'fum_rec'), 'Defense'),
    k('def_td', 'Def TD', 'Defensive touchdowns', 'Defense'), k('safe', 'Safeties', 'Safeties', 'Defense'), k('def_st_td', 'Ret TD', 'Special teams touchdowns', 'Defense'),
    k('pts_allow', 'Pts allowed', 'Points allowed', 'Defense'), k('yds_allow', 'Yds allowed', 'Yards allowed', 'Defense'),
  ],
};
/** Columns for a mixed list: yards and touchdowns of every kind. */
export const ALL_COLS: StatCol[] = [k('pass_yd', 'Pass yds', 'Passing yards', 'Passing'), k('rush_yd', 'Rush yds', 'Rushing yards', 'Rushing'), k('rec_yd', 'Rec yds', 'Receiving yards', 'Receiving'), ...TOTAL(true).slice(0, 2), k('rush_td', 'Rush TD', 'Rushing touchdowns', 'Rushing'), k('rec_td', 'Rec TD', 'Receiving touchdowns', 'Receiving'), k('pass_td', 'Pass TD', 'Passing touchdowns', 'Passing'), k('fum_lost', 'Fum lost', 'Fumbles lost', 'Totals')];

export const colsFor = (pos: string) => POS_COLS[pos] ?? ALL_COLS;

/** Add up stat lines over several games (rates are then worked out from the totals). */
export function sumLines(lines: St[]): St {
  const out: St = {};
  for (const l of lines) for (const key in l) { const v = l[key]; if (typeof v === 'number' && Number.isFinite(v)) out[key] = (out[key] ?? 0) + v; }
  return out;
}

/** Display text: whole numbers for counts, one decimal for rates, a percent, or made/attempted. — when missing. */
export function showStat(col: StatCol, s: St | null | undefined, perGame?: number): string {
  if (!s) return '—';
  if (col.fmt === 'pair') { const p = col.pair!(s); return p ? `${int(p[0])}/${int(p[1])}` : '—'; }
  const v = col.get(s); if (v == null) return '—';
  if (col.fmt === 'pct') return `${Math.round(v * 100)}%`;
  if (col.fmt === 'rate') return v.toFixed(1);
  const x = perGame ? v / perGame : v;
  return perGame ? x.toFixed(1) : int(x);
}
/** Keep only columns where at least one line has a nonzero value. */
export const liveCols = (cols: StatCol[], lines: (St | null | undefined)[]) => cols.filter((col) => lines.some((s) => s && (col.fmt === 'pair' ? (col.pair!(s)?.[1] ?? 0) > 0 : (col.get(s) ?? 0) !== 0)));
