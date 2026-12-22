// Extra standings columns that need Sleeper's per-player weekly points: max possible points (best legal
// lineup), the same for opponents, bench points and lineup efficiency. One source for every screen.
import type { SMatchup, SPlayer } from './sleeper';
import type { Game, Team } from './model';
import { benchFor } from './scoreRecords';

/** pf: the points actually scored in the same weeks maxPf covers, so efficiency compares like with like. */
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
        t.maxPf += mb.optimal; t.maxPa += ob.optimal; t.pf += me.custom_points ?? me.points ?? 0; t.weeks++;
        const starters = new Set(me.starters ?? []);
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
