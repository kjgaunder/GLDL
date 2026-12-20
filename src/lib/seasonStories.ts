// Around the League: seven season stories per franchise, computed once from credited lineups (Sleeper weekly
// matchups) and final scores. Regular season only unless stated. Bench points never count in lineup stories.
// Nothing is estimated from team totals: if per-player points are missing for a week, that week is skipped.
import type { Game } from './model';
import type { MoveEvent, WeekRoster } from './moves';

export interface StoryCtx { season: string; games: Game[]; wr: WeekRoster[]; regWeeks: number; pos: (pid: string) => string }
const r2 = (x: number) => Math.round(x * 100) / 100;
const cents = (x: number) => Math.round(x * 100);

export interface Start { pid: string; week: number; pts: number; pos: string }
/** Every credited start for one roster in the regular season (final lineup as Sleeper recorded it). */
export function startsFor(c: StoryCtx, rid: number): Start[] {
  return c.wr.filter((w) => w.season === c.season && w.roster === rid && w.week <= c.regWeeks)
    .flatMap((w) => w.starters.filter((p) => p && p !== '0').map((pid) => ({ pid, week: w.week, pts: w.pp[pid] ?? 0, pos: c.pos(pid) })));
}

// 1. Your Core
export function core(starts: Start[]) {
  const by = new Map<string, { pid: string; pts: number; starts: number; pos: string }>();
  for (const s of starts) { const x = by.get(s.pid) ?? { pid: s.pid, pts: 0, starts: 0, pos: s.pos }; x.pts += s.pts; x.starts++; by.set(s.pid, x); }
  const list = [...by.values()].sort((a, b) => b.pts - a.pts);
  const total = list.reduce((s, x) => s + x.pts, 0);
  const share = (n: number) => (total > 0 ? list.slice(0, n).reduce((s, x) => s + x.pts, 0) / total : null);
  return { list: list.map((x) => ({ ...x, pts: r2(x.pts) })), total: r2(total), top1: share(1), top3: share(3), top5: share(5) };
}

// 2. Dead Weight: raw points per start and position-adjusted (vs other GLDL starters at the position that week)
export function deadWeight(c: StoryCtx, rid: number, minStarts = 4) {
  const all = c.wr.filter((w) => w.season === c.season && w.week <= c.regWeeks);
  const bench = new Map<string, number[]>(); // `${week}|${pos}` -> every GLDL starter score
  for (const w of all) for (const p of w.starters) { if (!p || p === '0') continue; const k = `${w.week}|${c.pos(p)}`; bench.set(k, [...(bench.get(k) ?? []), w.pp[p] ?? 0]); }
  const starts = startsFor(c, rid);
  const by = new Map<string, { pid: string; pos: string; starts: number; pts: number; adj: number; worst: Start | null }>();
  for (const s of starts) {
    const others = (bench.get(`${s.week}|${s.pos}`) ?? []);
    const mean = others.length > 1 ? (others.reduce((a, b) => a + b, 0) - s.pts) / (others.length - 1) : s.pts;
    const x = by.get(s.pid) ?? { pid: s.pid, pos: s.pos, starts: 0, pts: 0, adj: 0, worst: null };
    x.starts++; x.pts += s.pts; x.adj += s.pts - mean; if (!x.worst || s.pts < x.worst.pts) x.worst = s; by.set(s.pid, x);
  }
  const q = [...by.values()].filter((x) => x.starts >= minStarts).map((x) => ({ ...x, pps: x.pts / x.starts, adjPps: x.adj / x.starts }));
  const skill = q.filter((x) => x.pos !== 'K' && x.pos !== 'DEF');
  const lowest = starts.length ? starts.reduce((m, s) => (s.pts < m.pts ? s : m)) : null;
  return { raw: [...skill].sort((a, b) => a.pps - b.pps).slice(0, 4), adjusted: [...q].sort((a, b) => a.adjPps - b.adjPps).filter((x) => x.adjPps < 0).slice(0, 4), lowest };
}

// 3. Weekly MVPs
export function weeklyMvps(c: StoryCtx, rid: number) {
  const weeks = [...new Set(startsFor(c, rid).map((s) => s.week))].sort((a, b) => a - b);
  const starts = startsFor(c, rid);
  const rows = weeks.map((w) => {
    const ws = starts.filter((s) => s.week === w); const top = Math.max(...ws.map((s) => s.pts));
    const g = c.games.find((x) => x.season === c.season && x.weeks.length === 1 && x.weeks[0] === w && (x.a.rosterId === rid || x.b.rosterId === rid));
    const me = g ? (g.a.rosterId === rid ? g.a : g.b) : null, op = g ? (me === g.a ? g.b : g.a) : null;
    return { week: w, leaders: ws.filter((s) => cents(s.pts) === cents(top)).map((s) => s.pid), pts: top, result: me && op ? (cents(me.points) > cents(op.points) ? 'W' : cents(me.points) < cents(op.points) ? 'L' : 'T') : null, gameId: g?.id };
  });
  const count = new Map<string, number>(); for (const r of rows) for (const p of r.leaders) count.set(p, (count.get(p) ?? 0) + 1);
  const most = [...count.entries()].sort((a, b) => b[1] - a[1])[0];
  let best = { pid: '', n: 0 }, run = { pid: '', n: 0 };
  for (const r of rows) { const p = r.leaders[0]; run = p === run.pid ? { pid: p, n: run.n + 1 } : { pid: p, n: 1 }; if (run.n > best.n) best = run; }
  const mostRec = most ? rows.filter((r) => r.leaders.includes(most[0])).reduce((a, r) => { if (r.result) a[r.result === 'W' ? 0 : r.result === 'L' ? 1 : 2]++; return a; }, [0, 0, 0]) : null;
  const high = rows.length ? rows.reduce((m, r) => (r.pts > m.pts ? r : m)) : null;
  return { rows, most: most ? { pid: most[0], weeks: most[1], record: mostRec } : null, streak: best.n > 1 ? best : null, high };
}
/** The league's top starter each week, with who started him. */
export function leagueMvps(c: StoryCtx) {
  const weeks = [...new Set(c.wr.filter((w) => w.season === c.season && w.week <= c.regWeeks).map((w) => w.week))].sort((a, b) => a - b);
  return weeks.map((wk) => {
    let best: { pid: string; rid: number; pts: number } | null = null;
    for (const w of c.wr) if (w.season === c.season && w.week === wk) for (const p of w.starters) { const v = w.pp[p] ?? 0; if (p && p !== '0' && (!best || v > best.pts)) best = { pid: p, rid: w.roster, pts: v }; }
    return { week: wk, ...best! };
  }).filter((x) => x.pid);
}

// 4. Down to the Wire: |margin| strictly under the limit, final one-week regular-season games
export function closeGames(c: StoryCtx, limit = 10) {
  return c.games.filter((g) => g.season === c.season && g.type === 'regular' && g.final && g.weeks.length === 1 && Math.abs(cents(g.a.points) - cents(g.b.points)) < limit * 100)
    .map((g) => ({ g, margin: Math.abs(cents(g.a.points) - cents(g.b.points)) / 100 })).sort((a, b) => a.margin - b.margin);
}
export function closeRecord(close: ReturnType<typeof closeGames>, rid: number) {
  const mine = close.filter((x) => x.g.a.rosterId === rid || x.g.b.rosterId === rid);
  const res = mine.map((x) => { const me = x.g.a.rosterId === rid ? x.g.a : x.g.b, op = me === x.g.a ? x.g.b : x.g.a; return { ...x, r: cents(me.points) > cents(op.points) ? 'W' : cents(me.points) < cents(op.points) ? 'L' : 'T' }; });
  return { w: res.filter((x) => x.r === 'W').length, l: res.filter((x) => x.r === 'L').length, t: res.filter((x) => x.r === 'T').length, games: res,
    closestWin: res.filter((x) => x.r === 'W').sort((a, b) => a.margin - b.margin)[0] ?? null, toughestLoss: res.filter((x) => x.r === 'L').sort((a, b) => a.margin - b.margin)[0] ?? null };
}

// 5–6. Draft classes graded on production: full GLDL points (any team, bench included) vs what earlier GLDL picks
// in the same range produced through the same week. Thin history falls back to draft order vs scoring finish.
export interface PickGrade { e: MoveEvent; pid: string; pickNo: number; round: number; slot: number; to: number; pts: number; ppg: number; best: number; startsFor: number; deliveredFor: number; expected: number | null; surplus: number | null; finish: number }
export function draftClass(c: StoryCtx, events: MoveEvent[], thruWeek: number) {
  const ptsOf = (pid: string, season: string, wk: number) => {
    const seen = new Map<number, number>();
    for (const w of c.wr) if (w.season === season && w.week <= Math.min(wk, c.regWeeks) && w.players.includes(pid) && !seen.has(w.week)) seen.set(w.week, w.pp[pid] ?? 0);
    return [...seen.values()];
  };
  const drafts = events.filter((e) => e.kind === 'draft' && e.draft);
  const picks = drafts.filter((e) => e.season === c.season);
  const earlier = drafts.filter((e) => e.season < c.season);
  const earlierPts = earlier.map((e) => ({ n: e.draft!.pickNo, pts: ptsOf(e.legs[0].asset.slice(7), e.season, thruWeek).reduce((a, b) => a + b, 0) }));
  const seasonsBack = new Set(earlier.map((e) => e.season)).size;
  const rows: PickGrade[] = picks.map((e) => {
    const pid = e.legs[0].asset.slice(7), wk = ptsOf(pid, c.season, thruWeek), to = e.legs[0].to!;
    const own = c.wr.filter((w) => w.season === c.season && w.roster === to && w.week <= Math.min(thruWeek, c.regWeeks) && w.starters.includes(pid));
    const near = earlierPts.filter((x) => Math.abs(x.n - e.draft!.pickNo) <= 3);
    const expected = seasonsBack >= 2 && near.length >= 3 ? near.reduce((a, x) => a + x.pts, 0) / near.length : null;
    const pts = wk.reduce((a, b) => a + b, 0);
    return { e, pid, pickNo: e.draft!.pickNo, round: e.draft!.round, slot: e.draft!.slot, to, pts: r2(pts), ppg: wk.length ? pts / wk.length : 0, best: wk.length ? Math.max(...wk) : 0, startsFor: own.length, deliveredFor: r2(own.reduce((a, w) => a + (w.pp[pid] ?? 0), 0)), expected: expected == null ? null : r2(expected), surplus: expected == null ? null : r2(pts - expected), finish: 0 };
  });
  [...rows].sort((a, b) => b.pts - a.pts).forEach((r, i) => { r.finish = i + 1; });
  if (rows.length && rows.every((r) => r.surplus == null)) for (const r of rows) r.surplus = r.pickNo - r.finish; // fallback: places gained vs draft order
  return { rows, basis: rows.some((r) => r.expected != null) ? 'expected' as const : 'order' as const, seasonsBack };
}
const GRADES: [number, string][] = [[1.5, 'A+'], [1.0, 'A'], [0.6, 'A−'], [0.3, 'B+'], [0.1, 'B'], [-0.1, 'B−'], [-0.3, 'C+'], [-0.6, 'C'], [-1.0, 'C−'], [-1.5, 'D'], [-99, 'F']];
/** Team grades from average surplus per pick, scaled by the spread across teams (no forced F). Minimum three picks. */
export function gradeClasses(rows: PickGrade[], minPicks = 3) {
  const by = new Map<number, PickGrade[]>(); for (const r of rows) by.set(r.to, [...(by.get(r.to) ?? []), r]);
  const avg = [...by.entries()].map(([rid, l]) => ({ rid, picks: l, total: l.reduce((a, r) => a + (r.surplus ?? 0), 0), avg: l.reduce((a, r) => a + (r.surplus ?? 0), 0) / l.length }));
  const graded = avg.filter((x) => x.picks.length >= minPicks);
  const mean = graded.reduce((a, x) => a + x.avg, 0) / Math.max(1, graded.length);
  const sd = Math.sqrt(graded.reduce((a, x) => a + (x.avg - mean) ** 2, 0) / Math.max(1, graded.length)) || 1;
  return avg.map((x) => ({ ...x, grade: x.picks.length >= minPicks ? GRADES.find(([z]) => (x.avg - mean) / sd >= z)![1] : null, rank: 0 }))
    .sort((a, b) => b.avg - a.avg).map((x, i) => ({ ...x, rank: i + 1 }));
}

// 7. Dynasty Outlook (current season only: it needs today's roster, ages and values)
export type Window = 'Win Now' | 'Built to Last' | 'On the Rise' | 'Retool' | 'Rebuild';
export function windowLabel(winRank: number, longRank: number, coreAge: number | null, teams = 10): Window {
  const top = Math.ceil(teams * 0.3), mid = Math.ceil(teams * 0.6);
  if (winRank <= top && longRank <= top && (coreAge ?? 27) <= 26.5) return 'Built to Last';
  if (winRank <= top) return 'Win Now';
  if (longRank <= top) return 'On the Rise';
  if (winRank > mid && longRank > mid) return 'Rebuild';
  return 'Retool';
}
/** Starts-weighted average age of offensive starters (no K or DEF). */
export function coreAge(starts: Start[], age: (pid: string) => number | undefined) {
  const s = starts.filter((x) => x.pos !== 'K' && x.pos !== 'DEF' && age(x.pid) != null);
  return s.length ? s.reduce((a, x) => a + age(x.pid)!, 0) / s.length : null;
}
