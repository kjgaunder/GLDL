// The site's line chart. Tap or hover anywhere for the exact numbers at that point; tap a name to single it out; open
// it larger or see the numbers as a table. The viewer's own team is picked out automatically (focus). Up to five lines
// get their own color; with more, every line is quiet gray until one is picked out.
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';

export interface LineSeries { id: string; name: string; /** shown at the end of the line */ short?: string; color?: string; values: (number | null)[]; dash?: boolean }
export interface LineMark { i: number; id: string; title: string; big?: boolean }
export interface LineChartProps {
  labels: string[]; series: LineSeries[]; fmt: (v: number) => string; label: string; height?: number;
  /** the series drawn in color when there are more than five */ focus?: string | null;
  /** a dashed reference line, such as the league average */ refLine?: { v: number; name: string } | null;
  /** 1 on top (ranks) */ invert?: boolean; /** hold each value until the next one (running scores) */ step?: boolean;
  /** which labels to print under the axis; by default as many as fit */ ticks?: number[]; /** thin dividers with a name (game windows, seasons) */ bands?: { from: number; name: string }[];
  marks?: LineMark[]; /** no "larger" or "numbers" buttons */ plain?: boolean; min?: number; max?: number;
  /** extra line in the tooltip for a point */ tip?: (i: number) => ReactNode; onPick?: (i: number) => void; picked?: number | null;
}
const COLORS = ['var(--c1)', 'var(--c2)', 'var(--c3)', 'var(--c4)', 'var(--c5)'];

function useWidth(): [React.RefObject<HTMLDivElement | null>, number] {
  const ref = useRef<HTMLDivElement>(null); const [w, setW] = useState(340);
  useEffect(() => { const el = ref.current; if (!el) return; const on = () => setW(Math.max(240, el.clientWidth || 340)); on(); if (typeof ResizeObserver === 'undefined') return; const ro = new ResizeObserver(on); ro.observe(el); return () => ro.disconnect(); }, []);
  return [ref, w];
}
/** Round axis steps: 1, 2, 5 × a power of ten. */
function niceTicks(lo: number, hi: number, n = 4): number[] {
  const span = Math.max(1e-9, hi - lo), raw = span / n, p = 10 ** Math.floor(Math.log10(raw)), s = [1, 2, 5, 10].map((k) => k * p).find((k) => k >= raw) ?? raw;
  const out: number[] = []; for (let v = Math.ceil(lo / s - 1e-9) * s; v <= hi + s * 1e-6; v += s) out.push(Math.round(v * 1e6) / 1e6 + 0); // + 0: never “-0”
  return out;
}

export function LineChart(p: LineChartProps) {
  const [big, setBig] = useState(false); const [table, setTable] = useState(false);
  const [only, setOnly] = useState<string | null>(null);
  const dlg = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = dlg.current; if (!d) return; if (big && !d.open) d.showModal?.(); if (!big && d.open) d.close(); }, [big]);
  const many = p.series.length > 5;
  const color = (s: LineSeries, i: number) => s.color ?? (many ? (s.id === (only ?? p.focus) ? 'var(--c1)' : 'var(--quiet)') : COLORS[i % 5]);
  const names = p.series.length > 1;
  return (
    <figure className="lc">
      <Plot {...p} only={only} color={color} many={many} />
      {names && <div className="lc-key" role="group" aria-label="Lines: tap one to single it out">
        {p.series.map((s, i) => <button key={s.id} type="button" className={only === s.id ? 'on' : only ? 'off' : ''} aria-pressed={only === s.id} onClick={() => setOnly(only === s.id ? null : s.id)}><i style={{ background: color(s, i) }} className={s.dash ? 'dash' : ''} />{s.name}</button>)}
      </div>}
      {!p.plain && <div className="lc-acts"><button type="button" onClick={() => setTable(!table)} aria-expanded={table}>{table ? 'Hide numbers' : 'Numbers'}</button><button type="button" onClick={() => setBig(true)}>Larger</button></div>}
      {table && <div className="card tbl-wrap"><table className="tbl lc-tbl"><thead><tr><th>{names ? '' : 'When'}</th>{p.series.map((s) => <th key={s.id} className="num">{s.short ?? s.name}</th>)}</tr></thead>
        <tbody>{p.labels.map((l, i) => <tr key={i}><td>{l}</td>{p.series.map((s) => <td key={s.id} className="num">{s.values[i] == null ? '—' : p.fmt(s.values[i]!)}</td>)}</tr>)}</tbody></table></div>}
      {!p.plain && <dialog ref={dlg} className="lc-dlg" onClose={() => setBig(false)} onClick={(e) => { if (e.target === dlg.current) setBig(false); }}>
        {big && <div className="lc-dlg-in"><div className="lc-dlg-h"><b>{p.label}</b><button type="button" className="chip" onClick={() => setBig(false)}>Close</button></div>
          <Plot {...p} height={Math.max(260, Math.round((typeof innerHeight === 'number' ? innerHeight : 700) * 0.6))} only={only} color={color} many={many} />
          {names && <div className="lc-key">{p.series.map((s, i) => <button key={s.id} type="button" className={only === s.id ? 'on' : only ? 'off' : ''} aria-pressed={only === s.id} onClick={() => setOnly(only === s.id ? null : s.id)}><i style={{ background: color(s, i) }} />{s.name}</button>)}</div>}</div>}
      </dialog>}
    </figure>
  );
}

function Plot({ labels, series, fmt, label, height = 210, focus, refLine, invert, step, ticks, bands, marks, min, max, tip, onPick, picked, only, color, many }: LineChartProps & { only: string | null; color: (s: LineSeries, i: number) => string; many: boolean }) {
  const [box, W] = useWidth(); const uid = useId();
  const [hover, setHover] = useState<number | null>(null);
  const n = labels.length, sel = only ?? focus ?? null;
  const ends = series.length > 1 && series.length <= 10;
  const longest = Math.max(0, ...series.map((s) => (s.short ?? s.name).length));
  const L = 34, R = ends ? Math.round(Math.min(W * 0.36, 150, Math.max(46, longest * 6.3 + 14))) : 12, T = bands ? 20 : 10, B = 22, H = height;
  const all = series.flatMap((s) => s.values.filter((v): v is number => v != null)).concat(refLine ? [refLine.v] : []);
  const lo0 = min ?? Math.min(...all), hi0 = max ?? Math.max(...all);
  const pad = lo0 === hi0 ? Math.max(1, Math.abs(hi0) * 0.1) : 0, lo = lo0 - pad, hi = hi0 + pad;
  const x = useCallback((i: number) => L + (n < 2 ? 0 : (i / (n - 1)) * (W - L - R)), [n, W, R]);
  const y = (v: number) => { const t = (v - lo) / (hi - lo || 1); return invert ? T + t * (H - T - B) : H - B - t * (H - T - B); };
  const path = (s: LineSeries) => { let d = '', pen = false, py = 0; s.values.forEach((v, i) => { if (v == null) { pen = false; return; } const X = x(i).toFixed(1), Y = y(v); d += pen ? (step ? `H${X}V${Y.toFixed(1)}` : `L${X} ${Y.toFixed(1)}`) : `M${X} ${Y.toFixed(1)}`; pen = true; py = Y; }); void py; return d; };
  const yt = useMemo(() => niceTicks(lo, hi, H > 260 ? 6 : 4), [lo, hi, H]);
  // as many labels under the axis as fit
  const every = Math.max(1, Math.ceil((n * (labels.reduce((m, l) => Math.max(m, l.length), 1) * 6.4 + 10)) / Math.max(1, W - L - R)));
  const xt = ticks ?? labels.map((_, i) => i).filter((i) => i % every === 0);
  // names at the line ends, pushed apart so they never overlap
  const tags = useMemo(() => {
    if (!ends) return [];
    const t = series.map((s, i) => { let k = s.values.length - 1; while (k >= 0 && s.values[k] == null) k--; return k < 0 ? null : { s, i, k, y: y(s.values[k]!) }; }).filter((v): v is NonNullable<typeof v> => !!v).sort((a, b) => a.y - b.y).map((v) => ({ ...v, ly: v.y }));
    const gap = 13; for (let i = 1; i < t.length; i++) if (t[i].ly - t[i - 1].ly < gap) t[i].ly = t[i - 1].ly + gap;
    const over = t.length ? t[t.length - 1].ly - (H - B + 6) : 0; if (over > 0) { t[t.length - 1].ly -= over; for (let i = t.length - 2; i >= 0; i--) if (t[i + 1].ly - t[i].ly < gap) t[i].ly = t[i + 1].ly - gap; }
    return t;
  }, [series, W, H, lo, hi, ends]); // eslint-disable-line react-hooks/exhaustive-deps
  const at = (e: React.PointerEvent<SVGSVGElement>) => { const r = e.currentTarget.getBoundingClientRect(); const px = ((e.clientX - r.left) / r.width) * W; return Math.max(0, Math.min(n - 1, Math.round(((px - L) / Math.max(1, W - L - R)) * (n - 1)))); };
  const dim = (s: LineSeries) => !!only && s.id !== only;
  const order = [...series].map((s, i) => ({ s, i })).sort((a, b) => Number(a.s.id === sel) - Number(b.s.id === sel));
  const i = hover ?? picked ?? null;
  const rows = i == null ? [] : series.map((s, k) => ({ s, k, v: s.values[i] })).filter((r) => r.v != null && !dim(r.s)).sort((a, b) => (invert ? a.v! - b.v! : b.v! - a.v!));
  return (
    <div className="lc-plot" ref={box}>
      <svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} tabIndex={0}
        onPointerMove={(e) => setHover(at(e))} onPointerDown={(e) => { const k = at(e); setHover(k); onPick?.(k); }} onPointerLeave={(e) => { if (e.pointerType === 'mouse') setHover(null); }}
        onKeyDown={(e) => { if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return; e.preventDefault(); const k = Math.max(0, Math.min(n - 1, (i ?? (e.key === 'ArrowLeft' ? n : -1)) + (e.key === 'ArrowLeft' ? -1 : 1))); setHover(k); onPick?.(k); }} onBlur={() => setHover(null)}>
        {yt.map((v) => <g key={v} className="lc-grid"><line x1={L} x2={W - R} y1={y(v)} y2={y(v)} /><text x={L - 5} y={y(v) + 4} textAnchor="end">{fmt(v)}</text></g>)}
        {bands?.map((b, k) => <g key={k} className="lc-band">{b.from > 0 && <line x1={x(b.from)} x2={x(b.from)} y1={T - 6} y2={H - B} />}{(k === bands.length - 1 ? W - R : x(bands[k + 1].from)) - x(b.from) > b.name.length * 6 && <text x={x(b.from) + 4} y={T - 8}>{b.name}</text>}</g>)}
        {xt.map((k) => <text key={k} className="lc-x" x={x(k)} y={H - 6} textAnchor={k === 0 ? 'start' : k === n - 1 && !ends ? 'end' : 'middle'}>{labels[k]}</text>)}
        {refLine && <g className="lc-ref"><line x1={L} x2={W - R} y1={y(refLine.v)} y2={y(refLine.v)} /><text x={L + 4} y={y(refLine.v) - 4}>{refLine.name}</text></g>}
        {i != null && <line className="lc-cross" x1={x(i)} x2={x(i)} y1={T} y2={H - B} />}
        {order.map(({ s, i: k }) => <path key={`${uid}${s.id}`} d={path(s)} className={`lc-line ${s.id === sel ? 'sel' : ''} ${s.dash ? 'dash' : ''}`} style={{ stroke: color(s, k), opacity: dim(s) ? 0.18 : many && sel && s.id !== sel ? 0.55 : 1 }} />)}
        {marks?.map((m, k) => { const s = series.find((q) => q.id === m.id), v = s?.values[m.i]; return s && v != null && !dim(s) ? <circle key={k} cx={x(m.i)} cy={y(v)} r={m.big ? 5.5 : 4} className="lc-mark" style={{ fill: color(s, series.indexOf(s)) }}><title>{m.title}</title></circle> : null; })}
        {i != null && rows.map((r) => <circle key={r.s.id} cx={x(i)} cy={y(r.v!)} r={4.5} className="lc-mark" style={{ fill: color(r.s, r.k) }} />)}
        {tags.map((t) => <g key={t.s.id} className={`lc-end ${t.s.id === sel ? 'sel' : ''}`} style={{ opacity: dim(t.s) ? 0.3 : 1 }}>{Math.abs(t.ly - t.y) > 3 && <line x1={x(t.k) + 3} x2={W - R + 6} y1={t.y} y2={t.ly} style={{ stroke: color(t.s, t.i) }} />}<text x={W - R + 9} y={t.ly + 4}>{clip(t.s.short ?? t.s.name, Math.floor((R - 10) / 6.1))}</text></g>)}
      </svg>
      {i != null && (rows.length > 0 || tip) && <div className="lc-tip" style={x(i) > W / 2 ? { right: W - x(i) + 10 } : { left: x(i) + 10 }} role="status"><b>{labels[i]}</b>{rows.slice(0, 10).map((r) => <span key={r.s.id} className={r.s.id === sel ? 'sel' : ''}><i style={{ background: color(r.s, r.k) }} />{r.s.short ?? r.s.name}<em>{fmt(r.v!)}</em></span>)}{tip?.(i)}</div>}
    </div>
  );
}
const clip = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, Math.max(1, n - 1))}…`);
