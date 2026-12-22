// One bar chart for the whole site (replaces the old line charts): grouped vertical bars, one group per label,
// an optional marker per group (a median or a projection), and hover titles with the exact numbers.
export interface BarSeries { name: string; color: string; values: (number | null)[] }

export function Bars({ labels, series, marks, markName, colorFor, fmt, height = 150, showValues, max: maxIn, label, size }: {
  labels: string[]; series: BarSeries[]; marks?: (number | null)[]; markName?: string;
  colorFor?: (s: number, i: number, v: number) => string | undefined; fmt: (v: number) => string;
  height?: number; showValues?: boolean; max?: number; label: string; size?: (v: number) => number;
}) {
  const h = size ?? ((v: number) => Math.max(0, v));
  const max = maxIn ?? Math.max(1, ...series.flatMap((s) => s.values.map((v) => (v == null ? 0 : h(v)))), ...(marks ?? []).map((v) => (v == null ? 0 : h(v))));
  const dense = labels.length > 12;
  return (
    <div className={`bars ${dense ? 'dense' : ''}`} role="img" aria-label={label}>
      <div className="bars-plot" style={{ height }}>
        {labels.map((l, i) => (
          <div key={l + i} className="bars-g" title={[`${l}`, ...series.map((s) => `${s.name}: ${s.values[i] == null ? '—' : fmt(s.values[i]!)}`), ...(marks && marks[i] != null ? [`${markName ?? 'Marker'}: ${fmt(marks[i]!)}`] : [])].join('\n')}>
            {series.map((s, si) => { const v = s.values[i]; return (
              <span key={si} className="bars-b" style={{ height: `${v == null ? 0 : (h(v) / max) * 100}%`, background: v == null ? undefined : colorFor?.(si, i, v) ?? s.color }}>
                {showValues && v != null && !dense && <em>{fmt(v)}</em>}
              </span>
            ); })}
            {marks && marks[i] != null && <u style={{ bottom: `${(h(marks[i]!) / max) * 100}%` }} />}
          </div>
        ))}
      </div>
      <div className="bars-x">{labels.map((l, i) => <span key={l + i}>{dense && i % 2 ? '' : l}</span>)}</div>
    </div>
  );
}

export function BarKey({ items }: { items: [string, string, boolean?][] }) {
  return <div className="bars-key">{items.map(([n, c, line]) => <span key={n}><i className={line ? 'line' : ''} style={{ background: c }} />{n}</span>)}</div>;
}
