// Runs before every Netlify build (npm "prebuild"). Downloads nflverse's free copy of OverTheCap's contract
// list and writes public/contracts.json with only what the site uses: the last season of each player's
// current NFL deal. If the download fails, the old file (if any) is kept and the build carries on; the site
// then simply shows no contract-year notes. No keys, no scraping. Reading the file needs the hyparquet dev packages.
import { writeFileSync, existsSync, readFileSync } from 'node:fs';

const BASE = 'https://github.com/nflverse/nflverse-data/releases/download/contracts/historical_contracts';
const OUT = new URL('../public/contracts.json', import.meta.url);

export function norm(name) {
  return String(name ?? '').toLowerCase().replace(/[.'’]/g, '').replace(/\b(jr|sr|ii|iii|iv|v)\b/g, '').replace(/[^a-z]+/g, ' ').trim();
}

/** The last season of a deal: the last year on its salary schedule with a real salary (void years carry
 *  no base salary). Falls back to year signed + length - 1. Active deals only. */
export function lastSeason(r) {
  const yrs = (r.season_history ?? []).map((y) => ({ y: Number(y?.year), base: Number(y?.base_salary ?? 0) })).filter((y) => Number.isFinite(y.y) && y.y > 1990);
  const paid = yrs.filter((y) => y.base > 0).map((y) => y.y);
  if (paid.length) return Math.max(...paid);
  const ys = Number(r.year_signed), n = Number(r.years);
  return ys && n ? ys + n - 1 : null;
}

export function summarize(rows) {
  const byGsis = {}, byName = {}, dupes = new Set();
  for (const r of rows) {
    if (!r.is_active) continue;
    const last = lastSeason(r); if (!last) continue;
    if (r.gsis_id) byGsis[r.gsis_id] = last;
    const k = `${norm(r.player)}|${String(r.position ?? '').toUpperCase()}`;
    if (byName[k] != null && byName[k] !== last) dupes.add(k);
    byName[k] = last;
  }
  for (const k of dupes) delete byName[k]; // two active deals under one name: too risky to guess
  return { byGsis, byName };
}

async function load() {
  if (process.env.CONTRACTS_FILE) { const b = readFileSync(process.env.CONTRACTS_FILE); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); }
  const res = await fetch(`${BASE}.parquet`, { redirect: 'follow' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.arrayBuffer();
}

async function main() {
  let file;
  try { file = await load(); } catch (e) { console.warn(`[contracts] download failed (${e.message}); ${existsSync(OUT) ? 'keeping the old file' : 'no contract-year notes this build'}`); return; }
  let parquetReadObjects, compressors;
  try { ({ parquetReadObjects } = await import('hyparquet')); ({ compressors } = await import('hyparquet-compressors')); }
  catch { console.warn('[contracts] hyparquet isn’t installed (dev packages skipped?); no contract-year notes this build'); return; }
  const rows = await parquetReadObjects({ file, compressors, columns: ['player', 'position', 'is_active', 'year_signed', 'years', 'gsis_id', 'season_history'] });
  const s = summarize(rows);
  const n = Object.keys(s.byGsis).length;
  if (n < 500) { console.warn(`[contracts] only ${n} active deals found; not writing (format may have changed)`); return; }
  writeFileSync(OUT, JSON.stringify({ source: 'OverTheCap via nflverse', fetched: new Date().toISOString().slice(0, 10), ...s }));
  console.log(`[contracts] wrote ${n} active deals`);
}

if (import.meta.url === `file://${process.argv[1]}`) main().catch((e) => console.warn('[contracts] skipped:', e.message));
