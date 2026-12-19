import { EVENTS, NFL_OPENER, type LeagueEvent } from '../data/calendar';
import { addDays, etToDate, fmtDate, fmtTime } from './time';

export interface Resolved extends LeagueEvent {
  at: Date | null; // instant (exact or best approximation) used for sorting and countdowns
  whenLabel: string; // human label
  exact: boolean;
}

function nflWeekThursday(season: string, week: number): string | null {
  const opener = NFL_OPENER[season];
  return opener ? addDays(opener, (week - 1) * 7) : null;
}

export function resolveEvent(e: LeagueEvent): Resolved {
  if (e.date) {
    const at = etToDate(e.date, e.time ?? '00:00');
    const d = fmtDate(at, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
    return { ...e, at, exact: !!e.time && e.certainty !== 'approximate', whenLabel: e.time ? `${d} · ${fmtTime(at)} ET` : d };
  }
  if (e.nfl) {
    const thu = nflWeekThursday(e.season, e.nfl.week);
    const anchorLabel = { 'opening-day': 'Opening day', 'first-kickoff': 'First kickoff', 'final-game-end': 'End of final game', 'wednesday-3am': 'Wednesday 3 AM' }[e.nfl.anchor];
    const base = `NFL Week ${e.nfl.week} · ${anchorLabel}`;
    if (!thu) return { ...e, at: null, exact: false, whenLabel: `${base} (date set by the NFL schedule)` };
    const ymd = e.nfl.anchor === 'final-game-end' ? addDays(thu, 4) : e.nfl.anchor === 'wednesday-3am' ? addDays(thu, -1) : thu;
    const at = etToDate(ymd, e.nfl.anchor === 'wednesday-3am' ? '03:00' : e.nfl.anchor === 'final-game-end' ? '23:00' : '00:00');
    return { ...e, at, exact: false, whenLabel: `${base} · ≈ ${fmtDate(at, { weekday: 'short', month: 'short', day: 'numeric' })}` };
  }
  return { ...e, at: null, exact: false, whenLabel: e.label ?? 'Date to be announced' };
}

// Official revisions from the database (title, date, time, certainty, note, hidden). Set at app start.
export interface Override { event_id: string; title: string | null; date: string | null; time: string | null; certainty: LeagueEvent['certainty'] | null; note: string | null; hidden: boolean }
let OVERRIDES: Override[] = [];
export const setOverrides = (o: Override[]) => { OVERRIDES = o; };
function applyOverride(e: LeagueEvent): LeagueEvent | null {
  const o = OVERRIDES.find((x) => x.event_id === e.id);
  if (!o) return e;
  if (o.hidden) return null;
  const n: LeagueEvent = { ...e, title: o.title ?? e.title, certainty: o.certainty ?? e.certainty, note: o.note ?? e.note };
  if (o.date) { n.date = o.date; n.time = o.time?.slice(0, 5) ?? undefined; delete n.nfl; delete n.label; }
  return n;
}

export function allEvents(): Resolved[] {
  return EVENTS.map(applyOverride).filter((e): e is LeagueEvent => !!e).map(resolveEvent).sort((a, b) => (a.at?.getTime() ?? 9e15) - (b.at?.getTime() ?? 9e15));
}

/** Upcoming events (incl. undated ones last). An approximate NFL-week event stays "upcoming" through its week. */
export function upcoming(now: Date, n = 5, filter?: (e: Resolved) => boolean): Resolved[] {
  return allEvents().filter((e) => (filter ? filter(e) : true)).filter((e) => !e.at || e.at.getTime() + (e.exact ? 0 : 4 * 86400000) > now.getTime()).slice(0, n);
}

export const nextDeadline = (now: Date) => upcoming(now, 1, (e) => e.focus === 'deadline' || e.focus === 'lottery')[0];
