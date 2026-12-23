// The parts of the data job that look back at decisions: grades and calls (lib/gm), the ones that got away (lib/regret),
// rebuilt rosters (lib/rebuilt), injuries (lib/injuryTax), nemeses (lib/nemesis), each player's value over time, and the
// discoveries that connect them (lib/discover).
import { playerName, playerPositions } from '../../src/lib/allData';
import { buildLedger } from '../../src/lib/ledger';
import { buildGm, gmTools, managersOf, type GmIn } from '../../src/lib/gm';
import { regretLeague, regrets } from '../../src/lib/regret';
import { rebuild } from '../../src/lib/rebuilt';
import { injuryTax } from '../../src/lib/injuryTax';
import { nemeses, trimNemeses } from '../../src/lib/nemesis';
import { uniInput } from '../../src/lib/universeData';
import type { Universe } from '../../src/lib/universe';
import { discover } from '../../src/lib/discover';
import type { NflFile, ProjFile } from '../../src/lib/nfl';
import type { League } from './league.ts';
import type { DpValues } from './values.ts';
import { aging } from './aging.ts';
import { sleeper } from './source.ts';
import { bombs } from './bombs.ts';
import type { BombFile } from '../../src/lib/bombs';
import type { Ids } from './ids.ts';

export async function decisions(L: League, V: DpValues, nfl: Map<string, NflFile>, proj: Map<string, ProjFile>, unis: Universe[], put: (name: string, body: unknown) => void, built: string, sims: number, ids: Ids) {
  const { all, moves, players } = L, times = new Map<string, { from: number; to: number }>();
  // each NFL week from its first kickoff to the end of its last game
  for (const s of all.seasons) for (const g of (await sleeper<{ week: number; date: string }[]>(`/schedule/nfl/regular/${s.season}`)) ?? []) { const a = Date.parse(`${g.date}T17:00:00Z`), b = Date.parse(`${g.date}T23:59:00Z`) + 6 * 3600e3, k = `${s.season}|${g.week}`, o = times.get(k); times.set(k, o ? { from: Math.min(o.from, a), to: Math.max(o.to, b) } : { from: a, to: b }); }
  const week = (s: string, w: number) => times.get(`${s}|${w}`) ?? null, cur = all.seasons[0], rosters = (t: { rosterId: number }[]) => t.map((x) => x.rosterId);
  const picks = [...all.seasons.map((s) => ({ season: s.season, rosters: rosters(s.teams), rounds: 7 })), ...[1, 2, 3].map((k) => ({ season: String(Number(cur.season) + k), rosters: rosters(cur.teams), rounds: 7 }))];
  const ledger = buildLedger(moves.events, picks, moves.wr.map((w) => ({ ts: week(w.season, w.week)?.to ?? 0, rid: w.roster, players: w.players })));
  const G: GmIn = { seasons: all.seasons, games: all.games, events: moves.events, wr: moves.wr, ledger, book: V.book, now: V.book.dates[V.book.dates.length - 1], nfl, proj, uni: new Map(all.seasons.flatMap((s) => { const u = uniInput(all, s.season); return u ? [[s.season, u] as const] : []; })), pos: (p) => playerPositions(players, p), born: (p) => (players[p]?.birth_date ? Date.parse(players[p].birth_date!) : null), week };
  const T = gmTools(G), at = { season: cur.season, week: nfl.get(cur.season)?.week ?? 0 }, valued = V.dates[V.dates.length - 1];
  const gm = buildGm(G, built); put('gm.json', { ...gm, valued });
  const reg = regrets(G, T, gm); put('regrets.json', { v: 1, built, valued, week: at, list: reg, league: regretLeague(reg, moves.events, T) });
  const again = managersOf(all.seasons).flatMap((m) => rebuild(G, T, m.m) ?? []), tax = injuryTax({ ...G, mgr: T.mgr }, built, sims);
  put('rebuilt.json', { v: 1, built, valued, week: at, teams: again }); put('injuries.json', tax);
  // when a player last left each manager's roster, for "he used to be yours"
  const left = (m: string, pid: string) => { let last: { season: string; week: number } | null = null, held = false; for (const w of moves.wr) { if (T.mgr(w.season, w.roster) !== m) continue; if (w.players.includes(pid)) { held = true; last = null; } else if (held) last ??= { season: w.season, week: w.week }; } return held ? last : null; };
  const nem = { v: 1 as const, built, week: at, teams: trimNemeses(nemeses(all.games, all.raw, nfl, managersOf(all.seasons).map((x) => x.m), left)) }; put('nemesis.json', nem);
  // older players near the cliff, and the ones who went over it (a missing history file only leaves last week's in place)
  let tick: BombFile | null = null; try { tick = await bombs(G, T, ids, new Map(cur.rosters.flatMap((r) => (r.players ?? []).map((p) => [p, r.roster_id] as const))), put, built); } catch (e) { console.warn('time bombs left as they were:', String(e)); }
  put('insights.json', { v: 1, built, week: at, list: discover({ G, T, gm, regrets: reg, rebuilt: again, tax, nem, unis, bombs: tick, name: (p) => playerName(players, p) }) });
  put('aging.json', aging(V.book, G.now, (p) => G.pos(p)[0] ?? '', G.born, [...T.drafted].flatMap(([k, d]) => { const [, season, r] = k.split(':'); return d.n > 0 ? [{ season, round: Number(r), pid: d.pid, ts: d.ts, teams: T.teams(season) }] : []; }), built));
  // one value a month for everyone who has been on a GLDL roster, in tens
  const months = [...new Set(V.dates.map((d) => d.slice(0, 7)))], lastOf = months.map((mo) => V.dates.findLastIndex((d) => d.startsWith(mo))), seen = new Set(moves.wr.flatMap((w) => w.players)); for (const e of moves.events) for (const l of e.legs) if (l.asset.startsWith('player:')) seen.add(l.asset.slice(7));
  put('values.json', { v: 1, built, valued, months, p: Object.fromEntries([...seen].flatMap((p) => { const l = V.series.get(p); if (!l) return []; const v = lastOf.map((i) => Math.round((l[i] ?? 0) / 10)); return Math.max(...v) >= 20 ? [[p, v] as const] : []; })) });
}
