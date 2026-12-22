// Roster churn: how often each manager changes the roster, and whether the changes paid off.
import type { MoveEvent, WeekRoster } from './moves';
import type { Stint } from './stints';

export interface ChurnStats {
  adds: number; drops: number; trades: number; unique: number; tenureAvg: number | null; tenureMed: number | null;
  longest: Stint | null; shortest: Stint | null; multi: string[]; openKept: number | null; prevKept: number | null; replaced: number | null;
  becameStarters: number; neverStarted: number; acqs: number; perAcq: number | null; weeksToRelease: number | null; flipped: number; replacementPts: number; earlyCuts: { s: Stint; later: number }[]; seasons: number;
}
const median = (xs: number[]) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const ratio = (a: string[], b: string[]) => (b.length ? a.filter((x) => b.includes(x)).length / b.length : null);

/** `mine(season, roster)` says whether a roster belongs to the manager in that season; `season` null = all time. */
export function churn(season: string | null, mine: (s: string, r: number) => boolean, events: MoveEvent[], wr: WeekRoster[], stints: Stint[]): ChurnStats {
  const inS = (s: string) => !season || s === season;
  const evs = events.filter((e) => inS(e.season) && e.legs.some((l) => (l.from != null && mine(e.season, l.from)) || (l.to != null && mine(e.season, l.to))));
  const pl = (e: MoveEvent) => e.legs.filter((l) => l.asset.startsWith('player:'));
  const adds = evs.flatMap((e) => (e.kind === 'waiver' || e.kind === 'free_agent' ? pl(e).filter((l) => l.to != null && mine(e.season, l.to)) : [])).length;
  const drops = evs.flatMap((e) => pl(e).filter((l) => l.to == null && l.from != null && mine(e.season, l.from))).length;
  const trades = evs.filter((e) => e.kind === 'trade').length;
  const myWr = wr.filter((w) => inS(w.season) && mine(w.season, w.roster));
  const unique = new Set(myWr.flatMap((w) => w.players)).size;
  const st = stints.filter((s) => mine(s.from.season, s.roster) && (inS(s.from.season) || inS(s.to.season)));
  const closed = st.filter((s) => !s.current);
  const lens = closed.map((s) => s.weeks);
  const all = stints.filter((s) => mine(s.from.season, s.roster));
  const cnt = new Map<string, number>(); for (const s of all) cnt.set(s.pid, (cnt.get(s.pid) ?? 0) + 1);
  const seasonsIn = [...new Set(myWr.map((w) => w.season))].sort();
  const rets = seasonsIn.map((s) => {
    const ws = myWr.filter((w) => w.season === s).sort((a, b) => a.week - b.week);
    const open = ws[0]?.players ?? [], fin = ws[ws.length - 1]?.players ?? [];
    const prevS = String(Number(s) - 1);
    const prev = wr.filter((w) => w.season === prevS && mine(prevS, w.roster)).sort((a, b) => b.week - a.week)[0]?.players ?? [];
    return { open: ratio(fin, open), prev: prev.length ? ratio(open, prev) : null, repl: fin.length ? 1 - (ratio(open, fin) ?? 0) : null };
  });
  const avgOf = (xs: (number | null)[]) => { const v = xs.filter((x): x is number => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const acq = st.filter((s) => s.acq && (s.acq.kind === 'waiver' || s.acq.kind === 'free_agent' || s.acq.kind === 'trade') && inS(s.acq.season));
  const released = acq.filter((s) => s.left && s.left.kind !== 'trade');
  const earlyCuts = released.map((s) => ({ s, later: stints.filter((x) => x.pid === s.pid && x.roster !== s.roster && (x.from.season > s.to.season || (x.from.season === s.to.season && x.from.week > s.to.week))).reduce((t, x) => t + x.startPts, 0) })).filter((x) => x.later > Math.max(30, x.s.startPts * 2)).sort((a, b) => b.later - a.later);
  const longest = [...st].sort((a, b) => b.weeks - a.weeks)[0] ?? null;
  const shortest = [...closed].sort((a, b) => a.weeks - b.weeks)[0] ?? null;
  return {
    adds, drops, trades, unique, tenureAvg: lens.length ? lens.reduce((a, b) => a + b, 0) / lens.length : null, tenureMed: median(lens), longest, shortest, multi: [...cnt].filter(([, n]) => n > 1).map(([p]) => p),
    openKept: avgOf(rets.map((r) => r.open)), prevKept: avgOf(rets.map((r) => r.prev)), replaced: avgOf(rets.map((r) => r.repl)),
    becameStarters: acq.filter((s) => s.starts > 0).length, neverStarted: acq.filter((s) => s.starts === 0 && !s.current).length, acqs: acq.length, perAcq: acq.length ? acq.reduce((t, s) => t + s.startPts, 0) / acq.length : null,
    weeksToRelease: released.length ? released.reduce((t, s) => t + s.weeks, 0) / released.length : null, flipped: acq.filter((s) => s.left?.kind === 'trade' && s.weeks <= 2).length,
    replacementPts: acq.filter((s) => s.acq!.kind !== 'trade').reduce((t, s) => t + s.startPts, 0), earlyCuts, seasons: Math.max(1, seasonsIn.length),
  };
}

export const STYLES = ['Active trader', 'Waiver specialist', 'Constant tinkerer', 'Patient builder', 'Long-term holder', 'Aggressive rebuilder', 'Roster recycler', 'Short-term opportunist'] as const;
export type Style = (typeof STYLES)[number];
/** League-relative styles: each manager is compared with the others on per-season rates. Up to two per manager. */
export function styles(rows: { who: string; c: ChurnStats }[]): Map<string, { style: Style; why: string }[]> {
  const m = (f: (c: ChurnStats) => number | null) => { const v = rows.map((r) => ({ who: r.who, x: f(r.c) })).filter((r) => r.x != null) as { who: string; x: number }[]; v.sort((a, b) => b.x - a.x); return (who: string) => { const i = v.findIndex((r) => r.who === who); return i < 0 ? null : { top: i < Math.max(1, Math.round(v.length * 0.3)), bottom: i >= v.length - Math.max(1, Math.round(v.length * 0.3)), x: v[i].x }; }; };
  const tr = m((c) => c.trades / c.seasons), ad = m((c) => c.adds / c.seasons), ten = m((c) => c.tenureAvg), ret = m((c) => c.openKept), rec = m((c) => c.multi.length), quick = m((c) => (c.weeksToRelease == null ? null : -c.weeksToRelease)), fa = m((c) => c.replacementPts / c.seasons);
  const out = new Map<string, { style: Style; why: string }[]>();
  const f1 = (x: number) => x.toFixed(1);
  for (const { who } of rows) {
    const l: { style: Style; why: string }[] = [];
    const T = tr(who), A = ad(who), N = ten(who), R = ret(who), C = rec(who), Q = quick(who), F = fa(who);
    if (T?.top && T.x > 0) l.push({ style: 'Active trader', why: `${f1(T.x)} trades a season, among the most in the league` });
    if (A?.top && A.x > 0 && F?.top && F.x > 0) l.push({ style: 'Waiver specialist', why: `${f1(A.x)} pickups a season and lots of points from them` });
    else if (A?.top && A.x > 0) l.push({ style: 'Constant tinkerer', why: `${f1(A.x)} pickups a season` });
    if (A?.bottom && R && !R.bottom) l.push({ style: 'Patient builder', why: 'few pickups and most of the opening roster kept' });
    if (N?.top && N.x > 0) l.push({ style: 'Long-term holder', why: `players stay ${f1(N.x)} weeks on average` });
    if (T && !T.bottom && R?.bottom) l.push({ style: 'Aggressive rebuilder', why: 'trades often and keeps little of the opening roster' });
    if (C?.top && C.x >= 2) l.push({ style: 'Roster recycler', why: `${C.x} players brought back more than once` });
    if (Q?.top && Q.x < 0) l.push({ style: 'Short-term opportunist', why: `released players last ${f1(-Q.x)} weeks on average` });
    out.set(who, l.slice(0, 2));
  }
  return out;
}
