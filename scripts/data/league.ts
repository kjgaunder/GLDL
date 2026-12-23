// The league as the site itself loads it (same code, same answers), for the parts of the data job that need whole
// seasons: schedules, decisions, injuries. With GLDL_SNAPSHOT set it reads the saved copy instead of the network.
import { readFileSync } from 'node:fs';
import { loadAll, loadMoves, loadPlayers, type AllData, type MovesData } from '../../src/lib/allData';
import type { SPlayer } from '../../src/lib/sleeper';

const SNAP = process.env.GLDL_SNAPSHOT;
if (SNAP) {
  const D = JSON.parse(readFileSync(SNAP, 'utf8')) as Record<string, unknown>;
  globalThis.fetch = (async (u: string | URL | Request) => {
    const x = new URL(String(u instanceof Request ? u.url : u)), p = x.pathname.replace(/^\/v1/, ''), v = x.host === 'rosteraudit.com' ? D.rosteraudit : D[p];
    return new Response(v == null ? 'null' : JSON.stringify(v), { status: v == null ? 404 : 200 });
  }) as typeof fetch;
}
export interface League { all: AllData; moves: MovesData; players: Record<string, SPlayer>; week: number }
export async function league(root: string): Promise<League> {
  // the week the NFL is on, so a week still being played is never counted as finished
  const st = (await (await fetch('https://api.sleeper.app/v1/state/nfl')).json()) as { week?: number; season?: string } | null;
  const all = await loadAll(root, st?.week || 1); if (all.errors.length) throw new Error(`Sleeper didn't answer for ${all.errors.join('; ')}`);
  const moves = await loadMoves(all); if (moves.missing.length) throw new Error(`Sleeper didn't answer for ${moves.missing.join(', ')}`);
  return { all, moves, players: await loadPlayers(), week: st?.week || 1 };
}
