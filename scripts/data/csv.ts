// Small, fast CSV reader for the nflverse files (up to ~130 MB unzipped, 372 columns): it walks the bytes once
// and only makes strings for the columns asked for.
import { gunzipSync } from 'node:zlib';

const COMMA = 44, QUOTE = 34, NL = 10, CR = 13;

/** Every row as an object with only the wanted columns ('' when empty). */
export function readCsv<K extends string>(raw: Buffer, want: readonly K[]): Record<K, string>[] {
  const buf = raw[0] === 0x1f && raw[1] === 0x8b ? gunzipSync(raw) : raw;
  const out: Record<K, string>[] = [];
  let i = 0, col = 0, start = 0, quoted = false, esc = false;
  const n = buf.length;
  const field = (s: number, e: number, q: boolean, x: boolean) => {
    if (q) { s++; e--; }
    const v = e > s ? buf.toString('utf8', s, e) : '';
    return x ? v.replace(/""/g, '"') : v;
  };
  // header
  const head: string[] = [];
  for (; i <= n; i++) {
    const c = i === n ? NL : buf[i];
    if (c === QUOTE) { quoted = !quoted; continue; }
    if (!quoted && (c === COMMA || c === NL)) {
      const e = buf[i - 1] === CR && c === NL ? i - 1 : i;
      head.push(field(start, e, buf[start] === QUOTE, false)); start = i + 1;
      if (c === NL) { i++; break; }
    }
  }
  const at = new Array<K | undefined>(head.length);
  for (const k of want) { const j = head.indexOf(k); if (j >= 0) at[j] = k; }
  let row = {} as Record<K, string>; for (const k of want) row[k] = '';
  const blank = { ...row };
  start = i; col = 0; quoted = false;
  let wasQuoted = false;
  for (; i <= n; i++) {
    const c = i === n ? NL : buf[i];
    if (c === QUOTE) { if (!quoted) { if (i === start) { quoted = true; wasQuoted = true; } } else if (buf[i + 1] === QUOTE) { esc = true; i++; } else quoted = false; continue; }
    if (quoted) continue;
    if (c === COMMA || c === NL) {
      const k = at[col];
      if (k !== undefined) { const e = c === NL && buf[i - 1] === CR ? i - 1 : i; row[k] = field(start, e, wasQuoted, esc); }
      col++; start = i + 1; wasQuoted = false; esc = false;
      if (c === NL) { if (col > 1) out.push(row); row = { ...blank }; col = 0; }
    }
  }
  return out;
}
