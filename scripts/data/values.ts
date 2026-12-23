// Every weekly set of dynasty values since the end of 2021, from the DynastyProcess project's public history on GitHub
// (github.com/dynastyprocess/data, built from FantasyPros rankings). Only changed weeks are downloaded after the first run.
// DP_DIR points at folders of saved copies for testing without a connection.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { readCsv } from './csv.ts';
import { nflFile } from './source.ts';
import type { Ids } from './ids.ts';
import { valueBook, type ValueBook } from '../../src/lib/valueBook';

const REPO = 'https://github.com/dynastyprocess/data.git';
const FILES = { vals: 'files/values-players.csv', picks: 'files/values-picks.csv' } as const;
const CACHE = process.env.NFL_DIR ?? join(process.cwd(), '.data-cache');

function download(): string {
  const dir = process.env.DP_DIR; if (dir) return dir;
  const out = join(CACHE, 'dp'), git = join(CACHE, 'dp.git'), run = (...a: string[]) => execFileSync('git', ['--git-dir', git, ...a], { maxBuffer: 1 << 28 });
  if (!existsSync(git)) { execFileSync('git', ['clone', '--bare', '--filter=blob:none', '--single-branch', REPO, git], { stdio: 'inherit' }); run('config', 'gc.auto', '0'); } else run('fetch', '--filter=blob:none', 'origin', '+HEAD:refs/heads/latest');
  const head = existsSync(join(git, 'refs/heads/latest')) ? 'latest' : 'HEAD';
  for (const k of ['vals', 'picks'] as const) {
    mkdirSync(join(out, k), { recursive: true });
    const done = join(out, `${k}.txt`), seen = new Set(existsSync(done) ? readFileSync(done, 'utf8').split('\n') : []);
    for (const c of run('log', '--format=%H', '--since=2021-12-25', head, '--', FILES[k]).toString().trim().split('\n').reverse()) {
      if (seen.has(c)) continue; seen.add(c);
      const csv = run('show', `${c}:${FILES[k]}`).toString(), day = csv.match(/"?(20\d\d-\d\d-\d\d)"?/)?.[1]; if (day) writeFileSync(join(out, k, `${day}.csv`), csv);
    }
    writeFileSync(done, [...seen].join('\n'));
  }
  return out;
}

export interface DpValues { book: ValueBook; dates: string[]; series: Map<string, (number | null)[]> }
export async function loadValues(ids: Ids): Promise<DpValues> {
  const dir = download(), days = readdirSync(join(dir, 'vals')).filter((f) => f.endsWith('.csv')).map((f) => f.slice(0, 10)).sort();
  // FantasyPros ids to Sleeper's, then the same name and position when exactly one player fits
  const fp = new Map<string, string>(), b = await nflFile('ids'); if (b) for (const r of readCsv(b, ['fantasypros_id', 'sleeper_id'] as const)) if (r.fantasypros_id && r.fantasypros_id !== 'NA' && r.sleeper_id && r.sleeper_id !== 'NA') fp.set(r.fantasypros_id, r.sleeper_id);
  const plain = (n: string) => n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[.'’]/g, '').replace(/\b(jr|sr|ii|iii|iv|v)\b/g, '').replace(/[^a-z]+/g, ' ').trim();
  const byName = new Map<string, string[]>(); for (const [id, n] of ids.name) { const k = `${plain(n)}|${ids.pos.get(id) ?? ''}`; byName.set(k, [...(byName.get(k) ?? []), id]); }
  const players = new Map<string, (number | null)[]>(), picks = new Map<string, (number | null)[]>();
  days.forEach((d, i) => {
    for (const r of readCsv(readFileSync(join(dir, 'vals', `${d}.csv`)), ['player', 'pos', 'value_2qb', 'fp_id'] as const)) {
      const c = byName.get(`${plain(r.player)}|${r.pos}`), id = fp.get(r.fp_id) ?? (c?.length === 1 ? c[0] : undefined); if (!id) continue;
      let l = players.get(id); if (!l) players.set(id, (l = Array(days.length).fill(null))); l[i] = Number(r.value_2qb) || 0;
    }
    const f = join(dir, 'picks', `${d}.csv`); if (existsSync(f)) for (const r of readCsv(readFileSync(f), ['player', 'ecr_2qb'] as const)) {
      let l = picks.get(r.player); if (!l) picks.set(r.player, (l = Array(days.length).fill(null)));
      l[i] = Math.round(10500 * Math.exp(-0.0235 * Number(r.ecr_2qb))); // the project's own formula from ranking to value
    }
  });
  // for a few weeks every February the source prices picks by a different method that makes seconds and thirds look four to
  // twenty times too dear (and one week in January 2022 is broken outright). Those days take the nearest good day's prices.
  const avg = (i: number, r: number) => { const l = [...picks].filter(([n]) => n.startsWith(`${days[i].slice(0, 4)} Pick ${r}.`)).map(([, v]) => v[i]).filter((v): v is number => v != null); return l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0; };
  const odd = days.map((_, i) => { const a = avg(i, 1), b = avg(i, 2); return a > 0 && (b / a > 0.25 || a < 1500); });
  for (const l of picks.values()) { const good = l.map((v, i) => (v != null && !odd[i] ? i : -1)).filter((i) => i >= 0); if (good.length) odd.forEach((o, i) => { if (o && l[i] != null) l[i] = l[good.reduce((a, b) => (Math.abs(b - i) < Math.abs(a - i) ? b : a))]; }); }
  // one bad week in the source (a position left out, two players mixed up) shouldn't make or break a decision: a value that
  // jumps far away from the weeks around it and straight back takes their middle value
  for (const l of [...players.values(), ...picks.values()]) { const o = [...l]; for (let i = 1; i < l.length - 1; i++) { const near = o.slice(Math.max(0, i - 2), i + 3).map((v) => v ?? 0), mid = [...near].sort((a, b) => a - b)[Math.floor(near.length / 2)], v = o[i] ?? 0; if (Math.abs(v - mid) > 1200 && Math.abs(v - mid) > 0.3 * Math.max(v, mid)) l[i] = mid; } }
  return { book: valueBook(days.map((d) => Date.parse(`${d}T12:00:00Z`)), players, picks), dates: days, series: players };
}
