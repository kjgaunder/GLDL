// How the league picked each game (Dec 2026), from weekly picks. Before a week locks, the database shows each owner
// only their own picks, so nothing appears until kickoff. One load per week, shared by every card, kept two minutes.
import { useEffect, useState } from 'react';
import { api, backendReady, type WeekPicks } from './backend';
import { isFixtureMode } from './fixtures';

export interface GamePicks { total: number; by: Map<number, string[]> } // roster id -> the names that picked it
const cache = new Map<string, { at: number; p: Promise<WeekPicks | null> }>();
const TTL = 2 * 60_000;

/** Group a locked week's picks by game key ("3-7") and the roster picked. */
export function groupPicks(wp: WeekPicks | null): Map<string, GamePicks> | null {
  if (!wp || !wp.locked || !wp.picks.length) return null;
  const out = new Map<string, GamePicks>();
  for (const p of wp.picks) {
    const g = out.get(p.game) ?? { total: 0, by: new Map<number, string[]>() };
    g.total++; g.by.set(p.pick, [...(g.by.get(p.pick) ?? []), p.name]);
    out.set(p.game, g);
  }
  return out;
}

export function useLeaguePicks(season: string | undefined, week: number | undefined): Map<string, GamePicks> | null {
  const [m, setM] = useState<Map<string, GamePicks> | null>(null);
  useEffect(() => {
    setM(null);
    if (!season || !week || isFixtureMode() || !backendReady) return;
    const k = `${season}|${week}`; const now = Date.now();
    let hit = cache.get(k);
    if (!hit || now - hit.at > TTL) { hit = { at: now, p: api.weekPicks(season, week).catch(() => null) }; cache.set(k, hit); }
    let alive = true;
    hit.p.then((wp) => { if (alive) setM(groupPicks(wp)); });
    return () => { alive = false; };
  }, [season, week]);
  return m;
}

export function clearLeaguePicks() { cache.clear(); }
