// Is an NFL game on right now, and if not, when is the next one? One shared answer for Home and GLDL LIVE, from ESPN's
// scoreboard (kickoff times and live status), or Sleeper's schedule (dates only) when ESPN can't be read.
import { useEffect, useState } from 'react';
import { parseBoard } from './liveEspn';
import { sleeper } from './sleeper';
import { LEAGUE_TZ } from '../data/league';

export interface WeekGame { home: string; away: string; kick: number | null; day: string; state: 'pre' | 'in' | 'post' }
export interface NflWeek { week: number; games: WeekGame[]; exact: boolean; at: number }

const cache = new Map<string, { at: number; p: Promise<NflWeek | null> }>();
const dayOf = (ts: number) => new Date(ts).toLocaleDateString('en-CA', { timeZone: LEAGUE_TZ });
/** A week's NFL games with their status, shared for `maxAge`. null when neither source answers. */
export function nflWeek(season: string, week: number, maxAge = 5 * 60_000): Promise<NflWeek | null> {
  const k = `${season}|${week}`, hit = cache.get(k);
  if (hit && Date.now() - hit.at < maxAge) return hit.p;
  const p = (async (): Promise<NflWeek | null> => {
    try {
      const r = await fetch(`https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard?dates=${season}&seasontype=2&week=${week}`);
      if (r.ok) {
        const g = parseBoard(await r.json()).map((x) => { const kick = x.kickoff ? Date.parse(x.kickoff) : NaN; return { home: x.home, away: x.away, kick: Number.isFinite(kick) ? kick : null, day: Number.isFinite(kick) ? dayOf(kick) : '', state: x.state }; });
        if (g.length) return { week, games: g, exact: true, at: Date.now() };
      }
    } catch { /* ESPN unavailable: Sleeper's schedule below */ }
    const s = await sleeper.schedule(season, Math.min(maxAge, 10 * 60_000)).then((r) => r.data ?? []).catch(() => []);
    const g = s.filter((x) => x.week === week).map((x) => ({ home: x.home, away: x.away, kick: null, day: x.date, state: (x.status === 'complete' ? 'post' : x.status === 'in_game' ? 'in' : 'pre') as WeekGame['state'] }));
    return g.length ? { week, games: g, exact: false, at: Date.now() } : null;
  })();
  cache.set(k, { at: Date.now(), p });
  void p.then((v) => { if (!v) cache.delete(k); });
  return p;
}

export interface NflNow {
  /** Games being played right now. */
  on: WeekGame[];
  /** The next kickoff and the games that start then. `kick` is null when only the day is known. */
  next: { kick: number | null; day: string; games: WeekGame[] } | null;
  /** Any game this week has kicked off / every game is over. */
  started: boolean; done: boolean;
}
export function nowOf(w: NflWeek | null | undefined, now = Date.now()): NflNow | null {
  if (!w) return null;
  // between two reads a game that was due to start has started
  const isOn = (g: WeekGame) => g.state === 'in' || (g.state === 'pre' && g.kick != null && g.kick <= now && now < g.kick + 30 * 60_000);
  const on = w.games.filter(isOn), pre = w.games.filter((g) => g.state === 'pre' && !isOn(g));
  const key = (g: WeekGame) => (g.kick != null ? g.kick : Date.parse(`${g.day}T17:00:00Z`));
  const first = [...pre].sort((a, b) => key(a) - key(b))[0];
  return { on, next: first ? { kick: first.kick, day: first.day, games: pre.filter((g) => (first.kick != null ? g.kick === first.kick : g.day === first.day)) } : null, started: w.games.some((g) => g.state !== 'pre' || isOn(g)), done: w.games.every((g) => g.state === 'post') };
}

/** The week's games, kept current: every minute while games are on or about to start, otherwise only when one is due. */
export function useNflWeek(season: string | undefined, week: number): { week: NflWeek | null; now: NflNow | null; loading: boolean } {
  const [w, setW] = useState<NflWeek | null>(null);
  const [loading, setLoading] = useState(true);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!season || !week || week > 18) { setW(null); setLoading(false); return; }
    let stop = false, timer: ReturnType<typeof setTimeout> | undefined;
    setLoading(true);
    const read = async (age: number) => {
      const v = await nflWeek(season, week, age); if (stop) return;
      setW(v); setLoading(false); setNow(Date.now());
      const s = nowOf(v); const soon = s?.next?.kick != null ? s.next.kick - Date.now() : null;
      const wait = s?.on.length || (soon != null && soon < 5 * 60_000) ? 60_000 : soon != null ? Math.min(soon - 4 * 60_000, 30 * 60_000) : 30 * 60_000;
      timer = setTimeout(() => { if (document.hidden) { timer = setTimeout(() => void read(55_000), 60_000); return; } void read(55_000); }, Math.max(20_000, wait));
    };
    void read(5 * 60_000);
    return () => { stop = true; if (timer) clearTimeout(timer); };
  }, [season, week]);
  return { week: w, now: nowOf(w, now), loading };
}

/** "Thu 8:15 PM", "Today 1:00 PM", or just the day when no time is known. */
export function kickLabel(n: { kick: number | null; day: string }, now = Date.now()): string {
  if (n.kick == null) { const d = new Date(`${n.day}T17:00:00Z`); return n.day === dayOf(now) ? 'Today' : d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }); }
  const d = new Date(n.kick), t = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: LEAGUE_TZ });
  const k = dayOf(n.kick); if (k === dayOf(now)) return `Today ${t}`; if (k === dayOf(now + 86400e3)) return `Tomorrow ${t}`;
  return `${d.toLocaleDateString('en-US', { weekday: 'short', ...(n.kick - now > 6 * 86400e3 ? { month: 'short', day: 'numeric' } : {}), timeZone: LEAGUE_TZ })} ${t}`;
}
/** "in 1 day 4 hours", "in 45 minutes". */
export function until(ts: number, now = Date.now()): string {
  const m = Math.max(0, Math.round((ts - now) / 60_000)), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), r = m % 60;
  const u = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
  if (d) return `in ${u(d, 'day')}${h ? ` ${u(h, 'hour')}` : ''}`;
  if (h) return `in ${u(h, 'hour')}${r ? ` ${u(r, 'minute')}` : ''}`;
  return m ? `in ${u(m, 'minute')}` : 'now';
}
export const gameNames = (g: WeekGame[]) => (g.length > 2 ? `${g.length} games` : g.map((x) => `${x.away} at ${x.home}`).join(' and '));
