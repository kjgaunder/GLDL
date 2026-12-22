// Touchdown dependency: how much of a player's or a team's scoring came from touchdowns, and what the league
// would look like with touchdowns removed or re-valued. Sleeper scoring is linear, so a rule change moves a
// score by exactly stat × (new value − old value); official scores stay the starting point.
import type { Game } from './model';
import type { SMatchup } from './sleeper';

export type TdGroup = 'pass' | 'rush' | 'rec' | 'def';
export const TD_GROUP_LABEL: Record<TdGroup, string> = { pass: 'Passing', rush: 'Rushing', rec: 'Receiving', def: 'Defense & returns' };
const BASE: Record<TdGroup, string[]> = { pass: ['pass_td'], rush: ['rush_td'], rec: ['rec_td'], def: ['def_td', 'def_st_td', 'st_td', 'fum_rec_td', 'def_pr_td', 'def_kr_td', 'pr_td', 'kr_td', 'int_ret_td', 'fum_ret_td'] };
/** Touchdown keys this league actually scores, including long-touchdown bonuses (e.g. rec_td_50p), by group. */
export function tdKeys(scoring: Record<string, number>): Record<TdGroup, string[]> {
  const out = { pass: [], rush: [], rec: [], def: [] } as Record<TdGroup, string[]>;
  for (const g of Object.keys(BASE) as TdGroup[]) for (const k of BASE[g]) if (scoring[k]) out[g].push(k);
  for (const k of Object.keys(scoring)) if (scoring[k] && /td/.test(k) && /\d+p/.test(k)) { const g: TdGroup = k.startsWith('pass') || k.includes('pass_td') ? 'pass' : k.includes('rush') ? 'rush' : k.includes('rec') ? 'rec' : 'def'; if (!out[g].includes(k)) out[g].push(k); }
  return out;
}
export interface TdLine { pts: number; count: number; by: Record<TdGroup, { pts: number; count: number }> }
export function tdOf(stats: Record<string, number> | undefined, scoring: Record<string, number>, keys = tdKeys(scoring)): TdLine {
  const by = { pass: { pts: 0, count: 0 }, rush: { pts: 0, count: 0 }, rec: { pts: 0, count: 0 }, def: { pts: 0, count: 0 } } as TdLine['by'];
  if (stats) for (const g of Object.keys(keys) as TdGroup[]) for (const k of keys[g]) { const n = stats[k] ?? 0; if (!n) continue; by[g].pts += n * scoring[k]; if (!/\d+p/.test(k)) by[g].count += n; }
  const pts = by.pass.pts + by.rush.pts + by.rec.pts + by.def.pts;
  return { pts, count: by.pass.count + by.rush.count + by.rec.count + by.def.count, by };
}

type Stats = Map<number, Map<string, Record<string, number>>>; // week -> pid -> stats
export interface TeamWeek { week: number; type: Game['type']; pts: number; td: TdLine; opp: number; oppTd: number; won: boolean | null }
export interface TeamTd { rosterId: number; people: string[]; weeks: TeamWeek[]; pts: number; td: TdLine; share: number; tdPerWeek: number; avgWith: number; avgWithout: number; tdWins: number; rank: number; missing: number }

/** Team touchdown dependency for one season's finished games (starters only). Weeks without stats are left out and counted. */
export function teamTd(games: Game[], raw: Record<number, SMatchup[]>, stats: Stats, scoring: Record<string, number>): TeamTd[] {
  const keys = tdKeys(scoring);
  const by = new Map<number, TeamTd>();
  const add = (td: TdLine, x: TdLine) => { td.pts += x.pts; td.count += x.count; for (const g of Object.keys(td.by) as TdGroup[]) { td.by[g].pts += x.by[g].pts; td.by[g].count += x.by[g].count; } };
  const zero = (): TdLine => ({ pts: 0, count: 0, by: { pass: { pts: 0, count: 0 }, rush: { pts: 0, count: 0 }, rec: { pts: 0, count: 0 }, def: { pts: 0, count: 0 } } });
  for (const g of games) {
    if (!g.final || g.weeks.length !== 1 || g.type === 'consolation') continue;
    const w = g.weeks[0]; const st = stats.get(w); const ms = raw[w] ?? [];
    for (const [me, op] of [[g.a, g.b], [g.b, g.a]]) {
      const row = by.get(me.rosterId) ?? { rosterId: me.rosterId, people: me.people, weeks: [], pts: 0, td: zero(), share: 0, tdPerWeek: 0, avgWith: 0, avgWithout: 0, tdWins: 0, rank: 0, missing: 0 };
      by.set(me.rosterId, row);
      if (!st?.size) { row.missing++; continue; }
      const lineup = (rid: number) => { const t = zero(); for (const p of ms.find((m) => m.roster_id === rid)?.starters ?? []) if (p && p !== '0') add(t, tdOf(st.get(p), scoring, keys)); return t; };
      const td = lineup(me.rosterId), otd = lineup(op.rosterId);
      const won = me.points > op.points ? true : me.points < op.points ? false : null;
      row.weeks.push({ week: w, type: g.type, pts: me.points, td, opp: op.points, oppTd: otd.pts, won });
    }
  }
  const rows = [...by.values()].filter((r) => r.weeks.length);
  for (const r of rows) {
    r.pts = r.weeks.reduce((t, x) => t + x.pts, 0); r.td = zero(); for (const x of r.weeks) add(r.td, x.td);
    r.share = r.pts ? r.td.pts / r.pts : 0; r.tdPerWeek = r.td.count / r.weeks.length;
    r.avgWith = r.pts / r.weeks.length; r.avgWithout = (r.pts - r.td.pts) / r.weeks.length;
    r.tdWins = r.weeks.filter((x) => x.won && x.pts - x.td.pts < x.opp - x.oppTd).length;
  }
  [...rows].sort((a, b) => b.share - a.share).forEach((r, i) => { r.rank = i + 1; });
  return rows.sort((a, b) => a.rank - b.rank);
}

export interface PlayerTd { pid: string; pos: string; games: number; pts: number; td: TdLine; share: number; without: number; withTd: number; withoutTd: number; perGame: number; yards: number; expected: number | null; overExpected: number | null; rz: number | null }
/** Player touchdown dependency from weekly stat lines (games = weeks with any stats). */
export function playerTd(pids: string[], stats: Stats, scoring: Record<string, number>, posOf: (p: string) => string, points: (st: Record<string, number>) => number): PlayerTd[] {
  const keys = tdKeys(scoring);
  const rows: PlayerTd[] = [];
  for (const pid of pids) {
    const lines = [...stats.values()].map((m) => m.get(pid)).filter((x): x is Record<string, number> => !!x && Object.keys(x).length > 0 && (x.gp ?? 1) > 0);
    if (!lines.length) continue;
    let pts = 0, yards = 0, rz = 0, hasRz = false, withTd = 0; const td: TdLine = { pts: 0, count: 0, by: { pass: { pts: 0, count: 0 }, rush: { pts: 0, count: 0 }, rec: { pts: 0, count: 0 }, def: { pts: 0, count: 0 } } };
    for (const l of lines) { const p = points(l); pts += p; const t = tdOf(l, scoring, keys); td.pts += t.pts; td.count += t.count; for (const g of Object.keys(td.by) as TdGroup[]) { td.by[g].pts += t.by[g].pts; td.by[g].count += t.by[g].count; } if (t.count > 0) withTd++; yards += (l.rush_yd ?? 0) + (l.rec_yd ?? 0); for (const k of ['rush_rz_att', 'rec_rz_tgt']) if (k in l) { hasRz = true; rz += l[k]; } }
    rows.push({ pid, pos: posOf(pid), games: lines.length, pts, td, share: pts > 0 ? td.pts / pts : 0, without: (pts - td.pts) / lines.length, withTd, withoutTd: lines.length - withTd, perGame: td.count / lines.length, yards, expected: null, overExpected: null, rz: hasRz ? rz : null });
  }
  // expected rushing+receiving TDs from yards, at each position's league-wide rate (passing TDs aren't included)
  for (const pos of new Set(rows.map((r) => r.pos))) {
    const rs = rows.filter((r) => r.pos === pos && r.yards > 0);
    const y = rs.reduce((t, r) => t + r.yards, 0), t = rs.reduce((s, r) => s + r.td.by.rush.count + r.td.by.rec.count, 0);
    if (!y || !['RB', 'WR', 'TE'].includes(pos)) continue;
    for (const r of rs) { r.expected = (r.yards * t) / y; r.overExpected = r.td.by.rush.count + r.td.by.rec.count - r.expected; }
  }
  return rows;
}

export interface Change { pass?: number; rush?: number; rec?: number; def?: number; players?: string[] }
/** The points change for one starter's stat line under a touchdown change (values replace the league's). */
export function deltaFor(pid: string, st: Record<string, number> | undefined, scoring: Record<string, number>, ch: Change, keys = tdKeys(scoring)): number {
  if (!st) return 0;
  let d = 0;
  const removeAll = ch.players?.includes(pid);
  for (const g of Object.keys(keys) as TdGroup[]) {
    const nv = ch[g];
    for (const k of keys[g]) {
      const n = st[k] ?? 0; if (!n) continue;
      const base = scoring[k];
      const isBonus = /\d+p/.test(k);
      const target = removeAll ? 0 : nv == null ? base : isBonus ? (nv === 0 ? 0 : base) : nv;
      d += n * (target - base);
    }
  }
  return d;
}

export interface SimGame { id: string; week: number; a: number; b: number; cur: [number, number]; test: [number, number] }
/** Every finished single-week game with a touchdown change applied to both lineups. Weeks without stats are skipped. */
export function simulate(games: Game[], raw: Record<number, SMatchup[]>, stats: Stats, scoring: Record<string, number>, ch: Change): SimGame[] {
  const keys = tdKeys(scoring);
  const out: SimGame[] = [];
  for (const g of games) {
    if (!g.final || g.weeks.length !== 1) continue;
    const w = g.weeks[0]; const st = stats.get(w); if (!st?.size) continue;
    const ms = raw[w] ?? [];
    const d = (rid: number) => (ms.find((m) => m.roster_id === rid)?.starters ?? []).filter((p) => p && p !== '0').reduce((t, p) => t + deltaFor(p, st.get(p), scoring, ch, keys), 0);
    const r2 = (x: number) => Math.round(x * 100) / 100;
    out.push({ id: g.id, week: w, a: g.a.rosterId, b: g.b.rosterId, cur: [g.a.points, g.b.points], test: [r2(g.a.points + d(g.a.rosterId)), r2(g.b.points + d(g.b.rosterId))] });
  }
  return out;
}
