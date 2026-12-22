import { dp, pairDecimals } from './format';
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
// projected is null when there is nothing to project from (no lineup yet, or no projection for any starter
// still to play), so pages show "—" instead of a made-up 0 or a 50/50 win chance.
export function teamProjection(m: SMatchup | undefined, proj: LineIndex | undefined, live: boolean, upcoming: boolean): { actual: number; projected: number | null } {
  if (!m) return { actual: 0, projected: null };
  const actual = m.custom_points ?? m.points ?? 0;
  const starters = (m.starters ?? []).filter((pid) => pid && pid !== '0');
  if (!proj) return { actual, projected: upcoming || !starters.length ? null : actual };
  if (!starters.length) return { actual, projected: null };
  if (upcoming && !starters.some((pid) => proj.has(pid))) return { actual, projected: null };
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

export interface Runner { rank: number; who: string[]; value: string; note?: string; matchupId?: number | null }
export interface Superlative { key: string; title: string; who: string[]; text: string; value: string; rosterId?: number; matchupId?: number | null; how?: string; /** 2nd and 3rd place */ runners?: Runner[] }

/** How each weekly award is decided, shown next to it. */
export const AWARD_HOW: Record<string, string> = {
  high: 'Highest team score of the week.',
  low: 'Lowest team score of the week.',
  top: 'Highest-scoring player in a starting lineup.',
  bench: 'Biggest gap between the best legal lineup and the lineup actually started.',
  perfect: 'Started the best legal lineup possible from the roster that week.',
  benchmvp: 'Most points by a player who sat on the bench.',
  dud: 'Lowest score by a started QB, RB, WR or TE.',
  close: 'Smallest winning margin of the week.',
  blowout: 'Largest winning margin of the week.',
  lucky: 'Won while scoring below the league’s median for the week.',
  unlucky: 'Lost while scoring above the league’s median for the week.',
};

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
  // team-level awards from the pairings
  const byMid = new Map<number, Row[]>();
  for (const r of rows) if (r.m.matchup_id != null) byMid.set(r.m.matchup_id, [...(byMid.get(r.m.matchup_id) ?? []), r]);
  const pairs = [...byMid.values()].filter((p) => p.length === 2).map(([x, y]) => (x.act >= y.act ? { w: x, l: y } : { w: y, l: x }));
  const scores = rows.map((r) => r.act).sort((a, b) => a - b);
  const median = scores.length ? (scores[Math.floor((scores.length - 1) / 2)] + scores[Math.ceil((scores.length - 1) / 2)]) / 2 : 0;
  const hi = [...rows].sort((a, b) => b.act - a.act)[0], lo = [...rows].sort((a, b) => a.act - b.act)[0];
  if (hi) { const t = team(hi.m.roster_id); out.push({ key: 'high', title: 'High score', who: t?.people ?? [], text: `${t?.teamName ?? 'Top team'} led the league.`, value: hi.act.toFixed(dp()), rosterId: hi.m.roster_id, matchupId: hi.m.matchup_id }); }
  if (lo && lo !== hi) { const t = team(lo.m.roster_id); out.push({ key: 'low', title: 'Low score', who: t?.people ?? [], text: `${t?.teamName ?? 'This team'} had the quietest week.`, value: lo.act.toFixed(dp()), rosterId: lo.m.roster_id, matchupId: lo.m.matchup_id }); }
  const decided = pairs.filter((p) => Math.round(p.w.act * 100) !== Math.round(p.l.act * 100));
  const close = [...decided].sort((a, b) => (a.w.act - a.l.act) - (b.w.act - b.l.act))[0];
  if (close) { const t = team(close.w.m.roster_id), o = team(close.l.m.roster_id); out.push({ key: 'close', title: 'Closest win', who: t?.people ?? [], text: `Beat ${o?.teamName ?? 'their opponent'} ${close.w.act.toFixed(dp())}–${close.l.act.toFixed(dp())}.`, value: `+${(close.w.act - close.l.act).toFixed(dp())}`, rosterId: close.w.m.roster_id, matchupId: close.w.m.matchup_id }); }
  const blow = [...decided].sort((a, b) => (b.w.act - b.l.act) - (a.w.act - a.l.act))[0];
  if (blow && blow !== close) { const t = team(blow.w.m.roster_id), o = team(blow.l.m.roster_id); out.push({ key: 'blowout', title: 'Biggest blowout', who: t?.people ?? [], text: `Beat ${o?.teamName ?? 'their opponent'} ${blow.w.act.toFixed(dp())}–${blow.l.act.toFixed(dp())}.`, value: `+${(blow.w.act - blow.l.act).toFixed(dp())}`, rosterId: blow.w.m.roster_id, matchupId: blow.w.m.matchup_id }); }
  const lucky = decided.filter((p) => p.w.act < median).sort((a, b) => a.w.act - b.w.act)[0];
  if (lucky) { const t = team(lucky.w.m.roster_id); out.push({ key: 'lucky', title: 'Luckiest win', who: t?.people ?? [], text: `Won with ${lucky.w.act.toFixed(dp())}, below the ${median.toFixed(dp())} median.`, value: lucky.w.act.toFixed(dp()), rosterId: lucky.w.m.roster_id, matchupId: lucky.w.m.matchup_id }); }
  const unlucky = decided.filter((p) => p.l.act > median).sort((a, b) => b.l.act - a.l.act)[0];
  if (unlucky) { const t = team(unlucky.l.m.roster_id); out.push({ key: 'unlucky', title: 'Toughest loss', who: t?.people ?? [], text: `Lost with ${unlucky.l.act.toFixed(dp())}, above the ${median.toFixed(dp())} median.`, value: unlucky.l.act.toFixed(dp()), rosterId: unlucky.l.m.roster_id, matchupId: unlucky.l.m.matchup_id }); }
  const top = [...allStarters].sort((a, b) => b.pts - a.pts)[0];
  if (top) { const t = team(top.r.m.roster_id); out.push({ key: 'top', title: 'Player of the week', who: t?.people ?? [], text: `${nm(top.pid)} put up ${top.pts.toFixed(dp())} for ${t?.teamName ?? 'his team'}.`, value: top.pts.toFixed(dp()), rosterId: top.r.m.roster_id, matchupId: top.r.m.matchup_id }); }
  if (players) {
    const worst = [...rows].sort((a, b) => (b.opt - b.act) - (a.opt - a.act))[0];
    if (worst && worst.opt - worst.act > 0.5) {
      const t = team(worst.m.roster_id);
      const bestBench = [...worst.bench].sort((a, b) => b.pts - a.pts)[0];
      out.push({ key: 'bench', title: 'Worst sit/start', who: t?.people ?? [], text: `Left ${(worst.opt - worst.act).toFixed(dp())} points on the bench${bestBench ? `, led by ${nm(bestBench.pid)} (${bestBench.pts.toFixed(dp())})` : ''}.`, value: `−${(worst.opt - worst.act).toFixed(dp())}`, rosterId: worst.m.roster_id, matchupId: worst.m.matchup_id });
    }
    const perfect = rows.filter((r) => r.opt > 0 && r.opt - r.act < 0.01);
    if (perfect.length) out.push({ key: 'perfect', title: 'Perfect lineup', who: perfect.flatMap((r) => team(r.m.roster_id)?.people ?? []), text: perfect.length === 1 ? 'Started the best possible lineup. Every call was right.' : `${perfect.length} managers started their best possible lineup.`, value: '100%' });
  }
  const benchAll = rows.flatMap((r) => r.bench.map((b) => ({ ...b, r })));
  const bm = [...benchAll].sort((a, b) => b.pts - a.pts)[0];
  if (bm && bm.pts > 0) { const t = team(bm.r.m.roster_id); out.push({ key: 'benchmvp', title: 'Bench MVP', who: t?.people ?? [], text: `${nm(bm.pid)} scored ${bm.pts.toFixed(dp())} on the bench.`, value: bm.pts.toFixed(dp()), rosterId: bm.r.m.roster_id, matchupId: bm.r.m.matchup_id }); }
  const skill = allStarters.filter((s) => s.pos.some((p) => ['QB', 'RB', 'WR', 'TE'].includes(p)));
  const dud = [...skill].sort((a, b) => a.pts - b.pts)[0];
  if (dud) { const t = team(dud.r.m.roster_id); out.push({ key: 'dud', title: 'Biggest dud', who: t?.people ?? [], text: `${nm(dud.pid)} started and scored ${dud.pts.toFixed(dp())}.`, value: dud.pts.toFixed(dp()), rosterId: dud.r.m.roster_id, matchupId: dud.r.m.matchup_id }); }
  // 2nd and 3rd place for each award (Perfect lineup is a yes/no, so it has none). A number gets one more decimal
  // only when it would otherwise look the same as the place above it.
  const fmtNext = (vals: number[]) => vals.map((v, i) => v.toFixed(Math.max(dp(), i ? pairDecimals(v, vals[i - 1]) : 0, i < vals.length - 1 ? pairDecimals(v, vals[i + 1]) : 0)));
  const people = (rid: number) => team(rid)?.people ?? [];
  const more: Record<string, Runner[]> = {}; const leadVal: Record<string, string> = {};
  const take = <T,>(key: string, sorted: T[], val: (x: T) => number, who: (x: T) => number, note?: (x: T) => string | undefined, sign = '', mid?: (x: T) => number | null | undefined) => {
    const top3 = sorted.slice(0, 3); const f = fmtNext(top3.map(val));
    if (top3.length) leadVal[key] = sign + f[0];
    const v = top3.map(val); const rk: number[] = []; v.forEach((x, i) => rk.push(i && Math.abs(x - v[i - 1]) < 0.005 ? rk[i - 1] : i + 1));
    more[key] = top3.slice(1).map((x, i) => ({ rank: rk[i + 1], who: people(who(x)), value: sign + f[i + 1], note: note?.(x), matchupId: mid?.(x) }));
  };
  const byAct = [...rows].sort((a, b) => b.act - a.act);
  take('high', byAct, (r) => r.act, (r) => r.m.roster_id, undefined, '', (r) => r.m.matchup_id);
  take('low', [...byAct].reverse(), (r) => r.act, (r) => r.m.roster_id, undefined, '', (r) => r.m.matchup_id);
  const gap = (p: { w: Row; l: Row }) => p.w.act - p.l.act;
  take('close', [...decided].sort((a, b) => gap(a) - gap(b)), gap, (p) => p.w.m.roster_id, (p) => `vs ${team(p.l.m.roster_id)?.teamName ?? 'opponent'}`, '+', (p) => p.w.m.matchup_id);
  take('blowout', [...decided].sort((a, b) => gap(b) - gap(a)), gap, (p) => p.w.m.roster_id, (p) => `vs ${team(p.l.m.roster_id)?.teamName ?? 'opponent'}`, '+', (p) => p.w.m.matchup_id);
  take('lucky', decided.filter((p) => p.w.act < median).sort((a, b) => a.w.act - b.w.act), (p) => p.w.act, (p) => p.w.m.roster_id, undefined, '', (p) => p.w.m.matchup_id);
  take('unlucky', decided.filter((p) => p.l.act > median).sort((a, b) => b.l.act - a.l.act), (p) => p.l.act, (p) => p.l.m.roster_id, undefined, '', (p) => p.l.m.matchup_id);
  take('top', [...allStarters].sort((a, b) => b.pts - a.pts), (x) => x.pts, (x) => x.r.m.roster_id, (x) => nm(x.pid), '', (x) => x.r.m.matchup_id);
  if (players) take('bench', [...rows].filter((r) => r.opt - r.act > 0.5).sort((a, b) => (b.opt - b.act) - (a.opt - a.act)), (r) => r.opt - r.act, (r) => r.m.roster_id, undefined, '−', (r) => r.m.matchup_id);
  take('benchmvp', [...benchAll].filter((b) => b.pts > 0).sort((a, b) => b.pts - a.pts), (x) => x.pts, (x) => x.r.m.roster_id, (x) => nm(x.pid), '', (x) => x.r.m.matchup_id);
  take('dud', [...skill].sort((a, b) => a.pts - b.pts), (x) => x.pts, (x) => x.r.m.roster_id, (x) => nm(x.pid), '', (x) => x.r.m.matchup_id);
  return out.map((a) => ({ ...a, value: leadVal[a.key] ?? a.value, how: AWARD_HOW[a.key], runners: more[a.key]?.length ? more[a.key] : undefined }));
}
