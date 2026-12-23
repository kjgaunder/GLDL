// Game-day helpers: NFL game status per team (Sleeper schedule), who's left to play, and "my team".
import { useEffect, useState } from 'react';
import type { SGame, SMatchup, SPlayer } from './sleeper';
import { playerPositions } from './allData';
import { useAuth } from './auth';
import type { GState } from './liveMore';

export type NflState = 'pre' | 'live' | 'done' | 'bye';

export function teamStatus(schedule: SGame[] | undefined, week: number): Map<string, NflState> {
  const m = new Map<string, NflState>();
  for (const g of schedule ?? []) {
    if (g.week !== week) continue;
    const st: NflState = g.status === 'complete' ? 'done' : g.status === 'in_game' ? 'live' : 'pre';
    m.set(g.home, st); m.set(g.away, st);
  }
  return m;
}

export interface LeftToPlay { left: number; live: number; done: number; bye: number; byPos: Record<string, number> }

/** Starters whose NFL game hasn't started (left), is on (live) or is over. Uses the player's current NFL team. */
export function leftToPlay(m: SMatchup | undefined, players: Record<string, SPlayer> | undefined, status: Map<string, NflState>): LeftToPlay | null {
  if (!m?.starters || !players || !status.size) return null;
  const r: LeftToPlay = { left: 0, live: 0, done: 0, bye: 0, byPos: {} };
  for (const pid of m.starters) {
    if (!pid || pid === '0') continue;
    const team = players[pid]?.team ?? (/^[A-Z]{2,3}$/.test(pid) ? pid : null);
    const st = team ? status.get(team) ?? 'bye' : 'bye';
    if (st === 'pre') { r.left++; const pos = playerPositions(players, pid)[0] ?? '?'; r.byPos[pos] = (r.byPos[pos] ?? 0) + 1; }
    else if (st === 'live') r.live++; else if (st === 'done') r.done++; else r.bye++;
  }
  return r;
}

export const playerState = (pid: string, players: Record<string, SPlayer> | undefined, status: Map<string, NflState>): NflState => {
  const team = players?.[pid]?.team ?? (/^[A-Z]{2,3}$/.test(pid) ? pid : null);
  return team ? status.get(team) ?? 'bye' : 'bye';
};

/** Each starter's state for the live projections (lib/liveMore): still to play, playing now, or done (a bye counts as
 *  done). Undefined until both the schedule and the players are in. */
export function starterState(players: Record<string, SPlayer> | undefined, status: Map<string, NflState>): ((pid: string) => GState) | undefined {
  if (!players || !status.size) return undefined;
  return (pid) => { const s = playerState(pid, players, status); return s === 'pre' ? 'to play' : s === 'live' ? 'playing' : 'done'; };
}

const KEY = 'gldl.myteam';
const CHANGED = 'gldl:myteam';
const readMine = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
/** The signed-in owner's person id, or the one picked on this device. Every user of the hook (the masthead's My team,
 *  Home, the trade tools) hears a change at once, and so do other tabs. */
export function useMyPerson(): [string | null, (p: string | null) => void] {
  const { member } = useAuth();
  const [local, setLocal] = useState<string | null>(readMine);
  useEffect(() => {
    const on = () => setLocal(readMine());
    addEventListener(CHANGED, on); addEventListener('storage', on);
    return () => { removeEventListener(CHANGED, on); removeEventListener('storage', on); };
  }, []);
  const set = (p: string | null) => {
    try { if (p) localStorage.setItem(KEY, p); else localStorage.removeItem(KEY); } catch { /* storage blocked: this view only */ }
    setLocal(p);
    dispatchEvent(new Event(CHANGED));
  };
  return [member?.person_id ?? local, set];
}
