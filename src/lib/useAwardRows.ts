// Official award winners from the league database, loaded once and shared by every shelf and panel that shows them.
import { useEffect, useState } from 'react';
import { api, backendReady, type AwardRow } from './backend';

let cache: Promise<AwardRow[]> | null = null;
const listeners = new Set<() => void>();
/** After an official saves a winner: load again everywhere. */
export function refreshAwardRows() { cache = null; listeners.forEach((f) => f()); }
/** The recorded winners ([] until they load, when the database isn't set up, or before update 8 is run). */
export function useAwardRows(): AwardRow[] {
  const [rows, setRows] = useState<AwardRow[]>([]);
  const [tick, setTick] = useState(0);
  useEffect(() => { const f = () => setTick((t) => t + 1); listeners.add(f); return () => { listeners.delete(f); }; }, []);
  useEffect(() => {
    if (!backendReady) return;
    let alive = true;
    (cache ??= api.awards().catch(() => [] as AwardRow[])).then((r) => { if (alive) setRows(r); });
    return () => { alive = false; };
  }, [tick]);
  return rows;
}
