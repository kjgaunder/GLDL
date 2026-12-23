// Tap a number in any table: what it is, where it ranks in the table, and how far it is from the average. Works from the
// column's own sort value and the text on screen, so every table gets it without extra setup.
import { ordinal } from './format';

export interface CellFacts { /** "3rd highest of 10" */ rank: string | null; avg: string | null; /** "+214" */ diff: string | null }
const parse = (t: string) => { const m = t.replace(/[,\s]/g, '').replace(/[−–]/g, '-').match(/^[+]?(-?\d*\.?\d+)(%?)/); return m ? { n: Number(m[1]), pct: !!m[2], dec: (m[1].split('.')[1] ?? '').length, bare: /^-?\./.test(m[1]), plus: /^[+]/.test(t.trim()), rest: t.replace(/[,\s]/g, '').slice(m[0].length) } : null; };

/** `text` is what the cell shows, `v` what the column sorts on, `all` every row's value. */
export function cellFacts(text: string, v: number | string | null | undefined, all: (number | string | null | undefined)[]): CellFacts {
  const none = { rank: null, avg: null, diff: null }; if (typeof v !== 'number' || !Number.isFinite(v)) return none;
  const l = all.filter((x): x is number => typeof x === 'number' && Number.isFinite(x)); if (l.length < 3) return none;
  const up = l.filter((x) => x > v + 1e-9).length, same = l.filter((x) => Math.abs(x - v) < 1e-9).length, flat = same === l.length, rank = flat ? null : `${same > 1 ? 'tied for ' : ''}${up === 0 ? 'highest' : up + same === l.length ? 'lowest' : `${ordinal(up + 1)} highest`} of ${l.length}`;
  // only average numbers that mean on screen what they mean in the sort: a record like 11–3 or a week number has no average
  const p = parse(text.trim()), scale = !p ? 0 : Math.abs(p.n - v) <= Math.max(0.51 * 10 ** -p.dec, Math.abs(v) * 0.006) ? 1 : p.pct && Math.abs(p.n - v * 100) <= 0.51 * 10 ** -p.dec ? 100 : 0;
  if (!p || !scale || /^[–-]?\d/.test(p.rest) || flat) return { ...none, rank };
  const mean = l.reduce((s, x) => s + x, 0) / l.length, dec = Math.max(p.dec, Math.abs(mean * scale) < 20 && !p.pct ? Math.min(2, p.dec + 1) : p.dec), say = (x: number) => { const t = x.toFixed(dec), z = Number(t) === 0 ? (0).toFixed(dec) : t; const g = p.bare ? z.replace(/^(-?)0\./, '$1.') : Math.abs(x) >= 10000 ? x.toLocaleString(undefined, { maximumFractionDigits: dec, minimumFractionDigits: dec }) : z; return `${g.replace('-', '−')}${p.pct ? '%' : ''}`; };
  // worked out from the numbers on screen, so it always adds up for whoever checks it
  const d = Number((p.n - Number((mean * scale).toFixed(dec))).toFixed(dec));
  return { rank, avg: `${p.plus && mean > 0 ? '+' : ''}${say(mean * scale)}`, diff: d === 0 ? 'right at it' : `${say(Math.abs(d))} ${d > 0 ? 'above' : 'below'}` };
}
