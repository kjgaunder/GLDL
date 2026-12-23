// Time bombs: every older player who fell off for good since the league began, who was holding him and who had moved on, and
// how long the fuse is on the ones still producing. The forecast learns from every NFL season since 1999 (nflverse's season
// totals, in PPR scoring); from 2022 on, points are GLDL's own, from Sleeper. Rules: src/lib/bombMath.ts.
import { indexLines } from '../../src/lib/scoring';
import type { SStatLine } from '../../src/lib/sleeper';
import type { GmIn, GmTools } from '../../src/lib/gm';
import type { BombFile, Out, Ticking, WentOff } from '../../src/lib/bombs';
import { ahead, alike, AHEAD, BACK, best, BPOS, byAge, FALL, FULL, forecast, goneAt, OLD, signs, SOME, usual, within, type At, type BPos, type Line, type Row } from '../../src/lib/bombMath';
import { readCsv } from './csv.ts';
import type { Ids } from './ids.ts';
import { nflFile, sleeper } from './source.ts';

const FIRST = 1999, Y = 365.25 * 864e5, DAY = 864e5, r1 = (x: number) => Math.round(x * 10) / 10, r2 = (x: number) => Math.round(x * 100) / 100, r3 = (x: number) => Math.round(x * 1000) / 1000;
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0), isPos = (p: string): p is BPos => BPOS.includes(p as BPos);

export async function bombs(G: GmIn, T: GmTools, ids: Ids, rosters: Map<string, number>, put: (name: string, body: unknown) => void, built: string) {
  const leagues = [...G.seasons].sort((a, b) => a.season.localeCompare(b.season)), cur = Number(leagues[leagues.length - 1].season), start = Number(leagues[0].season);
  const lines = new Map<number, Map<string, Line>>(), pos = new Map<string, BPos>(), name = new Map<string, string>(), born = new Map<string, number>();
  const file = (y: number, l: [string, BPos, number, number][]) => { // points a game, and rank among players with enough games
    const m = new Map<string, Line>(); for (const [id, p, g, pts] of l) { if (!pos.has(id)) pos.set(id, p); if (g > 0) m.set(id, { g, ppg: pts / g, rk: 999 }); }
    for (const p of BPOS) [...m].filter(([id, x]) => pos.get(id) === p && x.g >= FULL).sort((a, b) => b[1].ppg - a[1].ppg).forEach(([, x], i) => { x.rk = i + 1; });
    lines.set(y, m);
  };
  const key = (gsis: string) => ids.gsis.get(gsis) ?? gsis;
  // the league's seasons from Sleeper, in that season's scoring; everything before from nflverse
  for (const s of leagues) { const l = (await sleeper<SStatLine[]>(`/stats/nfl/${s.season}`)) ?? []; file(Number(s.season), [...indexLines(l, s.league.scoring_settings ?? {})].flatMap(([id, x]) => { const p = G.pos(id)[0] ?? ''; return isPos(p) ? [[id, p, Number(x.line.stats?.gp ?? 0), x.pts] as [string, BPos, number, number]] : []; })); }
  for (let y = FIRST; y < start; y++) {
    const b = await nflFile('season', String(y)); if (!b) throw new Error(`no ${y} season totals`);
    file(y, readCsv(b, ['player_id', 'player_display_name', 'position', 'games', 'fantasy_points_ppr'] as const).flatMap((r) => { const p = r.position === 'FB' ? 'RB' : r.position; if (!isPos(p)) return []; const id = key(r.player_id); name.set(id, r.player_display_name); return [[id, p, Number(r.games), Number(r.fantasy_points_ppr || 0)] as [string, BPos, number, number]]; }));
  }
  const people = await nflFile('players'); if (people) for (const r of readCsv(people, ['gsis_id', 'birth_date', 'display_name'] as const)) if (r.gsis_id && r.birth_date) { const id = key(r.gsis_id), t = Date.parse(r.birth_date); if (t) born.set(id, t); if (!name.has(id)) name.set(id, r.display_name); }
  for (const id of pos.keys()) { const b = G.born(id); if (b) born.set(id, b); }
  const at: At = (id, y) => lines.get(y)?.get(id), ageIn = (id: string, y: number) => { const b = born.get(id); return b ? (Date.UTC(y, 8, 10) - b) / Y : NaN; };

  // the season the fuses are read from: this one once it's six weeks old. `seen` is the last season that's completely over.
  const done = G.nfl.get(String(cur))?.week ?? 0, t = done >= SOME ? cur : cur - 1, over = done >= 17, seen = t === cur && !over ? cur - 1 : t, most = Math.max(1, ...[...(lines.get(t)?.values() ?? [])].map((x) => x.g)), scale = seen === t ? 1 : 16 / Math.min(16, most);
  const rows: Row[] = [], odds = {} as BombFile['odds'], fall = Object.fromEntries(BPOS.map((p) => [p, { fell: 0, back: 0 }])) as Record<BPos, { fell: number; back: number }>;
  for (let y = FIRST + 1; y <= seen; y++) for (const id of new Set([...(lines.get(y)?.keys() ?? []), ...(lines.get(y - 1)?.keys() ?? [])])) {
    const p = pos.get(id)!, age = ageIn(id, y); if (!(age > 18)) continue; const s = signs(at, id, p, age, y); if (!s && !usual(at, id, p, y)) continue;
    const before = usual(at, id, p, y), now = at(id, y);
    if (before && now && now.g >= SOME && now.ppg <= FALL * before.ppg) { if (Math.floor(age) >= OLD[p] && y + 2 <= seen) { fall[p].fell++; if (best(at, id, y + 1, y + 2) >= BACK * before.ppg) fall[p].back++; } continue; }
    if (s) rows.push({ id, pos: p, t: y, age, u: s.u, x: s.x, gone: goneAt(at, id, s.u, y, seen - 1), seen: seen - 1 });
  }
  const F = forecast(rows), old = rows.filter((r) => Math.floor(r.age) >= OLD[r.pos]);
  for (const p of BPOS) { const l = old.filter((r) => r.pos === p); odds[p] = { n: l.filter((r) => within(r, 1) != null).length, by: Array.from({ length: AHEAD }, (_, i) => { const k = l.map((r) => within(r, i + 1)).filter((v) => v != null); return r3(mean(k as number[])); }), ...fall[p] }; }

  // ---- still ticking: on a GLDL roster today, old enough, and still worth starting ----
  const asOf = G.now, now: Ticking[] = [], avgSnaps = (id: string, y: number) => { const x = G.nfl.get(String(y))?.p[id]; if (!x) return null; const l = x.sn.filter((v, i): v is number => v != null && x.st[i] === 'p'); return l.length >= 3 ? Math.round(mean(l)) : null; };
  for (const [id, rid] of rosters) {
    const p = pos.get(id); if (!p) continue; const age = ageIn(id, t); if (!(Math.floor(age) >= OLD[p])) continue; const s = signs(at, id, p, age, t, scale); if (!s || s.fell) continue; const c = at(id, t);
    now.push({ p: id, pos: p, age: Math.floor(age), rid, usual: r1(s.u), ppg: c && c.g >= 1 ? r1(c.ppg) : null, g: c?.g ?? 0, rk: c && c.rk < 999 ? c.rk : null, missed: Math.max(0, most - (c?.g ?? 0)), last: at(id, t - 1) ? r1(at(id, t - 1)!.ppg) : null, gone: ahead(F, p, s.x).map(r2),
      like: alike(old, { id, pos: p, age, u: s.u, x: s.x }).map((r) => ({ n: ids.name.get(r.id) ?? name.get(r.id) ?? r.id, s: r.t, age: Math.floor(r.age), u: r1(r.u), next: at(r.id, r.t + 1) ? r1(at(r.id, r.t + 1)!.ppg) : null, off: r.gone })),
      snaps: [avgSnaps(id, t - 1), avgSnaps(id, t)], worth: [Math.round(G.book.at(id, asOf - Y)), Math.round(G.book.at(id, asOf))] });
  }

  // ---- went off, and who was holding him ----
  const off: WentOff[] = [], alarms: WentOff[] = [], kick = (y: number) => G.week(String(y), 1)?.from ?? Date.UTC(y, 8, 8), close = (y: number) => G.week(String(y), 17)?.to ?? Date.UTC(y + 1, 0, 8);
  const context = (id: string, p: BPos, c: number, u: { ppg: number; rk: number }): WentOff | null => {
    // the team that had him for most of that season, and everyone who moved on from him in the year before (or during it)
    const wk = new Map<number, number>(); for (const w of G.wr) if (w.season === String(c) && w.players.includes(id)) wk.set(w.roster, (wk.get(w.roster) ?? 0) + 1);
    const first = G.ledger.holder(`player:${id}`, kick(c)), rid = [...wk].sort((a, b) => b[1] - a[1] || Number(b[0] === first) - Number(a[0] === first))[0]?.[0] ?? first, held = rid == null ? '' : T.mgr(String(c), rid), out: Out[] = [];
    for (const e of G.events) for (const l of e.legs) {
      if (l.asset !== `player:${id}` || l.from == null || e.ts < kick(c) - 365 * DAY || e.ts > close(c)) continue; const m = T.mgr(e.season, l.from); if (!m || m === held || (e.kind !== 'trade' && e.ts > kick(c))) continue;
      const trade = e.kind === 'trade', got = trade ? e.legs.filter((x) => x.to === l.from).map((x) => x.asset) : [], v = Math.round(G.book.at(id, e.ts)); if (!trade && v < 100) continue;
      out.push({ m, ts: e.ts, id: trade ? e.id : null, to: l.to == null ? '' : T.mgr(e.season, l.to), got, v, gv: Math.round(got.reduce((s, a) => s + T.thenOf(a, e.ts), 0)) });
    }
    if (!held && !out.some((o) => o.id)) return null; // nobody in GLDL was caught with him or sold him in time
    const x = at(id, c), f = G.nfl.get(String(c))?.p[id], hurt = f ? [...f.st].filter((q) => q === 'r' || q === 'o').length : 0, part = f?.inj?.length ? [...f.inj].sort((a, b) => b[1] - b[0] - (a[1] - a[0]))[0][2] : '', later = c + 1 <= t ? best(at, id, c + 1, t) : 0;
    return { p: id, pos: p, s: String(c), age: Math.floor(ageIn(id, c)), usual: r1(u.ppg), rk: u.rk, ppg: x ? r1(x.ppg) : null, g: x?.g ?? 0, after: x && x.rk < 999 ? x.rk : null, since: c + 1 <= t ? r1(later) : null, open: c + 1 > seen, held, rid: rid ?? null, out: out.sort((a, b) => a.ts - b.ts),
      worth: [Math.round(G.book.at(id, kick(c))), Math.round(G.book.at(id, Math.min(asOf, kick(c) + Y)))], ...(hurt >= 4 ? { hurt: `${hurt} weeks${part ? `, ${part.toLowerCase()}` : ''}` } : {}) };
  };
  for (const [id, p] of pos) {
    let blew = false;
    for (let c = start; c <= t && !blew; c++) {
      if (!(Math.floor(ageIn(id, c)) >= OLD[p])) continue; const u = usual(at, id, p, c); if (!u) continue; const x = at(id, c), live = c > seen;
      if (live && (!x || x.g < SOME)) continue; // hurt this season: too early to say
      if (best(at, id, c, c + 1) <= FALL * u.ppg) { const w = context(id, p, c, u); if (!w) { blew = true; continue; } let y = c + 2; for (; y <= t; y++) { const z = at(id, y); if (z && z.g >= FULL && z.ppg >= BACK * u.ppg) break; } if (y <= t) alarms.push({ ...w, back: String(y) }); else off.push(w); blew = true; }
      else if (c < t && ((x && x.g >= 4 && x.ppg <= FALL * u.ppg) || !x || x.g < SOME)) { const y = [c + 1, c + 2].find((k) => { const z = at(id, k); return z && k <= t && z.g >= FULL && z.ppg >= BACK * u.ppg; }), w = y ? context(id, p, c, u) : null; if (w) alarms.push({ ...w, back: String(y) }); }
    }
  }
  // someone who already went off isn't ticking any more, even when he still starts now and then
  const blown = new Set(off.map((x) => x.p)), size = (x: WentOff) => x.worth[0], f: BombFile = { v: 1, built, season: String(t), week: done, from: FIRST + 1, seen, odds, ages: Object.fromEntries(BPOS.map((p) => [p, byAge(rows, p, p === 'QB' ? 25 : 22, 40).map(([a, s, n]) => [a, r2(s), n])])) as BombFile['ages'], test: F.test.map(([a, b, n, s, w]) => [a, b, n, r2(s), r2(w)]), now: now.filter((x) => !blown.has(x.p)).sort((a, b) => b.gone[1] - a.gone[1]), off: off.sort((a, b) => b.s.localeCompare(a.s) || size(b) - size(a)), alarms: alarms.sort((a, b) => b.s.localeCompare(a.s) || size(b) - size(a)) };
  put('bombs.json', f);
  return f;
}
