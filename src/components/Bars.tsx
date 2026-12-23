// One bar chart for the whole site (replaces the old line charts): grouped vertical bars, one group per label,
// an optional marker per group (a median or a projection). Tap or hover a group for its exact numbers.
import { useEffect, useRef, useState } from 'react';
export interface BarSeries { name: string; color: string; values: (number | null)[] }

interface BarsProps {
  labels: string[]; series: BarSeries[]; marks?: (number | null)[]; markName?: string;
  colorFor?: (s: number, i: number, v: number) => string | undefined; fmt: (v: number) => string;
  height?: number; showValues?: boolean; max?: number; label: string; size?: (v: number) => number;
}
/** The chart, and on longer ones a Larger button that opens it with every label and every number. */
export function Bars(p: BarsProps) {
  const [big, setBig] = useState(false), dlg = useRef<HTMLDialogElement>(null), n = p.labels.length;
  useEffect(() => { const d = dlg.current; if (!d) return; if (big && !d.open) d.showModal?.(); if (!big && d.open) d.close(); }, [big]);
  return (
    <>
      <BarPlot {...p} />
      {n >= 8 && <div className="lc-acts"><button type="button" onClick={() => setBig(true)}>Larger</button></div>}
      {n >= 8 && <dialog ref={dlg} className="lc-dlg" onClose={() => setBig(false)} onClick={(e) => { if (e.target === dlg.current) setBig(false); }}>
        {big && <div className="lc-dlg-in"><div className="lc-dlg-h"><b>{p.label}</b><button type="button" className="chip" onClick={() => setBig(false)}>Close</button></div>
          <div className="bars-wide"><div style={{ minWidth: n * Math.max(38, p.series.length * 34) }}><BarPlot {...p} full height={Math.max(240, Math.round((typeof innerHeight === 'number' ? innerHeight : 700) * 0.55))} /></div></div>
          {(p.series.length > 1 || p.marks) && <BarKey items={[...(p.series.length > 1 ? p.series.map((s) => [s.name, s.color] as [string, string]) : []), ...(p.marks ? [[p.markName ?? 'Marker', 'var(--ink)', true] as [string, string, boolean]] : [])]} />}</div>}
      </dialog>}
    </>
  );
}
function BarPlot({ labels, series, marks, markName, colorFor, fmt, height = 150, showValues, max: maxIn, label, size, full }: BarsProps & { full?: boolean }) {
  const h = size ?? ((v: number) => Math.max(0, v));
  const max = maxIn ?? Math.max(1, ...series.flatMap((s) => s.values.map((v) => (v == null ? 0 : h(v)))), ...(marks ?? []).map((v) => (v == null ? 0 : h(v))));
  const dense = labels.length > 12 && !full, [at, setAt] = useState<number | null>(null), say = (i: number) => [...series.map((s) => `${s.name} ${s.values[i] == null ? '—' : fmt(s.values[i]!)}`), ...(marks && marks[i] != null ? [`${markName ?? 'Marker'} ${fmt(marks[i]!)}`] : [])];
  return (
    <div className={`bars ${dense ? 'dense' : ''}`} role="img" aria-label={label}>
      <div className="bars-plot" style={{ height }}>
        {labels.map((l, i) => (
          <div key={l + i} className={`bars-g ${at === i ? 'on' : ''}`} title={[l, ...say(i)].join('\n')} onClick={() => setAt(at === i ? null : i)}>
            {series.map((s, si) => { const v = s.values[i]; return (
              <span key={si} className="bars-b" style={{ height: `${v == null ? 0 : (h(v) / max) * 100}%`, background: v == null ? undefined : colorFor?.(si, i, v) ?? s.color }}>
                {(showValues || full) && v != null && !dense && <em>{fmt(v)}</em>}
              </span>
            ); })}
            {marks && marks[i] != null && <u style={{ bottom: `${(h(marks[i]!) / max) * 100}%` }} />}
          </div>
        ))}
      </div>
      <div className="bars-x">{labels.map((l, i) => <span key={l + i}>{dense && i % 2 ? '' : l}</span>)}</div>
      {at != null && at < labels.length && <p className="bars-at" role="status"><b>{/^\d{1,2}$/.test(labels[at]) ? `Week ${labels[at]}` : labels[at]}</b> {say(at).join(', ')}</p>}
    </div>
  );
}

export function BarKey({ items }: { items: [string, string, boolean?][] }) {
  return <div className="bars-key">{items.map(([n, c, line]) => <span key={n}><i className={line ? 'line' : ''} style={{ background: c }} />{n}</span>)}</div>;
}
