import { useEffect, useRef, useState } from 'react';
import { usePrefersReducedMotion } from '../lib/hooks';
import type { DrawResult } from '../lib/lottery';

/** Reveals 1.04 → 1.01. The outcome is fixed before the animation starts; the animation only displays it. */
export function Reveal({ results, label, pool, autoStart = false, big = false }: { results: DrawResult[]; label: (team: string) => string; pool: string[]; autoStart?: boolean; big?: boolean }) {
  const reduce = usePrefersReducedMotion();
  const order = [...results].reverse(); // 1.04 first
  const [shown, setShown] = useState(reduce ? order.length : 0);
  const [spinning, setSpinning] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const clear = () => { timers.current.forEach(clearTimeout); timers.current = []; };
  const start = () => {
    clear(); setShown(0); setRunning(true);
    if (reduce) { setShown(order.length); setRunning(false); return; }
    let t = 400;
    order.forEach((_, i) => {
      if (i === order.length - 1 && order.length > 1) return; // 1.01 lands together with 1.02
      const last2 = i === order.length - 2;
      const left = order.slice(i).map((r) => r.current_team); const spinPool = left.length > 1 ? left : pool;
      for (let k = 0; k < 12; k++) timers.current.push(setTimeout(() => setSpinning(spinPool[(k + i) % spinPool.length]), t + k * 110));
      t += 12 * 110 + 250;
      timers.current.push(setTimeout(() => { setSpinning(null); setShown(last2 ? order.length : i + 1); }, t));
      t += 900;
    });
    timers.current.push(setTimeout(() => setRunning(false), t));
  };
  useEffect(() => { if (autoStart) start(); return clear; /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [JSON.stringify(results)]);
  return (
    <div className={`reveal ${big ? 'big' : ''}`}>
      <ol className="reveal-list" aria-live="polite">
        {order.map((r, i) => (
          <li key={r.slot} className={i < shown ? 'in' : i === shown && running ? 'now' : ''}>
            <span className="slot">{r.slot}</span>
            <span className="who">{i < shown ? <>{label(r.current_team)}{r.current_team !== r.original_team && <span className="via"> via {label(r.original_team)}</span>}</> : i === shown && spinning ? <span className="spin">{label(spinning)}</span> : <span className="tbd">…</span>}</span>
            <span className="odds mono">{i < shown ? `ticket ${r.ticket} of ${r.pool_total}` : ''}</span>
          </li>
        ))}
      </ol>
      <button className="chip on" onClick={start} disabled={running}>{shown === 0 ? 'Start reveal' : running ? 'Revealing…' : 'Replay reveal'}</button>
    </div>
  );
}
