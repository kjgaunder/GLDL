// Usage and share: each player's slice of his NFL team's targets, carries, air yards and fantasy points.
// Team totals come from every player's weekly Sleeper stat line, counted only in games the player played.
export interface UseLine { week: number; team: string; tgt: number; att: number; air: number; pts: number; snp: number | null; tmSnp: number | null; rz: number | null }
export interface TeamWeek { tgt: number; att: number; air: number; pts: number; rz: number }
export const SKILL = ['QB', 'RB', 'WR', 'TE'];

/** week -> team -> totals, and pid -> his weekly lines (skill positions only, games played only). */
export function buildUsage(stats: Map<number, Map<string, Record<string, number>>>, meta: Map<number, Map<string, { team?: string }>>, posOf: (pid: string) => string | undefined, pts: (st: Record<string, number>) => number) {
  const teams = new Map<number, Map<string, TeamWeek>>();
  const players = new Map<string, UseLine[]>();
  for (const [week, m] of stats) {
    const tm = new Map<string, TeamWeek>();
    for (const [pid, st] of m) {
      const pos = posOf(pid); const team = meta.get(week)?.get(pid)?.team;
      if (!pos || !SKILL.includes(pos) || !team || !((st.gp ?? 0) > 0)) continue;
      // red-zone looks (inside the 20): only when Sleeper sends those keys
      const rz = st.rec_rz_tgt != null || st.rush_rz_att != null ? (st.rec_rz_tgt ?? 0) + (st.rush_rz_att ?? 0) : null;
      const line: UseLine = { week, team, tgt: st.rec_tgt ?? 0, att: st.rush_att ?? 0, air: st.rec_air_yd ?? 0, pts: pts(st), snp: st.off_snp ?? null, tmSnp: st.tm_off_snp ?? null, rz };
      const t = tm.get(team) ?? { tgt: 0, att: 0, air: 0, pts: 0, rz: 0 };
      t.tgt += line.tgt; t.att += line.att; t.air += Math.max(0, line.air); t.pts += Math.max(0, line.pts); t.rz += rz ?? 0; tm.set(team, t);
      players.set(pid, [...(players.get(pid) ?? []), line]);
    }
    teams.set(week, tm);
  }
  for (const ls of players.values()) ls.sort((a, b) => a.week - b.week);
  return { teams, players };
}

export interface Share { games: number; tgt: number; att: number; tgtShare: number | null; attShare: number | null; oppShare: number | null; airShare: number | null; ptsShare: number | null; snapShare: number | null; rzShare: number | null; team: string }
/** His share over a set of games: his total over his team's total in those same games. */
export function shareOf(lines: UseLine[], teams: Map<number, Map<string, TeamWeek>>): Share | null {
  if (!lines.length) return null;
  const me = { tgt: 0, att: 0, air: 0, pts: 0, rz: 0 }, tm = { tgt: 0, att: 0, air: 0, pts: 0, rz: 0 };
  let snp = 0, tmSnp = 0;
  for (const l of lines) { const t = teams.get(l.week)?.get(l.team); if (!t) continue; if (l.snp != null && l.tmSnp) { snp += l.snp; tmSnp += l.tmSnp; } if (l.rz != null) { me.rz += l.rz; tm.rz += t.rz; } me.tgt += l.tgt; me.att += l.att; me.air += Math.max(0, l.air); me.pts += Math.max(0, l.pts); tm.tgt += t.tgt; tm.att += t.att; tm.air += t.air; tm.pts += t.pts; }
  const r = (a: number, b: number) => (b > 0 ? a / b : null);
  return { games: lines.length, tgt: me.tgt, att: me.att, tgtShare: r(me.tgt, tm.tgt), attShare: r(me.att, tm.att), oppShare: r(me.tgt + me.att, tm.tgt + tm.att), airShare: tm.air > 0 ? r(me.air, tm.air) : null, ptsShare: r(me.pts, tm.pts), snapShare: r(snp, tmSnp), rzShare: r(me.rz, tm.rz), team: lines[lines.length - 1].team };
}

/** Opportunity share (targets + carries) in his last n games against the games before them. */
export function trendOf(lines: UseLine[], teams: Map<number, Map<string, TeamWeek>>, n = 3) {
  if (lines.length < n + 2) return null;
  const a = shareOf(lines.slice(-n), teams), b = shareOf(lines.slice(0, -n), teams);
  return a?.oppShare != null && b?.oppShare != null ? { recent: a.oppShare, before: b.oppShare, change: a.oppShare - b.oppShare } : null;
}

export const pctTxt = (x: number | null | undefined) => (x == null ? '—' : `${Math.round(x * 100)}%`);

/** Fantasy points each defense has allowed to each position, per game it played (GLDL scoring). */
export function allowedByPos(stats: Map<number, Map<string, Record<string, number>>>, meta: Map<number, Map<string, { team?: string; opp?: string }>>, posOf: (pid: string) => string | undefined, pts: (st: Record<string, number>) => number) {
  const tot = new Map<string, Map<string, number>>(); const games = new Map<string, Set<number>>();
  for (const [week, m] of stats) for (const [pid, st] of m) {
    const pos = posOf(pid); const opp = meta.get(week)?.get(pid)?.opp;
    if (!pos || !SKILL.includes(pos) || !opp || !((st.gp ?? 0) > 0)) continue;
    const t = tot.get(opp) ?? new Map<string, number>(); t.set(pos, (t.get(pos) ?? 0) + pts(st)); tot.set(opp, t);
    games.set(opp, (games.get(opp) ?? new Set()).add(week));
  }
  const avg = new Map<string, Map<string, number>>();
  for (const [d, t] of tot) { const g = games.get(d)!.size; avg.set(d, new Map([...t].map(([p, v]) => [p, v / g]))); }
  /** 1 = gives up the most points to that position (the easiest matchup). */
  const rank = (def: string, pos: string) => { const v = avg.get(def)?.get(pos); if (v == null) return null; return 1 + [...avg.values()].filter((m) => (m.get(pos) ?? -1) > v).length; };
  return { avg, rank, teams: avg.size };
}
