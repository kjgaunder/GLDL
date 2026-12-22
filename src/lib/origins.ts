// Roster origins: how each player came to a fantasy roster (draft, trade, free agency, startup/other),
// and the starter points each route produced. Uses the move history and weekly lineups from Sleeper.
import type { MoveEvent, WeekRoster } from './moves';

export type Origin = 'draft' | 'trade' | 'fa' | 'other';
export const ORIGIN_LABEL: Record<Origin, string> = { draft: 'Draft', trade: 'Trade', fa: 'Free agency', other: 'Startup & other' };
const cls = (k: MoveEvent['kind']): Origin => (k === 'draft' || k === 'supplemental' ? 'draft' : k === 'trade' ? 'trade' : k === 'waiver' || k === 'free_agent' ? 'fa' : 'other');
const before = (e: { season: string; leg: number }, season: string, week: number) => e.season < season || (e.season === season && e.leg <= week);

export interface Acq { pid: string; roster: number; origin: Origin; event: MoveEvent | null }
/** Index of player → move events that brought him to a roster, oldest first. */
export function acquisitions(events: MoveEvent[]): Map<string, { e: MoveEvent; to: number }[]> {
  const m = new Map<string, { e: MoveEvent; to: number }[]>();
  for (const e of events) for (const l of e.legs) if (l.to != null && l.asset.startsWith('player:')) { const pid = l.asset.slice(7); m.set(pid, [...(m.get(pid) ?? []), { e, to: l.to }]); }
  for (const v of m.values()) v.sort((a, b) => a.e.season.localeCompare(b.e.season) || a.e.leg - b.e.leg || a.e.ts - b.e.ts);
  return m;
}
/** How `pid` got onto `roster` as of a week: the latest move to that roster at or before the week. */
export function originAt(idx: Map<string, { e: MoveEvent; to: number }[]>, pid: string, roster: number, season: string, week: number): Acq {
  const list = (idx.get(pid) ?? []).filter((x) => x.to === roster && before(x.e, season, week));
  const last = list[list.length - 1];
  return { pid, roster, origin: last ? cls(last.e.kind) : 'other', event: last?.e ?? null };
}

export interface Contributor { pid: string; origin: Origin; pts: number; starts: number; since: MoveEvent | null }
export interface Sources { total: number; by: Record<Origin, number>; players: Contributor[] }
/** Starter points for one roster over some weeks, split by how each starter was acquired. */
export function pointSources(wr: WeekRoster[], idx: ReturnType<typeof acquisitions>, roster: number, season: string, weeks: (w: number) => boolean, keep: (pid: string) => boolean = () => true): Sources {
  const by: Record<Origin, number> = { draft: 0, trade: 0, fa: 0, other: 0 };
  const pl = new Map<string, Contributor>();
  for (const w of wr) {
    if (w.roster !== roster || w.season !== season || !weeks(w.week)) continue;
    for (const pid of w.starters) {
      if (!pid || pid === '0' || !keep(pid)) continue;
      const pts = w.pp[pid] ?? 0;
      const a = originAt(idx, pid, roster, season, w.week);
      by[a.origin] += pts;
      const c = pl.get(pid) ?? { pid, origin: a.origin, pts: 0, starts: 0, since: a.event };
      c.pts += pts; c.starts++; c.origin = a.origin; c.since = a.event;
      pl.set(pid, c);
    }
  }
  const total = by.draft + by.trade + by.fa + by.other;
  return { total, by, players: [...pl.values()].sort((a, b) => b.pts - a.pts) };
}

export interface Former { pid: string; left: MoveEvent | null; to: number | null; withUs: number; elsewhere: number }
/** Players who were on `roster` and are not now, with starter points here and on other GLDL rosters after. */
export function formerPlayers(wr: WeekRoster[], events: MoveEvent[], roster: number, now: string[]): Former[] {
  const ever = new Set(wr.filter((w) => w.roster === roster).flatMap((w) => w.players));
  const out: Former[] = [];
  for (const pid of ever) {
    if (now.includes(pid)) continue;
    const a = `player:${pid}`;
    const leave = events.filter((e) => e.legs.some((l) => l.asset === a && l.from === roster)).sort((x, y) => y.season.localeCompare(x.season) || y.leg - x.leg || y.ts - x.ts)[0] ?? null;
    const leg = leave?.legs.find((l) => l.asset === a && l.from === roster);
    let withUs = 0, elsewhere = 0;
    for (const w of wr) {
      if (!w.starters.includes(pid)) continue;
      if (w.roster === roster) withUs += w.pp[pid] ?? 0;
      else if (leave && (w.season > leave.season || (w.season === leave.season && w.week >= leave.leg))) elsewhere += w.pp[pid] ?? 0;
    }
    out.push({ pid, left: leave, to: leg?.to ?? null, withUs, elsewhere });
  }
  return out.sort((x, y) => y.withUs + y.elsewhere - (x.withUs + x.elsewhere));
}
