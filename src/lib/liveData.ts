// Where GLDL LIVE gets a week's score updates:
// 1) a finished week with a play file: rebuilt from every real NFL play (plays.ts);
// 2) the league collector in Supabase (every 30 seconds during games, shared by everyone and kept), live by Realtime;
// 3) nothing collected lately: this browser asks Sleeper every 30 seconds while the page is open.
// Parts of a week that weren't recorded are filled in from final points (liveReplay.ts).
import { useEffect, useMemo, useRef, useState } from 'react';
import { backendReady, db, loadedDb } from './backend';
import { sleeper, type SMatchup } from './sleeper';
import { snapFrom, type KnownPlay, type LTeam, type Snap } from './live';
import { fillGaps, type GapInput } from './liveReplay';
import { loadPlays, playTimeline } from './plays';

export type LiveSource = 'plays' | 'collector' | 'browser' | 'rebuilt' | 'none';
interface Row { taken_at: string; body: { r: number; m: number | null; p: number; s: string[]; pp: Record<string, number> }[] }
const fromRow = (x: Row): Snap => ({ ts: Date.parse(x.taken_at), teams: x.body.map((t) => ({ r: t.r, m: t.m, p: Number(t.p) || 0, s: t.s ?? [], pp: t.pp ?? {} }) as LTeam) });

export interface LiveIn {
  leagueId?: string; season?: string; week: number;
  /** Games are on (or about to be): keep updating. */
  live: boolean;
  /** Every NFL game of the week is over. */
  over: boolean;
  enabled: boolean;
  /** Kickoffs, for filling in games nobody recorded. */
  games: { home: string; away: string; kick: number; done: boolean }[] | null; dayOnly?: boolean;
  teamOf: (pid: string) => string | undefined; name: (pid: string) => string; ready: boolean;
}

export function useLiveWeek(i: LiveIn) {
  const { leagueId, season, week, live, over, enabled } = i;
  const [rec, setRec] = useState<Snap[]>([]);
  const [built, setBuilt] = useState<{ snaps: Snap[]; plays: KnownPlay[] } | null>(null);
  const [ms, setMs] = useState<SMatchup[] | null>(null);
  const [source, setSource] = useState<LiveSource>('none');
  const [error, setError] = useState<string | null>(null);
  const [updated, setUpdated] = useState<number | null>(null);
  const [loaded, setLoaded] = useState(false);
  const lastDigest = useRef(''), lastTs = useRef(0);
  const nameRef = useRef(i.name); nameRef.current = i.name;
  // the week's players' names must be loaded before plays can be written out
  const canName = i.ready;
  useEffect(() => {
    if (!enabled || !leagueId || !week || !season) return;
    let stop = false; let timer: ReturnType<typeof setInterval> | undefined;
    setRec([]); setBuilt(null); setMs(null); setLoaded(false); lastDigest.current = ''; lastTs.current = 0; setSource('none');
    const push = (s: Snap) => { const dig = JSON.stringify(s.teams); if (dig === lastDigest.current) return; lastDigest.current = dig; lastTs.current = s.ts; setRec((x) => [...x, s]); setUpdated(Date.now()); };
    const poll = async () => {
      if (document.visibilityState !== 'visible') return;
      try { const r = await sleeper.matchups(leagueId, week, 0, true); setMs(r.data ?? []); push(snapFrom(r.data ?? [], Date.now())); setError(null); } catch (e) { setError(String((e as Error).message ?? e)); }
    };
    const browser = async () => { setSource('browser'); await poll(); if (live && !stop) timer = setInterval(poll, 30_000); };
    let channel: ReturnType<Awaited<ReturnType<typeof db>>['channel']> | undefined;
    (async () => {
      const finalMs = sleeper.matchups(leagueId, week, over ? 60 * 60_000 : 60_000).then((r) => r.data ?? [], () => [] as SMatchup[]);
      if (over) {
        const f = await loadPlays(season, week); const m = await finalMs; if (stop) return;
        if (f && m.length) { setMs(m); setBuilt(playTimeline(f, m, (p) => nameRef.current(p))); setSource('plays'); setLoaded(true); return; }
      }
      const sb = backendReady ? await db().catch(() => null) : null;
      if (stop) return;
      if (sb) {
        // newest first, so a long Sunday shows what's happening now before its earlier updates have loaded
        const page = (from: number, n: number) => sb.from('live_snapshots').select('taken_at, body').eq('league_id', leagueId).eq('week', week).order('taken_at', { ascending: false }).range(from, from + n - 1);
        const FIRST = 120, MORE = 900;
        const { data, error: err } = await page(0, FIRST);
        if (stop) return;
        if (!err && data?.length) {
          const list = (data as Row[]).map(fromRow).reverse(), last = list[list.length - 1];
          setRec(list); lastDigest.current = JSON.stringify(last.teams); lastTs.current = last.ts; setUpdated(last.ts); setSource('collector');
          void finalMs.then((m) => { if (!stop) setMs(m); });
          setLoaded(true);
          if (live) {
            channel = sb.channel(`live-${leagueId}-${week}`).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'live_snapshots', filter: `league_id=eq.${leagueId}` }, (p) => {
              const row = p.new as Row & { week: number }; if (row.week === week) push(fromRow(row));
            }).subscribe();
            // the collector might stop (Supabase paused): fall back if nothing new for 3 minutes while games are on
            timer = setInterval(() => { if (Date.now() - lastTs.current > 180_000) { clearInterval(timer); void browser(); } }, 60_000);
          }
          for (let from = FIRST, n = data.length; n > 0 && from < 6000 && !stop; from += MORE) {
            if (from === FIRST && data.length < FIRST) break;
            const r = await page(from, MORE); if (stop || r.error) break; n = r.data?.length ?? 0;
            if (n) { const older = (r.data as Row[]).map(fromRow).reverse(); setRec((x) => [...older.filter((s) => !x.length || s.ts < x[0].ts), ...x]); }
            if (n < MORE) break;
          }
          return;
        }
      }
      const m = await finalMs; if (stop) return;
      setMs(m);
      if (over) { setSource('rebuilt'); setLoaded(true); return; }
      await browser(); setLoaded(true);
    })().catch((e) => { if (!stop) { setError(String((e as Error).message ?? e)); setLoaded(true); } });
    return () => { stop = true; if (timer) clearInterval(timer); if (channel) void loadedDb()?.removeChannel(channel); };
  }, [leagueId, season, week, live, over, enabled, canName]);
  const snaps = useMemo(() => {
    if (built) return built.snaps;
    if (!ms || !i.games || !i.ready) return rec;
    const g: GapInput = { ms, teamOf: i.teamOf, games: i.games, dayOnly: i.dayOnly, weekDone: over };
    return fillGaps(rec, g);
  }, [built, rec, ms, i.games, i.ready, over]); // eslint-disable-line react-hooks/exhaustive-deps
  return { snaps, plays: built?.plays ?? null, source, error, updated, loaded, recorded: rec.length };
}
