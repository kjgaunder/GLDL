// GLDL LIVE: NFL games, situations and scoring plays from ESPN's public site API while games are on.
// ESPN's feed is unofficial and can change or stop, so it never changes a fantasy score (Sleeper's totals stay
// official). If ESPN can't be read, LIVE keeps working on Sleeper alone.
import { useEffect, useRef, useState } from 'react';
import type { SPlayer } from './sleeper';
import type { KnownPlay, LiveEvent, Snap } from './live';
import { oppOf } from './live';

const BASE = 'https://site.api.espn.com/apis/site/v2/sports/football/nfl';
const FIX: Record<string, string> = { WSH: 'WAS', JAC: 'JAX', LA: 'LAR' };
export const fixTeam = (t: string | undefined) => (t ? FIX[t] ?? t : '');

export interface NflGame {
  id: string; home: string; away: string; hs: number | null; as: number | null;
  state: 'pre' | 'in' | 'post'; detail: string; poss: string | null; redZone: boolean;
  down?: string; lastPlay?: string; kickoff?: string;
}
/** `ts`: the real time of the play (ESPN's clock), when ESPN gives one. */
export interface EspnPlay { id: string; game: string; team: string; type: string; text: string; period: number | null; clock: string | null; ts: number | null }

/* eslint-disable @typescript-eslint/no-explicit-any */
export function parseBoard(j: any): NflGame[] {
  return (j?.events ?? []).map((e: any) => {
    const c = e.competitions?.[0]; if (!c) return null;
    const h = c.competitors?.find((x: any) => x.homeAway === 'home'), a = c.competitors?.find((x: any) => x.homeAway === 'away');
    const st = c.status?.type?.state ?? e.status?.type?.state;
    const s = c.situation;
    const byId = new Map<string, string>((c.competitors ?? []).map((x: any) => [String(x.team?.id ?? x.id), fixTeam(x.team?.abbreviation)]));
    const num = (x: any) => (x?.score != null && x.score !== '' ? Number(x.score) : null);
    return {
      id: String(e.id), home: fixTeam(h?.team?.abbreviation), away: fixTeam(a?.team?.abbreviation),
      hs: st === 'pre' ? null : num(h), as: st === 'pre' ? null : num(a),
      state: st === 'in' || st === 'post' ? st : 'pre',
      detail: c.status?.type?.shortDetail ?? e.status?.type?.shortDetail ?? '',
      poss: st === 'in' && s?.possession ? byId.get(String(s.possession)) ?? null : null,
      redZone: st === 'in' && !!s?.isRedZone,
      down: st === 'in' ? s?.downDistanceText ?? s?.shortDownDistanceText : undefined,
      lastPlay: s?.lastPlay?.text, kickoff: e.date,
    } as NflGame;
  }).filter(Boolean);
}
export function parseScoring(j: any, game: string): EspnPlay[] {
  const wall = new Map<string, string>();
  for (const d of [...(j?.drives?.previous ?? []), ...(j?.drives?.current ? [j.drives.current] : [])]) for (const p of d?.plays ?? []) if (p?.wallclock) wall.set(String(p.id), p.wallclock);
  return (j?.scoringPlays ?? []).map((p: any) => {
    const w = p.wallclock ?? wall.get(String(p.id)); const ts = w ? Date.parse(w) : NaN;
    return { id: `${game}:${p.id}`, game, team: fixTeam(p.team?.abbreviation), type: p.type?.text ?? 'Score', text: p.text ?? '',
      period: p.period?.number ?? null, clock: p.clock?.displayValue ?? null, ts: Number.isFinite(ts) ? ts : null };
  }).filter((p: EspnPlay) => p.text);
}
/* eslint-enable @typescript-eslint/no-explicit-any */

const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[.'’]/g, '').replace(/\b(jr|sr|ii|iii|iv|v)\b/g, '').replace(/[^a-z]+/g, ' ').trim();

export interface PlayRole { name: string; role: 'catch' | 'pass' | 'run' | 'kick' | 'xp' | 'two' | 'return' | 'def'; yds: number }
/** Who did what in a scoring play, from ESPN's sentence ("Ja'Marr Chase 34 Yd pass from Joe Burrow (Evan McPherson Kick)"). */
export function readPlay(p: Pick<EspnPlay, 'text' | 'type' | 'team'>): { roles: PlayRole[]; td: boolean } {
  const roles: PlayRole[] = [];
  const open = p.text.lastIndexOf('('), main = (open > 0 ? p.text.slice(0, open) : p.text).trim(), paren = open > 0 ? p.text.slice(open + 1).replace(/\)\s*$/, '').trim() : '';
  let m: RegExpMatchArray | null;
  if ((m = main.match(/^(.+?)\s+(-?\d+)\s+Yd\s+pass from\s+(.+)$/i))) roles.push({ name: m[1], role: 'catch', yds: Number(m[2]) }, { name: m[3], role: 'pass', yds: Number(m[2]) });
  else if ((m = main.match(/^(.+?)\s+(-?\d+)\s+Yd\s+(?:Rush|Run)\b/i))) roles.push({ name: m[1], role: 'run', yds: Number(m[2]) });
  else if ((m = main.match(/^(.+?)\s+(\d+)\s+Yd\s+Field Goal$/i))) roles.push({ name: m[1], role: 'kick', yds: Number(m[2]) });
  else if ((m = main.match(/^(.+?)\s+(\d+)\s+Yd\s+(.*(?:Return|Recovery).*)$/i))) roles.push({ name: /kickoff|punt/i.test(`${m[3]} ${p.type}`) ? m[1] : '', role: /kickoff|punt/i.test(`${m[3]} ${p.type}`) ? 'return' : 'def', yds: Number(m[2]) }, ...(/kickoff|punt/i.test(`${m[3]} ${p.type}`) ? [{ name: '', role: 'def' as const, yds: Number(m[2]) }] : []));
  else if (/interception|fumble|blocked|safety|defensive/i.test(`${main} ${p.type}`)) roles.push({ name: '', role: 'def', yds: 0 });
  if ((m = paren.match(/^(.+?)\s+Pass to\s+(.+?)\s+for Two-Point/i))) roles.push({ name: m[1], role: 'two', yds: 0 }, { name: m[2], role: 'two', yds: 0 });
  else if ((m = paren.match(/^(.+?)\s+(?:Run|Rush)\s+for Two-Point/i))) roles.push({ name: m[1], role: 'two', yds: 0 });
  else if (!/fail|miss|block|no good/i.test(paren) && (m = paren.match(/^(.+?)\s+Kick$/i))) roles.push({ name: m[1], role: 'xp', yds: 0 });
  return { roles, td: /touchdown/i.test(p.type) || roles.some((r) => r.role === 'catch' || r.role === 'run' || r.role === 'return') };
}

type Sc = Record<string, number>;
/** What a role was worth under the league's scoring (the parts of the play its sentence gives). */
export function roleWorth(r: PlayRole, type: string, sc: Sc): { pts: number; what: string } {
  const long = r.yds >= 50, y = `${r.yds}-yard`;
  switch (r.role) {
    case 'catch': return { pts: (sc.rec ?? 0) + r.yds * (sc.rec_yd ?? 0) + (sc.rec_td ?? 0) + (long ? sc.rec_td_50p ?? 0 : 0), what: `${y} touchdown catch` };
    case 'pass': return { pts: r.yds * (sc.pass_yd ?? 0) + (sc.pass_td ?? 0) + (long ? sc.pass_td_50p ?? 0 : 0), what: `${y} touchdown pass` };
    case 'run': return { pts: r.yds * (sc.rush_yd ?? 0) + (sc.rush_td ?? 0) + (long ? sc.rush_td_50p ?? 0 : 0), what: `${y} touchdown run` };
    case 'kick': return { pts: r.yds * (sc.fgm_yds ?? 0), what: `${y} field goal` };
    case 'xp': return { pts: sc.xpm ?? 0, what: 'extra point' };
    case 'two': return { pts: sc.rec_2pt ?? sc.rush_2pt ?? 0, what: 'two-point conversion' };
    case 'return': return { pts: sc.st_td ?? 0, what: `${y} return touchdown` };
    default: return /interception/i.test(type) ? { pts: (sc.int ?? 0) + (sc.def_td ?? 0), what: 'interception return touchdown' } : /fumble/i.test(type) ? { pts: (sc.fum_rec ?? 0) + (sc.def_td ?? 0), what: 'fumble return touchdown' }
      : /safety/i.test(type) ? { pts: sc.safe ?? 0, what: 'safety' } : /blocked/i.test(type) ? { pts: (sc.blk_kick ?? 0) + (sc.def_st_td ?? 0), what: 'blocked kick returned for a touchdown' } : { pts: sc.def_st_td ?? 0, what: 'return touchdown' };
  }
}

/** Finds the GLDL player a play names: his full name on that NFL team, else the only one there with that last name. */
export function findPlayer(name: string, team: string, pids: string[], info: (pid: string) => { full: string; last: string; team: string | null }): string | null {
  if (!name) return null;
  const n = norm(name), here = pids.filter((p) => !/^[A-Z]{2,3}$/.test(p)).map((p) => ({ p, ...info(p) })).filter((x) => !x.team || x.team === team);
  const exact = here.filter((x) => norm(x.full) === n); if (exact.length === 1) return exact[0].p;
  const last = n.split(' ').slice(1).join(' ') || n, by = here.filter((x) => norm(x.last) === last && norm(x.full).charAt(0) === n.charAt(0));
  return by.length === 1 ? by[0].p : null;
}

/** ESPN's scoring plays as feed plays for GLDL players: one per NFL play, with everyone it paid. */
export function espnPlays(plays: EspnPlay[], snap: Snap | undefined, players: Record<string, SPlayer> | undefined, sc: Sc, now = Date.now(), teamOf?: (pid: string) => string | undefined): KnownPlay[] {
  if (!snap || !players) return [];
  const pids = [...new Set(snap.teams.flatMap((t) => [...t.s, ...Object.keys(t.pp)]))];
  const info = (p: string) => { const x = players[p]; return { full: x?.full_name ?? `${x?.first_name ?? ''} ${x?.last_name ?? ''}`, last: x?.last_name ?? '', team: teamOf?.(p) ?? x?.team ?? null }; };
  const out: KnownPlay[] = [];
  for (const p of plays) {
    const { roles, td } = readPlay(p); const parts: KnownPlay['parts'] = [];
    for (const r of roles) {
      const pid = r.role === 'def' ? (pids.includes(p.team) ? p.team : null) : findPlayer(r.name, p.team, pids, info);
      if (!pid) continue; const w = roleWorth(r, `${p.type} ${p.text}`, sc); if (!w.pts) continue;
      const same = parts.find((x) => x.pid === pid); if (same) { same.pts += w.pts; same.what = `${same.what} and ${w.what}`; } else parts.push({ pid, pts: Math.round(w.pts * 100) / 100, what: w.what });
    }
    if (!parts.length) continue;
    // a kicker on someone else's touchdown only gets a line for the extra point
    const scored = parts.filter((x) => x.what !== 'extra point');
    out.push({ id: p.id, ts: p.ts ?? now, td: td && scored.length > 0, text: sentence(p, roles), clock: p.period ? `${p.period > 4 ? 'OT' : `Q${p.period}`}${p.clock ? ` ${p.clock}` : ''}` : undefined, parts });
  }
  return out;
}
function sentence(p: EspnPlay, roles: PlayRole[]): string {
  const a = roles.find((r) => r.role === 'catch'), b = roles.find((r) => r.role === 'pass'), r = roles.find((x) => x.role === 'run'), k = roles.find((x) => x.role === 'kick');
  if (a && b) return `${a.name} ${a.yds}-yard touchdown catch from ${b.name}`;
  if (r) return `${r.name} ${r.yds}-yard touchdown run`;
  if (k) return `${k.name} ${k.yds}-yard field goal`;
  return p.text.replace(/\s*\([^)]*\)\s*$/, '').replace(/\bYd\b/g, 'yard');
}

/** Red-zone alerts: the first time each possession is seen inside the 20 with GLDL starters on offense. */
export function redZoneEvents(games: NflGame[], snap: Snap | undefined, players: Record<string, SPlayer> | undefined, now: number, state: Map<string, { on: boolean; n: number }>): LiveEvent[] {
  const out: LiveEvent[] = [];
  if (!snap) return out;
  for (const g of games) {
    const prev = state.get(g.id) ?? { on: false, n: 0 };
    if (g.redZone && g.poss && !prev.on) {
      const n = prev.n + 1; state.set(g.id, { on: true, n });
      for (const t of snap.teams) {
        const mine = t.s.filter((pid) => players?.[pid]?.team === g.poss && ['QB', 'RB', 'WR', 'TE', 'K'].includes(players?.[pid]?.position ?? ''));
        if (!mine.length) continue;
        const o = oppOf(snap, t.r);
        out.push({ id: `rz|${g.id}|${n}|${t.r}`, ts: now, kind: 'redzone', r: t.r, opp: o?.r ?? null, parts: mine.map((pid) => ({ pid, r: t.r, starter: true, d: 0, total: t.pp[pid] ?? 0 })), at: [], text: `${g.poss} inside the 20${g.down ? ` · ${g.down}` : ''}` });
      }
    } else if (!g.redZone && prev.on) state.set(g.id, { on: false, n: prev.n });
  }
  return out;
}

export interface EspnState { games: NflGame[]; plays: EspnPlay[]; redZone: LiveEvent[]; ok: boolean | null; updated: number | null }

/** Reads ESPN while the page is visible: the scoreboard every 30 seconds while games are on, and a game's scoring plays
 *  only when its score has changed. A finished or upcoming week is read once. */
export function useEspn(season: string | undefined, week: number, enabled: boolean, on: boolean, wantPlays: boolean, snap: Snap | undefined, players: Record<string, SPlayer> | undefined): EspnState {
  const [st, setSt] = useState<EspnState>({ games: [], plays: [], redZone: [], ok: null, updated: null });
  const got = useRef(new Map<string, { score: string; plays: EspnPlay[] }>());
  const rz = useRef(new Map<string, { on: boolean; n: number }>());
  const rzEvents = useRef<LiveEvent[]>([]);
  const snapRef = useRef(snap); snapRef.current = snap;
  const plRef = useRef(players); plRef.current = players;
  useEffect(() => { got.current = new Map(); rz.current = new Map(); rzEvents.current = []; setSt({ games: [], plays: [], redZone: [], ok: null, updated: null }); }, [season, week]);
  useEffect(() => {
    if (!enabled || !season) return;
    let stop = false, timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      if (document.hidden) { timer = setTimeout(tick, 30_000); return; }
      try {
        const r = await fetch(`${BASE}/scoreboard?dates=${season}&seasontype=2&week=${week}`);
        if (!r.ok) throw new Error(String(r.status));
        const games = parseBoard(await r.json()), now = Date.now();
        rzEvents.current.push(...redZoneEvents(games, snapRef.current, plRef.current, now, rz.current));
        if (wantPlays) {
          const teams = new Set<string>();
          for (const t of snapRef.current?.teams ?? []) for (const p of t.s) { const tm = /^[A-Z]{2,3}$/.test(p) ? p : plRef.current?.[p]?.team; if (tm) teams.add(tm); }
          const need = games.filter((g) => g.state !== 'pre' && (!teams.size || teams.has(g.home) || teams.has(g.away)) && got.current.get(g.id)?.score !== `${g.hs}-${g.as}-${g.state === 'post' ? 'F' : ''}`);
          await Promise.all(need.map((g) => fetch(`${BASE}/summary?event=${g.id}`).then((x) => (x.ok ? x.json() : null)).then((j) => { if (j) got.current.set(g.id, { score: `${g.hs}-${g.as}-${g.state === 'post' ? 'F' : ''}`, plays: parseScoring(j, g.id) }); }).catch(() => { /* try again next time */ })));
        }
        if (!stop) setSt({ games, plays: [...got.current.values()].flatMap((x) => x.plays), redZone: [...rzEvents.current], ok: true, updated: now });
      } catch { if (!stop) setSt((s) => ({ ...s, ok: false })); }
      if (!stop && on) timer = setTimeout(tick, 30_000);
    };
    void tick();
    return () => { stop = true; if (timer) clearTimeout(timer); };
  }, [enabled, season, week, on, wantPlays, !!snap, !!players]); // eslint-disable-line react-hooks/exhaustive-deps
  return st;
}
