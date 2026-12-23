// One small file per season with what every fantasy-relevant NFL player did each week: league points (scored with that
// season's own settings), the share of his team's snaps he played, his NFL team at the time, and whether he played, was
// hurt, on bye, suspended or not on a team. Points and snaps are Sleeper's; availability comes from nflverse's weekly
// rosters and injury reports. Projections are Sleeper's pre-game ones, scored the same way.
import { readCsv } from './csv.ts';
import { nflFile, sleeper, type LeagueSeason } from './source.ts';
import { tm } from './plays.ts';
import type { Ids } from './ids.ts';

/** p played · e played but left early (estimated) · o out hurt · r on injured reserve (or PUP / non-football injury) ·
 *  s suspended · b bye · h healthy scratch or didn't play · d practice squad · n not on a team · x away (personal,
 *  retired, exempt) · . week not played yet */
export type St = 'p' | 'e' | 'o' | 'r' | 's' | 'b' | 'h' | 'd' | 'n' | 'x' | '.';
export interface NflPlayer { pos: string; /** "MIN" or "MIN,NYJ@9": the team, then the week he joined the next one */ t: string; pts: (number | null)[]; st: string; sn: (number | null)[]; /** [first week, last week, what] */ inj?: [number, number, string][] }
export interface NflFile { v: 1; season: string; week: number; byes: Record<string, number>; p: Record<string, NflPlayer> }
export interface ProjFile { v: 1; season: string; week: number; p: Record<string, (number | null)[]> }
interface Line { player_id: string; team: string | null; opponent: string | null; stats?: Record<string, number>; player?: { position?: string; fantasy_positions?: string[] | null } }

const WEEKS = 17;
const POS = new Set(['QB', 'RB', 'WR', 'TE', 'K', 'DEF']);
const CODE: Record<string, St> = { R01: 'r', R48: 'r', R49: 'r', R04: 'r', R05: 'r', R27: 'r', R40: 's', R30: 's', R33: 's', R06: 'x', E01: 'x', E02: 'x', R02: 'x' };
/** His fantasy position: a two-way player counts at the one this league starts (Travis Hunter, WR). */
const posOf = (l: Line) => [l.player?.position, ...(l.player?.fantasy_positions ?? [])].map((p) => (p === 'FB' ? 'RB' : p)).find((p): p is string => !!p && POS.has(p));
const pts = (s: Record<string, number> | undefined, sc: Record<string, number>) => { let t = 0; for (const k in sc) { const v = s?.[k]; if (typeof v === 'number') t += v * sc[k]; } return Math.round(t * 100) / 100; };
const tidy = (x: string) => { const t = x.replace(/^(right|left)\s+/i, '').trim(); return t ? t[0].toUpperCase() + t.slice(1).toLowerCase() : ''; };

export async function nflSeason(s: LeagueSeason, ids: Ids, rostered: Set<string>, through: number): Promise<{ nfl: NflFile; proj: ProjFile } | null> {
  const sched = (await sleeper<{ week: number; home: string; away: string }[]>(`/schedule/nfl/regular/${s.season}`)) ?? [];
  const teams = new Set(sched.flatMap((g) => [tm(g.home), tm(g.away)])), plays = new Map<string, Set<number>>();
  for (const g of sched) for (const t of [tm(g.home), tm(g.away)]) { const x = plays.get(t) ?? new Set(); x.add(g.week); plays.set(t, x); }
  const byes: Record<string, number> = {}; for (const t of teams) for (let w = 1; w <= 18; w++) if (!plays.get(t)!.has(w)) byes[t] = w;
  const last = Math.min(WEEKS, through);
  if (last < 1) return null;
  const sc = s.league.scoring_settings;
  const P = new Map<string, { pos: string; pts: (number | null)[]; sn: (number | null)[]; gp: boolean[]; act: boolean[]; team: (string | null)[]; ros: (string | null)[]; inj: (string | null)[]; hurt: boolean[] }>();
  const blank = <T,>(v: T) => Array.from({ length: WEEKS }, () => v);
  const get = (id: string, pos: string) => { let x = P.get(id); if (!x) { x = { pos, pts: blank<number | null>(null), sn: blank<number | null>(null), gp: blank(false), act: blank(false), team: blank<string | null>(null), ros: blank<string | null>(null), inj: blank<string | null>(null), hurt: blank(false) }; P.set(id, x); } return x; };
  for (let w = 1; w <= last; w++) for (const l of (await sleeper<Line[]>(`/stats/nfl/${s.season}/${w}`)) ?? []) {
    const pos = posOf(l); if (!pos) continue;
    const x = get(l.player_id, pos), st = l.stats ?? {};
    if (l.team) x.team[w - 1] = tm(l.team);
    const v = pts(st, sc), played = !!st.gp || pos === 'DEF' || Math.abs(v) > 0 || !!st.off_snp;
    x.gp[w - 1] = played; x.act[w - 1] = !!st.gms_active;
    if (played) x.pts[w - 1] = v;
    if (st.tm_off_snp && (st.off_snp != null || played) && pos !== 'K' && pos !== 'DEF') x.sn[w - 1] = Math.round(((st.off_snp ?? 0) / st.tm_off_snp) * 100);
  }
  const ros = await nflFile('rosters', s.season);
  if (ros) for (const r of readCsv(ros, ['gsis_id', 'sleeper_id', 'week', 'game_type', 'team', 'position', 'status', 'status_description_abbr'] as const)) {
    const w = Number(r.week); if (r.game_type !== 'REG' || w < 1 || w > last || !POS.has(r.position === 'FB' ? 'RB' : r.position)) continue;
    const id = r.sleeper_id || ids.gsis.get(r.gsis_id); if (!id) continue;
    const x = get(id, r.position === 'FB' ? 'RB' : r.position), c = CODE[r.status_description_abbr] ?? (r.status === 'ACT' || r.status === 'INA' ? 'a' : r.status === 'DEV' ? 'd' : r.status === 'RET' ? 'x' : r.status === 'RES' ? 'r' : null);
    if (!c) continue;
    if (x.ros[w - 1] == null || c === 'a') { x.ros[w - 1] = c; if (!x.team[w - 1]) x.team[w - 1] = tm(r.team); }
  }
  const inj = await nflFile('injuries', s.season);
  if (inj) for (const r of readCsv(inj, ['gsis_id', 'week', 'game_type', 'report_status', 'report_primary_injury', 'practice_primary_injury', 'practice_status'] as const)) {
    const w = Number(r.week); if (r.game_type !== 'REG' || w < 1 || w > last) continue;
    const id = ids.gsis.get(r.gsis_id), x = id ? P.get(id) : undefined; if (!x) continue;
    const what = r.report_primary_injury || r.practice_primary_injury; if (!what || /not injury related/i.test(what)) continue;
    x.inj[w - 1] = tidy(what); x.hurt[w - 1] = r.report_status === 'Out' || r.report_status === 'Doubtful' || /did not/i.test(r.practice_status);
  }
  const p: NflFile['p'] = {};
  for (const [id, x] of [...P].sort((a, b) => a[0].localeCompare(b[0], 'en', { numeric: true }))) {
    if (!rostered.has(id) && !x.pts.some((v) => v)) continue;
    const isDef = x.pos === 'DEF';
    // the team he was with each week: the week's own record, or the last one known
    const team = x.team.map((t, i) => t ?? x.team.slice(0, i).reverse().find(Boolean) ?? null);
    const first = team.find(Boolean) ?? null; const T = isDef ? team.map(() => id) : team.map((t) => t ?? first);
    const med = (() => { const v = x.sn.filter((n): n is number => n != null && n > 0).sort((a, b) => a - b); return v.length >= 4 ? v[v.length >> 1] : null; })();
    const st = Array.from({ length: last }, (_, i): St => {
      const w = i + 1;
      if (x.gp[i]) {
        const soon = [i, i + 1, i + 2].some((k) => k > i && k < last && (x.ros[k] === 'r' || (!!x.inj[k] && x.hurt[k])));
        return med != null && med >= 40 && x.sn[i] != null && x.sn[i]! <= med * 0.6 && soon ? 'e' : 'p';
      }
      if (T[i] && byes[T[i]!] === w) return 'b';
      if (isDef) return 'h';
      const c = x.ros[i];
      if (c === 'r' || c === 's' || c === 'd' || c === 'x') return c;
      if (c === 'a') return x.inj[i] && (x.hurt[i] || !x.act[i]) ? 'o' : 'h';
      return x.inj[i] ? 'o' : 'n';
    }).join('');
    // injuries as stretches of weeks. Time on injured reserve keeps the last injury the reports named, unless he had played
    // healthy since; an early exit takes its name from the reports that follow. Unknown stays blank, never guessed.
    const list: [number, number, string][] = []; let cur: string | null = null;
    for (let i = 0; i < last; i++) {
      const c = st[i];
      if (c === 'e') cur = x.inj[i + 1] ?? x.inj[i + 2] ?? null; else if (x.inj[i]) cur = x.inj[i]; else if (c === 'p') cur = null;
      if (c !== 'o' && c !== 'r' && c !== 'e') continue;
      const what = cur ?? '', L = list[list.length - 1];
      if (L && L[2] === what && st.slice(L[1], i).split('').every((q) => q === 'b')) L[1] = i + 1; else list.push([i + 1, i + 1, what]);
    }
    const seg: string[] = []; T.forEach((t, i) => { if (i < last && t && t !== (i ? T[i - 1] : null)) seg.push(i && seg.length ? `${t}@${i + 1}` : t); });
    p[id] = { pos: x.pos, t: seg.join(','), pts: x.pts.slice(0, last), st, sn: x.sn.slice(0, last), ...(list.length ? { inj: list } : {}) };
  }
  // projections (tenths of a point), for players with a real one or on a GLDL roster
  const pr: ProjFile['p'] = {};
  for (let w = 1; w <= Math.min(WEEKS, last + 1); w++) for (const l of (await sleeper<Line[]>(`/projections/nfl/${s.season}/${w}`)) ?? []) {
    if (!posOf(l) || !l.stats) continue;
    const v = pts(l.stats, sc); if (v < 1 && !(rostered.has(l.player_id) && v > 0)) continue;
    (pr[l.player_id] ??= blank<number | null>(null))[w - 1] = Math.round(v * 10) / 10;
  }
  for (const k of Object.keys(pr)) { const v = pr[k]; while (v.length && v[v.length - 1] == null) v.pop(); if (!rostered.has(k) && v.filter((x) => (x ?? 0) >= 4).length < 2) delete pr[k]; }
  return { nfl: { v: 1, season: s.season, week: last, byes, p }, proj: { v: 1, season: s.season, week: last, p: Object.fromEntries(Object.entries(pr).sort((a, b) => a[0].localeCompare(b[0], 'en', { numeric: true }))) } };
}
