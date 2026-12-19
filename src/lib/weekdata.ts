// Per-week player context: projections, opponents, live projected finals, and weekly superlatives.
import type { SMatchup, SPlayer, SStatLine } from './sleeper';
import { optimalLineup } from './analytics';
import { playerName, playerPositions } from './allData';
import { indexLines } from './scoring';
import type { SeasonData } from './model';
import { ymdET } from './time';

export type LineIndex = Map<string, { pts: number; line: SStatLine }>;
export const lineIndex = indexLines;

/** Actual points so far plus projections for starters who haven't played yet this week. */
export function teamProjection(m: SMatchup | undefined, proj: LineIndex | undefined, live: boolean, upcoming: boolean) {
  if (!m) return { actual: 0, projected: 0 };
  const actual = m.custom_points ?? m.points ?? 0;
  if (!proj) return { actual, projected: upcoming ? 0 : actual };
  const today = ymdET(new Date());
  let projected = 0;
  (m.starters ?? []).forEach((pid, i) => {
    if (!pid || pid === '0') return;
    const sp = m.starters_points?.[i] ?? m.players_points?.[pid] ?? 0;
    const p = proj.get(pid);
    if (upcoming) { projected += p?.pts ?? 0; return; }
    if (!live) { projected += sp; return; }
    const date = p?.line.date;
    const notYet = date ? date > today || (date === today && sp === 0) : sp === 0 && !!p;
    projected += notYet ? p?.pts ?? 0 : sp;
  });
  return { actual, projected: Math.round(projected * 100) / 100 };
}

export interface Superlative { key: string; title: string; who: string[]; text: string; value: string; rosterId?: number; matchupId?: number | null }

/** Weekly awards from final Sleeper player scores. */
export function weeklySuperlatives(season: SeasonData, matchups: SMatchup[], players: Record<string, SPlayer> | undefined): Superlative[] {
  if (!matchups.length || !matchups.some((m) => m.players_points)) return [];
  const team = (rid: number) => season.teams.find((t) => t.rosterId === rid);
  const nm = (pid: string) => playerName(players, pid);
  const slots = season.league.roster_positions;
  const out: Superlative[] = [];
  type Row = { m: SMatchup; opt: number; act: number; bench: { pid: string; pts: number }[]; starters: { pid: string; pts: number; pos: string[] }[] };
  const rows: Row[] = matchups.filter((m) => m.players?.length).map((m) => {
    const starters = (m.starters ?? []).map((pid, i) => ({ pid, pts: m.starters_points?.[i] ?? m.players_points?.[pid] ?? 0, pos: playerPositions(players, pid) })).filter((s) => s.pid && s.pid !== '0');
    const benchIds = (m.players ?? []).filter((p) => !(m.starters ?? []).includes(p));
    const bench = benchIds.map((pid) => ({ pid, pts: m.players_points?.[pid] ?? 0 }));
    const opt = players ? optimalLineup((m.players ?? []).map((id) => ({ id, positions: playerPositions(players, id), points: m.players_points?.[id] ?? 0 })), slots).total : 0;
    return { m, opt, act: m.custom_points ?? m.points ?? 0, bench, starters };
  });
  const allStarters = rows.flatMap((r) => r.starters.map((s) => ({ ...s, r })));
  const top = [...allStarters].sort((a, b) => b.pts - a.pts)[0];
  if (top) { const t = team(top.r.m.roster_id); out.push({ key: 'top', title: 'Player of the week', who: t?.people ?? [], text: `${nm(top.pid)} put up ${top.pts.toFixed(2)} for ${t?.teamName ?? 'his team'}.`, value: top.pts.toFixed(2), rosterId: top.r.m.roster_id, matchupId: top.r.m.matchup_id }); }
  if (players) {
    const worst = [...rows].sort((a, b) => (b.opt - b.act) - (a.opt - a.act))[0];
    if (worst && worst.opt - worst.act > 0.5) {
      const t = team(worst.m.roster_id);
      const bestBench = [...worst.bench].sort((a, b) => b.pts - a.pts)[0];
      out.push({ key: 'bench', title: 'Worst sit/start', who: t?.people ?? [], text: `Left ${(worst.opt - worst.act).toFixed(2)} points on the bench${bestBench ? `, led by ${nm(bestBench.pid)} (${bestBench.pts.toFixed(2)})` : ''}.`, value: `−${(worst.opt - worst.act).toFixed(2)}`, rosterId: worst.m.roster_id, matchupId: worst.m.matchup_id });
    }
    const perfect = rows.filter((r) => r.opt > 0 && r.opt - r.act < 0.01);
    if (perfect.length) out.push({ key: 'perfect', title: 'Perfect lineup', who: perfect.flatMap((r) => team(r.m.roster_id)?.people ?? []), text: perfect.length === 1 ? 'Started the best possible lineup. Every call was right.' : `${perfect.length} managers started their best possible lineup.`, value: '100%' });
  }
  const benchAll = rows.flatMap((r) => r.bench.map((b) => ({ ...b, r })));
  const bm = [...benchAll].sort((a, b) => b.pts - a.pts)[0];
  if (bm && bm.pts > 0) { const t = team(bm.r.m.roster_id); out.push({ key: 'benchmvp', title: 'Bench MVP', who: t?.people ?? [], text: `${nm(bm.pid)} scored ${bm.pts.toFixed(2)} on the bench.`, value: bm.pts.toFixed(2), rosterId: bm.r.m.roster_id, matchupId: bm.r.m.matchup_id }); }
  const skill = allStarters.filter((s) => s.pos.some((p) => ['QB', 'RB', 'WR', 'TE'].includes(p)));
  const dud = [...skill].sort((a, b) => a.pts - b.pts)[0];
  if (dud) { const t = team(dud.r.m.roster_id); out.push({ key: 'dud', title: 'Biggest dud', who: t?.people ?? [], text: `${nm(dud.pid)} started and scored ${dud.pts.toFixed(2)}.`, value: dud.pts.toFixed(2), rosterId: dud.r.m.roster_id, matchupId: dud.r.m.matchup_id }); }
  return out;
}
