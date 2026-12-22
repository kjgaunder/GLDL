// Carry Index: how much a franchise leaned on each player. Built from real lineups: the player's share of the
// team's points, what the best legal bench player would have scored instead, and the games he decided.
import { SLOT_ELIGIBLE } from './analytics';
import type { Game } from './model';
import type { SMatchup } from './sleeper';

export interface CWeekRow { season: string; week: number; type: Game['type']; pts: number; team: number; opp: number; won: boolean | null; repl: number; slot: string }
export interface CarryRow {
  pid: string; season: string; rosterId: number; people: string[]; pos: string; starts: number; pts: number; teamPts: number; share: number; winShare: number | null;
  par: number; topWeeks: number; over20: number; over25: number; over30: number; flipsRemove: number; flipsBench: number; closeShare: number | null; playoffShare: number | null; cv: number | null; weeks: CWeekRow[];
  index: number; parts: number[];
}
export const CARRY_PARTS: [string, number][] = [['Share of team points', 0.3], ['Points over the best bench option', 0.25], ['Positional scarcity', 0.1], ['Games decided', 0.15], ['Close games', 0.1], ['Consistency', 0.05], ['Playoffs', 0.05]];

const startSlots = (slots: string[]) => slots.filter((s) => !['BN', 'IR', 'TAXI'].includes(s));
/** The best bench player who could legally fill `slot` that week (0 if nobody could). */
export function benchFor(m: SMatchup, slot: string, posOf: (p: string) => string[], exclude: string[] = []) {
  const elig = SLOT_ELIGIBLE[slot] ?? [slot];
  let best = 0, who: string | null = null;
  for (const p of m.players ?? []) {
    if ((m.starters ?? []).includes(p) || exclude.includes(p)) continue;
    if (!posOf(p).some((x) => elig.includes(x))) continue;
    const v = m.players_points?.[p] ?? 0; if (v > best || who == null) { best = v; who = p; }
  }
  return { pts: who ? best : 0, who };
}

/** Rows for every player who started for a team in a season (regular season and playoffs, finished games). */
export function carryRows(games: Game[], raw: Record<string, { raw: Record<number, SMatchup[]> }>, slotsOf: (season: string) => string[], posOf: (p: string) => string[], minStarts = 4): CarryRow[] {
  const map = new Map<string, CarryRow>();
  const teamTot = new Map<string, number>();
  for (const g of games) {
    if (!g.final || g.type === 'consolation') continue;
    const slots = startSlots(slotsOf(g.season));
    for (const w of g.weeks) {
      const ms = raw[g.season]?.raw[w] ?? [];
      for (const [me, op] of [[g.a, g.b], [g.b, g.a]]) {
        const m = ms.find((x) => x.roster_id === me.rosterId); if (!m?.starters?.length) continue;
        const team = m.custom_points ?? m.points ?? 0;
        const om = ms.find((x) => x.roster_id === op.rosterId); const opp = om ? om.custom_points ?? om.points ?? 0 : op.points;
        const tk = `${g.season}|${me.rosterId}`; teamTot.set(tk, (teamTot.get(tk) ?? 0) + team);
        const won = g.weeks.length > 1 ? (g.winner == null || g.winner === 'tie' ? null : (g.winner === 'a') === (g.a.key === me.key)) : team > opp ? true : team < opp ? false : null;
        m.starters.forEach((p, i) => {
          if (!p || p === '0') return;
          const k = `${p}|${tk}`;
          const r = map.get(k) ?? { pid: p, season: g.season, rosterId: me.rosterId, people: me.people, pos: posOf(p)[0] ?? '', starts: 0, pts: 0, teamPts: 0, share: 0, winShare: null, par: 0, topWeeks: 0, over20: 0, over25: 0, over30: 0, flipsRemove: 0, flipsBench: 0, closeShare: null, playoffShare: null, cv: null, weeks: [], index: 0, parts: [] } as CarryRow;
          const pts = m.players_points?.[p] ?? 0;
          const repl = benchFor(m, slots[i] ?? '', posOf).pts;
          r.weeks.push({ season: g.season, week: w, type: g.type, pts, team, opp, won, repl, slot: slots[i] ?? '' });
          map.set(k, r);
        });
        // weeks as top scorer
        const top = m.starters.filter((p) => p && p !== '0').sort((a, b) => (m.players_points?.[b] ?? 0) - (m.players_points?.[a] ?? 0))[0];
        if (top) { const r = map.get(`${top}|${tk}`); if (r) r.topWeeks++; }
      }
    }
  }
  const rows = [...map.values()];
  for (const r of rows) {
    const ws = r.weeks; r.starts = ws.length; r.pts = ws.reduce((t, x) => t + x.pts, 0);
    r.teamPts = ws.reduce((t, x) => t + x.team, 0); r.share = r.teamPts ? r.pts / r.teamPts : 0;
    const wins = ws.filter((x) => x.won); r.winShare = wins.length ? wins.reduce((t, x) => t + x.pts, 0) / wins.reduce((t, x) => t + x.team, 0) : null;
    r.par = ws.length ? ws.reduce((t, x) => t + (x.pts - x.repl), 0) / ws.length : 0;
    for (const x of ws) { const sh = x.team ? x.pts / x.team : 0; if (sh >= 0.2) r.over20++; if (sh >= 0.25) r.over25++; if (sh >= 0.3) r.over30++; if (x.won && x.team - x.pts < x.opp) r.flipsRemove++; if (x.won && x.team - x.pts + x.repl < x.opp) r.flipsBench++; }
    const close = ws.filter((x) => Math.abs(x.team - x.opp) < 10); r.closeShare = close.length ? close.reduce((t, x) => t + x.pts, 0) / close.reduce((t, x) => t + x.team, 0) : null;
    const po = ws.filter((x) => x.type === 'playoff'); r.playoffShare = po.length ? po.reduce((t, x) => t + x.pts, 0) / po.reduce((t, x) => t + x.team, 0) : null;
    const m = r.pts / Math.max(1, ws.length); const sd = Math.sqrt(ws.reduce((t, x) => t + (x.pts - m) ** 2, 0) / Math.max(1, ws.length - 1)); r.cv = ws.length > 1 && m > 0 ? sd / m : null;
  }
  const keep = rows.filter((r) => r.starts >= minStarts);
  // percentile within season for each part, then the weighted 0–100 index
  for (const season of new Set(keep.map((r) => r.season))) {
    const rs = keep.filter((r) => r.season === season);
    const posAvg = new Map<string, number>();
    for (const p of new Set(rs.map((r) => r.pos))) { const x = rs.filter((r) => r.pos === p); posAvg.set(p, x.reduce((t, r) => t + r.pts / r.starts, 0) / x.length); }
    const parts: ((r: CarryRow) => number | null)[] = [(r) => r.share, (r) => r.par, (r) => r.pts / r.starts - (posAvg.get(r.pos) ?? 0), (r) => r.flipsBench / r.starts, (r) => r.closeShare, (r) => (r.cv == null ? null : -r.cv), (r) => r.playoffShare];
    const pct = parts.map((f) => { const v = rs.map((r) => f(r)).filter((x): x is number => x != null).sort((a, b) => a - b); return (r: CarryRow) => { const x = f(r); if (x == null || v.length < 2) return null; let lo = 0; while (lo < v.length && v[lo] < x) lo++; let hi = lo; while (hi < v.length && v[hi] === x) hi++; return ((lo + hi - 1) / 2) / (v.length - 1); }; });
    for (const r of rs) {
      r.parts = pct.map((f) => f(r) ?? -1);
      let tot = 0, w = 0;
      r.parts.forEach((p, i) => { if (p >= 0) { tot += p * CARRY_PARTS[i][1]; w += CARRY_PARTS[i][1]; } });
      r.index = w ? Math.round((tot / w) * 100) : 0;
    }
  }
  return keep;
}

export interface Without { w: number; l: number; t: number; pts: number; flips: { week: number; type: Game['type']; before: number; after: number; opp: number }[] }
/** A team's season with one player removed and the best legal bench player in his place each week he started. */
export function withoutPlayer(rows: CarryRow[], all: { week: number; team: number; opp: number; won: boolean | null }[], pid: string, season: string, rosterId: number): Without {
  const r = rows.find((x) => x.pid === pid && x.season === season && x.rosterId === rosterId);
  const by = new Map((r?.weeks ?? []).map((x) => [x.week, x]));
  let w = 0, l = 0, t = 0, pts = 0; const flips: Without['flips'] = [];
  for (const g of all) {
    const x = by.get(g.week); const after = x ? g.team - x.pts + x.repl : g.team; pts += after;
    const res = after > g.opp ? 'w' : after < g.opp ? 'l' : 't'; if (res === 'w') w++; else if (res === 'l') l++; else t++;
    if (x && (g.won === true) !== (res === 'w')) flips.push({ week: g.week, type: x.type, before: g.team, after, opp: g.opp });
  }
  return { w, l, t, pts, flips };
}
