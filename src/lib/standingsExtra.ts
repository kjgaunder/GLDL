// Extra standings columns that need Sleeper's per-player weekly points: max possible points (best legal
// lineup), the same for opponents, bench points and lineup efficiency. One source for every screen.
import type { SMatchup, SPlayer } from './sleeper';
import type { Game, Team } from './model';
import { benchFor } from './scoreRecords';
import { memoOn } from './memo';

/** pf: what the starters scored in the same weeks maxPf covers, so lineup efficiency (pf ÷ maxPf) compares like with like. */
export interface TeamMax { maxPf: number; maxPa: number; bench: number; pf: number; weeks: number; missingWeeks: number[] }

/**
 * Weeks are regular-season weeks that are final. Max PA is the sum of each opponent's best legal lineup in the
 * week they played you. A week without player data is skipped and listed, never filled with zero.
 */
export function maxPoints(raw: Record<number, SMatchup[]>, weeks: number[], slots: string[], players: Record<string, SPlayer> | undefined): Map<number, TeamMax> {
  const out = new Map<number, TeamMax>();
  const get = (rid: number) => { let x = out.get(rid); if (!x) { x = { maxPf: 0, maxPa: 0, bench: 0, pf: 0, weeks: 0, missingWeeks: [] }; out.set(rid, x); } return x; };
  for (const w of weeks) {
    const list = raw[w] ?? [];
    const byMid = new Map<number, SMatchup[]>();
    for (const m of list) if (m.matchup_id != null) byMid.set(m.matchup_id, [...(byMid.get(m.matchup_id) ?? []), m]);
    for (const pair of byMid.values()) {
      if (pair.length !== 2) continue;
      const [x, y] = pair;
      const bx = benchFor(x, slots, players), by = benchFor(y, slots, players);
      for (const [me, mb, ob] of [[x, bx, by], [y, by, bx]] as const) {
        const t = get(me.roster_id);
        if (!mb || !ob) { t.missingWeeks.push(w); continue; }
        const starters = new Set(me.starters ?? []);
        const started = Math.round([...starters].reduce((s, p) => s + (p && p !== '0' ? me.players_points?.[p] ?? 0 : 0), 0) * 100) / 100;
        t.maxPf += Math.max(mb.optimal, started); t.maxPa += ob.optimal; t.pf += started; t.weeks++;
        t.bench += (me.players ?? []).filter((p) => !starters.has(p)).reduce((s, p) => s + (me.players_points?.[p] ?? 0), 0);
      }
    }
  }
  return out;
}

/** Record against teams in the same division, from final regular-season games. */
export function divisionRecord(team: Team, teams: Team[], games: Game[]): { w: number; l: number; t: number } | null {
  if (!team.division) return null;
  const div = new Set(teams.filter((t) => t.division === team.division).map((t) => t.key));
  const r = { w: 0, l: 0, t: 0 };
  for (const g of games) {
    if (!g.final || g.type !== 'regular') continue;
    const me = g.a.key === team.key ? g.a : g.b.key === team.key ? g.b : null;
    if (!me) continue;
    const op = me === g.a ? g.b : g.a;
    if (!div.has(op.key)) continue;
    if (me.points > op.points) r.w++; else if (me.points < op.points) r.l++; else r.t++;
  }
  return r;
}

/** Lineup efficiency for a season, one calculation for the whole site: points started ÷ the best legal lineup, over the
 *  regular-season weeks that are final. */
export interface SeasonEff { rosterId: number; started: number; best: number; pct: number; rank: number; of: number; weeks: number }
export function seasonEfficiency(sd: { season: string; league: { roster_positions: string[] } }, raw: Record<number, SMatchup[]> | undefined, games: Game[], players: Record<string, SPlayer> | undefined): Map<number, SeasonEff> {
  const out = new Map<number, SeasonEff>(); if (!raw || !players) return out;
  const weeks = [...new Set(games.filter((g) => g.season === sd.season && g.type === 'regular' && g.final).map((g) => g.weeks[0]))];
  const rows = [...memoOn([raw, players, games], `eff:${sd.season}`, () => maxPoints(raw, weeks, sd.league.roster_positions, players))].filter(([, m]) => m.weeks > 0 && m.maxPf > 0).map(([rosterId, m]) => ({ rosterId, started: m.pf, best: m.maxPf, pct: m.pf / m.maxPf, weeks: m.weeks }));
  for (const r of rows) out.set(r.rosterId, { ...r, rank: 1 + rows.filter((x) => x.pct > r.pct + 1e-9).length, of: rows.length });
  return out;
}
