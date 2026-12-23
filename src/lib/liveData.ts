// Where GLDL LIVE gets its snapshots:
// 1) the Supabase collector (every 30 s during games, shared by everyone, kept for history), live via Realtime;
// 2) if the collector has nothing recent, this browser polls Sleeper every 30 s while the page is open and
//    visible (kept in memory only, labeled as such);
// 3) Demo Mode: simulated snapshots, in memory only.
import { useEffect, useRef, useState } from 'react';
import { backendReady, db, loadedDb } from './backend';
import { sleeper } from './sleeper';
import { snapFrom, type LTeam, type Snap } from './live';
import type { Replay } from './liveReplay';

export type LiveSource = 'collector' | 'browser' | 'replay' | 'none';

interface Row { taken_at: string; body: { r: number; m: number | null; p: number; s: string[]; pp: Record<string, number> }[] }
const fromRow = (x: Row): Snap => ({ ts: Date.parse(x.taken_at), teams: x.body.map((t) => ({ r: t.r, m: t.m, p: Number(t.p) || 0, s: t.s ?? [], pp: t.pp ?? {} }) as LTeam) });

/** `replay`: for a finished week the collector never recorded, rebuild the week from Sleeper's final points (see liveReplay). */
export function useLiveSnaps(leagueId: string | undefined, week: number, live: boolean, enabled: boolean, replay?: () => Promise<Replay | null>) {
  const [labels, setLabels] = useState<Map<number, string> | null>(null);
  const replayRef = useRef(replay); replayRef.current = replay;
  const useReplay = !!replay;
  const [snaps, setSnaps] = useState<Snap[]>([]);
  const [source, setSource] = useState<LiveSource>('none');
  const [error, setError] = useState<string | null>(null);
  const [updated, setUpdated] = useState<number | null>(null);
  const lastDigest = useRef('');
  const lastTsRef = useRef<number | null>(null);
  useEffect(() => {
    if (!enabled || !leagueId || !week) return;
    let stop = false; let timer: ReturnType<typeof setInterval> | undefined;
    setSnaps([]); lastDigest.current = ''; setSource('none'); setLabels(null);
    const push = (s: Snap) => { const dig = JSON.stringify(s.teams); if (dig === lastDigest.current) return; lastDigest.current = dig; lastTsRef.current = s.ts; setSnaps((x) => [...x, s]); setUpdated(Date.now()); };
    const poll = async () => {
      if (document.visibilityState !== 'visible') return;
      try { const r = await sleeper.matchups(leagueId, week, 0, true); push(snapFrom(r.data ?? [], Date.now())); setError(null); } catch (e) { setError(String((e as Error).message ?? e)); }
    };
    const startBrowser = () => { setSource('browser'); void poll(); if (live) timer = setInterval(poll, 30_000); };
    let channel: ReturnType<Awaited<ReturnType<typeof db>>['channel']> | undefined;
    (async () => {
      const sb = backendReady ? await db().catch(() => null) : null;
      if (stop) return;
      if (sb) {
        const { data, error: err } = await sb.from('live_snapshots').select('taken_at, body').eq('league_id', leagueId).eq('week', week).order('taken_at').limit(3000);
        if (stop) return;
        if (!err && data?.length) {
          const list = (data as Row[]).map(fromRow);
          setSnaps(list); lastDigest.current = JSON.stringify(list[list.length - 1].teams); setUpdated(list[list.length - 1].ts); lastTsRef.current = list[list.length - 1].ts; setSource('collector');
          channel = sb.channel(`live-${leagueId}-${week}`).on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'live_snapshots', filter: `league_id=eq.${leagueId}` }, (p) => {
            const row = p.new as Row & { week: number }; if (row.week !== week) return; push(fromRow(row));
          }).subscribe();
          // the collector might stop (setup missing, Supabase paused): fall back if nothing new for 3 minutes while live
          if (live) timer = setInterval(() => { if (Date.now() - (lastTsRef.current ?? 0) > 180_000) { clearInterval(timer); startBrowser(); } }, 60_000);
          return;
        }
      }
      if (replayRef.current) {
        try { const r = await replayRef.current(); if (stop) return; if (r && r.snaps.length) { setSnaps(r.snaps); setLabels(r.labels); setSource('replay'); setUpdated(null); setError(null); return; } } catch (e) { if (!stop) setError(String((e as Error).message ?? e)); }
        if (stop) return;
      }
      startBrowser();
    })();
    return () => { stop = true; if (timer) clearInterval(timer); if (channel) void loadedDb()?.removeChannel(channel); };
  }, [leagueId, week, live, enabled, useReplay, replay]); // a new replay builder (e.g. once player teams load) rebuilds
  return { snaps, source, error, updated, labels };
}
