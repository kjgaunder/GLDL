// GLDL LIVE Phase 3 (Mode A): NFL games, situations and scoring plays from ESPN's public site API.
// ESPN's feed is unofficial and can change or stop; everything here is labeled as ESPN's and never changes
// a fantasy score (Sleeper's totals stay official). If ESPN can't be read, LIVE keeps working on Sleeper alone.
import { useEffect, useRef, useState } from 'react';
import type { SPlayer } from './sleeper';
import type { LiveEvent, Snap } from './live';
import { oppOf } from './live';

const BASE = 'https://site.api.espn.com/apis/site/v2/sports/football/nfl';
const FIX: Record<string, string> = { WSH: 'WAS', JAC: 'JAX', LA: 'LAR' };
export const fixTeam = (t: string | undefined) => (t ? FIX[t] ?? t : '');

export interface NflGame {
  id: string; home: string; away: string; hs: number | null; as: number | null;
  state: 'pre' | 'in' | 'post'; detail: string; poss: string | null; redZone: boolean;
  down?: string; lastPlay?: string; kickoff?: string;
}
export interface EspnPlay { id: string; game: string; team: string; type: string; text: string; period: number | null; clock: string | null }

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
  return (j?.scoringPlays ?? []).map((p: any) => ({
    id: `${game}:${p.id}`, game, team: fixTeam(p.team?.abbreviation), type: p.type?.text ?? 'Score', text: p.text ?? '',
    period: p.period?.number ?? null, clock: p.clock?.displayValue ?? null,
  })).filter((p: EspnPlay) => p.text);
}
/* eslint-enable @typescript-eslint/no-explicit-any */

const norm = (s: string) => s.toLowerCase().replace(/[.'’]/g, '').replace(/\b(jr|sr|ii|iii|iv)\b/g, '').replace(/[^a-z]+/g, ' ').trim();

/** Which of the given starters appear in a scoring play: the player on the scoring team named in the text
 *  (full name, or ESPN's "J.Chase" style), or the team defense on a return/safety. */
export function playersInPlay(p: EspnPlay, starters: string[], players: Record<string, SPlayer> | undefined): string[] {
  const text = norm(p.text), raw = p.text;
  const out: string[] = [];
  for (const pid of starters) {
    if (/^[A-Z]{2,3}$/.test(pid)) {
      if (pid === p.team && /interception|fumble|blocked|safety|punt return|kickoff return|defensive/i.test(raw + ' ' + p.type)) out.push(pid);
      continue;
    }
    const pl = players?.[pid]; if (!pl || pl.team !== p.team) continue;
    const full = norm(pl.full_name ?? `${pl.first_name ?? ''} ${pl.last_name ?? ''}`);
    const last = norm(pl.last_name ?? ''), fi = norm(pl.first_name ?? '').charAt(0);
    if ((full && ` ${text} `.includes(` ${full} `)) || (last && fi && new RegExp(`\\b${fi}\\.\\s?${last.replace(/ /g, '\\s')}\\b`, 'i').test(raw.replace(/[’']/g, '')))) out.push(pid);
  }
  return out;
}

/** Turn plays into feed events for GLDL starters. `seen` keeps the time each play was first seen in this
 *  browser; plays already on the board when LIVE opened are marked "earlier" (their real time isn't known). */
export function playEvents(plays: EspnPlay[], snap: Snap | undefined, players: Record<string, SPlayer> | undefined, seen: Map<string, { ts: number; earlier: boolean }>): LiveEvent[] {
  if (!snap) return [];
  const out: LiveEvent[] = [];
  for (const p of plays) {
    const s = seen.get(p.id); if (!s) continue;
    for (const t of snap.teams) {
      for (const pid of playersInPlay(p, t.s, players)) {
        const o = oppOf(snap, t.r);
        out.push({ id: `espn|${p.id}|${t.r}|${pid}`, ts: s.ts, kind: /touchdown/i.test(p.type) ? 'td' : 'play', r: t.r, opp: o?.r ?? null, pid, starter: true, score: [t.p, o?.p ?? 0], batch: 1, verified: true, text: p.text, title: p.type, earlier: s.earlier, clock: p.period ? `Q${p.period > 4 ? 'OT' : p.period}${p.clock ? ` ${p.clock}` : ''}` : undefined });
      }
    }
  }
  return out;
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
        out.push({ id: `rz|${g.id}|${n}|${t.r}`, ts: now, kind: 'redzone', r: t.r, opp: o?.r ?? null, pids: mine, score: [t.p, o?.p ?? 0], batch: 1, verified: true, text: `${g.poss} in the red zone${g.down ? ` · ${g.down}` : ''}`, title: 'Red zone' });
      }
    } else if (!g.redZone && prev.on) state.set(g.id, { on: false, n: prev.n });
  }
  return out;
}

export interface EspnState { games: NflGame[]; plays: EspnPlay[]; events: LiveEvent[]; ok: boolean | null; updated: number | null }

/** Replay only: where a finished play sits on the week's timeline, from its game's kickoff, quarter and clock.
 *  Used to put plays in order between the "games final" steps; the card shows the quarter and clock, not this time. */
export function playTime(kick: number, period: number | null, clock: string | null) {
  const q = Math.max(1, period ?? 1);
  const [m, s] = (clock ?? '0:00').split(':').map(Number);
  const left = (Number.isFinite(m) ? m : 0) + (Number.isFinite(s) ? s : 0) / 60;
  return kick + (q - 1) * 48 * 60_000 + Math.round((15 - Math.min(15, left)) * 3.2 * 60_000);
}

/** Polls ESPN while the page is visible: the scoreboard every 30 s, scoring plays of live/finished games
 *  with GLDL starters every 60 s. */
export function useEspn(season: string | undefined, week: number, enabled: boolean, snap: Snap | undefined, players: Record<string, SPlayer> | undefined, replay = false): EspnState {
  const [st, setSt] = useState<EspnState>({ games: [], plays: [], events: [], ok: null, updated: null });
  const seen = useRef(new Map<string, { ts: number; earlier: boolean }>());
  const rz = useRef(new Map<string, { on: boolean; n: number }>());
  const rzEvents = useRef<LiveEvent[]>([]);
  const first = useRef(true);
  const snapRef = useRef(snap); snapRef.current = snap;
  const plRef = useRef(players); plRef.current = players;
  useEffect(() => {
    if (!enabled || !season) return;
    let stop = false, lastPlays = 0, timer: ReturnType<typeof setTimeout> | undefined;
    const tick = async () => {
      if (document.hidden) { timer = setTimeout(tick, 30_000); return; }
      try {
        const r = await fetch(`${BASE}/scoreboard?dates=${season}&seasontype=2&week=${week}`);
        if (!r.ok) throw new Error(String(r.status));
        const games = parseBoard(await r.json());
        const now = Date.now();
        rzEvents.current.push(...redZoneEvents(games, snapRef.current, plRef.current, now, rz.current));
        let plays: EspnPlay[] | null = null;
        if (now - lastPlays > 55_000) {
          lastPlays = now;
          const teams = new Set<string>();
          for (const t of snapRef.current?.teams ?? []) for (const p of t.s) { const tm = /^[A-Z]{2,3}$/.test(p) ? p : plRef.current?.[p]?.team; if (tm) teams.add(tm); }
          const want = games.filter((g) => g.state !== 'pre' && (teams.has(g.home) || teams.has(g.away)));
          const res = await Promise.all(want.map((g) => fetch(`${BASE}/summary?event=${g.id}`).then((x) => (x.ok ? x.json() : null)).then((j) => (j ? parseScoring(j, g.id) : [])).catch(() => [] as EspnPlay[])));
          plays = res.flat();
          const kickOf = new Map(games.map((g) => [g.id, g.kickoff ? Date.parse(g.kickoff) : NaN]));
          for (const p of plays) if (!seen.current.has(p.id)) {
            const k = kickOf.get(p.game);
            seen.current.set(p.id, replay && k != null && Number.isFinite(k) ? { ts: playTime(k, p.period, p.clock), earlier: false } : { ts: now, earlier: first.current });
          }
          first.current = false;
        }
        if (!stop) setSt((s) => { const pl = plays ?? s.plays; return { games, plays: pl, events: [...playEvents(pl, snapRef.current, plRef.current, seen.current), ...rzEvents.current], ok: true, updated: now }; });
      } catch { if (!stop) setSt((s) => ({ ...s, ok: false })); }
      if (!stop && !replay) timer = setTimeout(tick, 30_000); // a finished week only needs one read
    };
    seen.current = new Map(); rz.current = new Map(); rzEvents.current = []; first.current = true;
    void tick();
    return () => { stop = true; if (timer) clearTimeout(timer); };
  }, [enabled, season, week, replay, !!snap]); // eslint-disable-line react-hooks/exhaustive-deps
  return st;
}
