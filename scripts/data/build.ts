// The league's data job. Builds small files the site reads: every scoring play of every GLDL week, weekly points for
// every NFL player, thousands of alternate schedules and more (see the list at the bottom). Run by hand with
// `npm run data`, or every week by the free GitHub job in .github/workflows/data.yml. Nothing here writes to Sleeper or to the league database.
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createHash } from 'node:crypto';
import { seasons, sleeper, nflFile, type LeagueSeason } from './source.ts';
import { loadIds, type Ids } from './ids.ts';
import { scorePlays, type Game, type Play } from './plays.ts';
import { nflSeason } from './nfl.ts';
import { league } from './league.ts';
import { simulateUniverse, type Universe } from '../../src/lib/universe';
import { uniInput } from '../../src/lib/universeData';
import type { NflFile, ProjFile } from '../../src/lib/nfl';
import { loadValues } from './values.ts';
import { decisions } from './decisions.ts';

import { ROOT_LEAGUE_ID as ROOT } from '../../src/data/league';
const SIMS = Number(process.env.SIMS ?? 10_000);
const OUT = process.env.DATA_OUT ?? join(process.cwd(), 'public', 'data');
const files: Record<string, string> = {};
export function put(name: string, body: unknown) {
  const s = JSON.stringify(body), at = join(OUT, name);
  mkdirSync(dirname(at), { recursive: true });
  if (!existsSync(at) || readFileSync(at, 'utf8') !== s) writeFileSync(at, s);
  files[name] = createHash('sha1').update(s).digest('hex').slice(0, 10);
}
interface M { roster_id: number; matchup_id: number | null; points: number; custom_points?: number | null; starters: string[] | null; players: string[] | null; players_points: Record<string, number> | null }
const h = (x: number) => Math.round(x * 100);

/** One week of scoring plays for players on GLDL rosters. Every play of a starter; for the bench, only plays worth 5 or
 *  more. What's left between the plays and Sleeper's official points (stat corrections, bench odds and ends) lands
 *  as one last entry when the player's game ends, so every total finishes exactly on Sleeper's number. */
export function weekPlays(season: string, week: number, ms: M[], plays: Play[], games: Game[]) {
  const official = new Map<string, number>(), starting = new Set<string>();
  for (const m of ms) { for (const [p, v] of Object.entries(m.players_points ?? {})) official.set(p, v); for (const p of m.starters ?? []) if (p && p !== '0') starting.add(p); }
  const gs = games.filter((g) => g.week === week).sort((a, b) => a.kick - b.kick || a.id.localeCompare(b.id));
  if (!gs.length) return null;
  const base = Math.floor(gs[0].kick / 1000), gi = new Map(gs.map((g, i) => [g.id, i]));
  const ids: string[] = [], at = new Map<string, number>();
  const ix = (p: string) => { let i = at.get(p); if (i == null) { i = ids.length; ids.push(p); at.set(p, i); } return i; };
  const sum = new Map<string, number>(), lastG = new Map<string, number>();
  const out: (number | string | (number | string)[])[][] = [];
  for (const p of plays.filter((x) => x.week === week).sort((a, b) => a.ts - b.ts)) {
    const keep = p.parts.filter((x) => official.has(x.pid) && (starting.has(x.pid) || Math.abs(x.pts) >= 5));
    for (const x of p.parts) if (official.has(x.pid)) lastG.set(x.pid, gi.get(p.game)!);
    if (!keep.length) continue;
    for (const x of keep) sum.set(x.pid, (sum.get(x.pid) ?? 0) + h(x.pts));
    const row: (number | string | (number | string)[])[] = [Math.round(p.ts / 1000) - base, gi.get(p.game)!, p.q, p.clk, keep.flatMap((x) => [ix(x.pid), h(x.pts), x.c, x.yds])];
    if (p.td && (p.actor || p.passer || p.how)) row.push(p.how ? [p.actor ?? '', p.passer ?? '', p.how] : [p.actor ?? '', p.passer ?? '']);
    out.push(row);
  }
  // final adjustments
  const team = new Map<string, number>(); gs.forEach((g, i) => { team.set(g.home, i); team.set(g.away, i); });
  const adj = new Map<number, (number | string)[]>();
  for (const [pid, v] of official) {
    const d = h(v) - (sum.get(pid) ?? 0); if (!d) continue;
    const g = lastG.get(pid) ?? team.get(pid) ?? gs.length - 1;
    adj.set(g, [...(adj.get(g) ?? []), ix(pid), d, 'z', 0]);
  }
  for (const [g, parts] of adj) out.push([Math.round(gs[g].end / 1000) - base + 60, g, 4, '0:00', parts]);
  out.sort((a, b) => (a[0] as number) - (b[0] as number));
  return { v: 1, season, week, base, games: gs.map((g) => [g.home, g.away, Math.floor(g.kick / 1000) - base, Math.floor(g.end / 1000) - base, g.hs, g.as]), ids, plays: out };
}

/** Each player's best plays of the season, by the points they were worth under that season's rules. Only players who were
 *  on a GLDL roster that season, and never the opening credit or the points a defense loses as others score. */
export function bigPlays(season: string, plays: Play[], games: Game[], rostered: Set<string>, lastWeek: number, keep = 6) {
  const at = new Map(games.map((g) => [g.id, `${g.away}@${g.home}`])), by = new Map<string, (number | string)[][]>();
  for (const p of plays) {
    if (p.week > lastWeek) continue;
    for (const x of p.parts) {
      if (x.pts < 2 || x.c === 'a' || x.c === 'z' || !rostered.has(x.pid)) continue;
      const other = x.c === 'C' || x.c === 'c' ? p.passer ?? '' : x.c === 'P' || x.c === 'p' ? p.actor ?? '' : '';
      const row = [p.week, p.q, p.clk, h(x.pts), x.c, x.yds, at.get(p.game) ?? '', other]; const l = by.get(x.pid); if (l) l.push(row); else by.set(x.pid, [row]);
    }
  }
  return { v: 1, season, week: lastWeek, p: Object.fromEntries([...by].map(([pid, l]) => [pid, l.sort((a, b) => (b[3] as number) - (a[3] as number) || (b[5] as number) - (a[5] as number)).slice(0, keep)])) };
}

async function buildSeason(s: LeagueSeason, ids: Ids) {
  // every week's rosters: who was on a GLDL team, and the last week with results
  const weeks = new Map<number, M[]>(), rostered = new Set<string>();
  for (let w = 1; w <= 17; w++) { const ms = await sleeper<M[]>(`/league/${s.id}/matchups/${w}`); if (!ms?.some((m) => (m.points ?? 0) > 0)) continue; weeks.set(w, ms); for (const m of ms) for (const p of m.players ?? []) rostered.add(p); }
  if (!weeks.size) return;
  const data = await nflSeason(s, ids, rostered, Math.max(...weeks.keys()));
  if (data) { put(`nfl/${s.season}.json`, data.nfl); put(`proj/${s.season}.json`, data.proj); }
  const pbp = await nflFile('pbp', s.season);
  if (!pbp) return;
  const { plays, games } = scorePlays(pbp, s.league.scoring_settings, ids);
  put(`big/${s.season}.json`, bigPlays(s.season, plays, games, rostered, Math.max(...weeks.keys())));
  for (const [w, ms] of weeks) {
    const wp = weekPlays(s.season, w, ms, plays, games);
    if (wp) put(`plays/${s.season}-${String(w).padStart(2, '0')}.json`, wp);
  }
}

async function main() {
  const only = process.env.SEASONS?.split(',');
  const all = await seasons(ROOT);
  const ids = await loadIds(all.map((s) => s.season));
  for (const s of all) if (!only || only.includes(s.season)) { const t = Date.now(); await buildSeason(s, ids); console.log(s.season, `${Date.now() - t} ms`); }
  // the parts that need whole seasons, worked out with the site's own code
  const L = await league(ROOT);
  for (const s of L.all.seasons) if (!only || only.includes(s.season)) { const U = uniInput(L.all, s.season); if (!U) continue; const t = Date.now(); put(`universe/${s.season}.json`, simulateUniverse(U, SIMS)); console.log(`${s.season} schedules`, `${Date.now() - t} ms`); }
  if (!only) {
    // every past decision, against what was known that day
    const t = Date.now(), read = <T,>(name: string) => { const at = join(OUT, name); return existsSync(at) ? (JSON.parse(readFileSync(at, 'utf8')) as T) : null; }, map = <T,>(dir: string) => new Map(all.flatMap((s) => { const f = read<T>(`${dir}/${s.season}.json`); return f ? [[s.season, f] as const] : []; }));
    await decisions(L, await loadValues(ids), map<NflFile>('nfl'), map<ProjFile>('proj'), [...map<Universe>('universe').values()], put, new Date().toISOString().slice(0, 10), Math.min(SIMS, 2000), ids); console.log('decisions', `${Date.now() - t} ms`);
  }
  put('index.json', { v: 1, built: new Date().toISOString(), files: Object.fromEntries(Object.entries(files).sort()) });
}
await main();
