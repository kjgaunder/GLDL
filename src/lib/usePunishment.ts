// The officials' punishment checkmarks (league settings "punishment_status"), loaded once and shared.
import { useEffect, useState } from 'react';
import { api, backendReady } from './backend';
import type { PunishmentStatuses } from './punishment';

let cache: Promise<PunishmentStatuses> | null = null;
const listeners = new Set<() => void>();
export function refreshPunishment() { cache = null; listeners.forEach((f) => f()); }
export function usePunishmentStatuses(): PunishmentStatuses | null {
  const [v, setV] = useState<PunishmentStatuses | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => { const f = () => setTick((t) => t + 1); listeners.add(f); return () => { listeners.delete(f); }; }, []);
  useEffect(() => {
    if (!backendReady) return;
    let alive = true;
    (cache ??= api.settings().then((s) => ((s.find((x) => x.key === 'punishment_status')?.value ?? {}) as PunishmentStatuses), () => ({}))).then((x) => { if (alive) setV(x); });
    return () => { alive = false; };
  }, [tick]);
  return v;
}
