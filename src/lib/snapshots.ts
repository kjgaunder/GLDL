// Daily value snapshots. The first signed-in member to open a values page each day saves that day's ratings.
// History is only what was actually recorded; nothing is back-filled with today's numbers.
import { useEffect } from 'react';
import { api, backendReady, type SnapRow } from './backend';
import { MODEL } from './valuation';
import { useAuth } from './auth';
import { useAsync } from './hooks';
import type { PVal } from './values';

export function snapshotRows(vals: Map<string, PVal>, rostered: Set<string>, limit = 1200): SnapRow[] {
  const all = [...vals.values()].filter((v) => v.trade > 0 || rostered.has(v.pid)).sort((a, b) => b.trade - a.trade);
  const posRank = new Map<string, number>(); const seen = new Map<string, number>();
  for (const v of all) { const n = (seen.get(v.pos) ?? 0) + 1; seen.set(v.pos, n); posRank.set(v.pid, n); }
  return all.slice(0, limit).map((v, i) => ({ pid: v.pid, win: Math.round(v.win), dyn: Math.round(v.dyn), trade: Math.round(v.trade), rank: v.trade > 0 ? i + 1 : null, pos_rank: posRank.get(v.pid) ?? null, conf: v.conf }));
}

export function useSnapshotSaver(vals: Map<string, PVal> | undefined, rostered: Set<string>) {
  const { member } = useAuth();
  useEffect(() => {
    if (!backendReady || !member || !vals || vals.size < 50) return;
    const key = `gldl.snap.${MODEL.version}.${new Date().toLocaleDateString('en-CA', { timeZone: 'America/Detroit' })}`;
    try { if (localStorage.getItem(key)) return; } catch { /* storage unavailable: the server check still prevents duplicates */ }
    let alive = true;
    api.snapshotExists(MODEL.version).then((exists) => (exists ? 0 : api.saveValueSnapshot(MODEL.version, snapshotRows(vals, rostered))))
      .then(() => { if (alive) try { localStorage.setItem(key, '1'); } catch { /* ignore */ } })
      .catch(() => { /* saving history is best-effort and never blocks the page */ });
    return () => { alive = false; };
  }, [member, vals, rostered]);
}

export function useValueChanges(days: number) {
  const { member } = useAuth();
  return useAsync(() => (backendReady && member ? api.valueChanges(days, MODEL.version) : Promise.resolve([])), [days, member?.id]);
}
export function useValueHistory(pid: string) {
  const { member } = useAuth();
  return useAsync(() => (backendReady && member ? api.valueHistory(pid) : Promise.resolve([])), [pid, member?.id]);
}
