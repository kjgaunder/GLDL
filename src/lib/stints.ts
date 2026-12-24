// Ownership stints: each unbroken spell a player spent on one GLDL roster, from the weekly lineups, joined
// to the move that brought him there and the move that took him away. Shared by Roster Churn, the
// Revolving Door and the Stash tracker.
import type { MoveEvent, WeekRoster } from './moves';

export interface WeekRef { season: string; week: number }
export interface Stint {
  pid: string; roster: number; from: WeekRef; to: WeekRef; weeks: number; starts: number; startPts: number; benchPts: number;
  firstStart: WeekRef | null; /** weeks on the roster before the first start (all weeks if none yet) */ wait: number; startList: { season: string; week: number; pts: number }[]; acq: MoveEvent | null; left: MoveEvent | null; current: boolean;
}
const key = (r: WeekRef) => `${r.season}:${String(r.week).padStart(2, '0')}`;
const le = (e: MoveEvent, r: WeekRef) => e.season < r.season || (e.season === r.season && e.leg <= r.week);
const ge = (e: MoveEvent, r: WeekRef) => e.season > r.season || (e.season === r.season && e.leg >= r.week);

export function buildStints(wr: WeekRoster[], events: MoveEvent[]): Stint[] {
  const timeline = [...new Set(wr.map((w) => key({ season: w.season, week: w.week })))].sort();
  const pos = new Map(timeline.map((k, i) => [k, i]));
  const last = timeline.length - 1;
  // pid|roster -> sorted week indexes
  const at = new Map<string, number[]>();
  const byWk = new Map<string, WeekRoster>();
  for (const w of wr) {
    byWk.set(`${w.roster}|${key(w)}`, w);
    for (const p of w.players) { if (!p || p === '0') continue; const k = `${p}|${w.roster}`; (at.get(k) ?? at.set(k, []).get(k)!).push(pos.get(key(w))!); }
  }
  const evBy = new Map<string, MoveEvent[]>();
  for (const e of events) for (const l of e.legs) if (l.asset.startsWith('player:')) { const p = l.asset.slice(7); (evBy.get(p) ?? evBy.set(p, []).get(p)!).push(e); }
  for (const v of evBy.values()) v.sort((a, b) => a.season.localeCompare(b.season) || a.leg - b.leg || a.ts - b.ts);
  const ref = (i: number): WeekRef => { const [s, w] = timeline[i].split(':'); return { season: s, week: Number(w) }; };
  const out: Stint[] = [];
  for (const [k, idxs] of at) {
    const [pid, r] = k.split('|'); const roster = Number(r);
    idxs.sort((a, b) => a - b);
    const runs: number[][] = [];
    for (const i of idxs) { const cur = runs[runs.length - 1]; if (cur && i === cur[cur.length - 1] + 1) cur.push(i); else runs.push([i]); }
    const evs = evBy.get(pid) ?? [];
    for (const run of runs) {
      const from = ref(run[0]), to = ref(run[run.length - 1]);
      const acq = [...evs].reverse().find((e) => le(e, from) && e.legs.some((l) => l.asset === `player:${pid}` && l.to === roster)) ?? null;
      const after = run[run.length - 1] < last ? ref(run[run.length - 1] + 1) : null;
      const left = after ? evs.find((e) => ge(e, { season: to.season, week: to.week }) && e.legs.some((l) => l.asset === `player:${pid}` && l.from === roster)) ?? null : null;
      let starts = 0, startPts = 0, benchPts = 0, wait = 0; let firstStart: WeekRef | null = null; const startList: Stint['startList'] = [];
      for (const i of run) {
        const w = byWk.get(`${roster}|${timeline[i]}`)!; const pts = w.pp[pid] ?? 0;
        if (w.starters.includes(pid)) { starts++; startPts += pts; startList.push({ season: w.season, week: w.week, pts }); if (!firstStart) firstStart = ref(i); } else { benchPts += pts; if (!firstStart) wait++; }
      }
      out.push({ pid, roster, from, to, weeks: run.length, starts, startPts, benchPts, firstStart, wait, startList, acq, left, current: run[run.length - 1] === last });
    }
  }
  return out.sort((a, b) => key(a.from).localeCompare(key(b.from)));
}

/** How a player joined or left, in plain words. */
export const howJoined = (e: MoveEvent | null) => (!e ? 'On the roster when the Sleeper data starts' : e.kind === 'expansion' ? 'Supplemental draft' : e.kind === 'draft' ? 'Drafted' : e.kind === 'import' ? 'Startup draft' : e.kind === 'trade' ? 'Trade' : e.kind === 'waiver' ? 'Waiver claim' : e.kind === 'free_agent' ? 'Free-agent pickup' : 'Commissioner move');
export const howLeft = (e: MoveEvent | null, current: boolean) => (current ? 'Still there' : !e ? 'Left (no move recorded)' : e.kind === 'trade' ? 'Traded' : e.kind === 'expansion_cut' ? 'Cut in the 2026 expansion' : e.kind === 'offseason_cut' ? 'Cut in the 2026 offseason (keeper cutdown and expansion)' : 'Released');
export const wk = (r: WeekRef) => `${r.season} Wk ${r.week}`;

export interface Journey { pid: string; stints: Stint[]; franchises: number; acquisitions: number; releases: number; trades: number; waivers: number; fas: number; reunions: number; boomerangs: number; longest: number; shortest: number; avg: number }
/** A player's whole GLDL path. `ownerOf(roster, season)` names the franchise (people) so ownership changes count. */
export function journey(pid: string, stints: Stint[], events: MoveEvent[], ownerOf: (roster: number, season: string) => string): Journey {
  const st = stints.filter((s) => s.pid === pid);
  const evs = events.filter((e) => e.legs.some((l) => l.asset === `player:${pid}`));
  const legs = evs.flatMap((e) => e.legs.filter((l) => l.asset === `player:${pid}`).map((l) => ({ e, l })));
  const fr = st.map((s) => ownerOf(s.roster, s.from.season));
  let reunions = 0; const seen = new Set<string>();
  fr.forEach((f, i) => { if (seen.has(f) && fr[i - 1] !== f) reunions++; seen.add(f); });
  const dropped = legs.filter(({ l }) => l.to == null && l.from != null);
  const boomerangs = dropped.filter(({ e, l }) => legs.some((x) => x.l.to === l.from && x.e !== e && (x.e.season > e.season || (x.e.season === e.season && x.e.ts > e.ts)))).length;
  const lens = st.map((s) => s.weeks);
  return { pid, stints: st, franchises: new Set(fr).size, acquisitions: legs.filter(({ l }) => l.to != null).length, releases: dropped.length, trades: evs.filter((e) => e.kind === 'trade').length, waivers: legs.filter(({ e, l }) => e.kind === 'waiver' && l.to != null).length, fas: legs.filter(({ e, l }) => e.kind === 'free_agent' && l.to != null).length,
    reunions, boomerangs, longest: lens.length ? Math.max(...lens) : 0, shortest: lens.length ? Math.min(...lens) : 0, avg: lens.length ? lens.reduce((a, b) => a + b, 0) / lens.length : 0 };
}

/** Bench stashes: stints with at least `minWeeks` on the roster before the first start (or no start yet).
 *  Startup-draft players are left out: they were on the roster from day one, not stashed. */
export function stashes(stints: Stint[], minWeeks: number) {
  return stints.filter((s) => s.wait >= minWeeks && s.acq?.kind !== 'import' && !(s.acq == null && s.from.week <= 1));
}
