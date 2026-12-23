// Where the data job reads from. Sleeper's public API and the free nflverse files on GitHub, both read-only.
// For testing without a connection, GLDL_SNAPSHOT points at a saved copy of the Sleeper answers and NFL_DIR at a
// folder with the nflverse files.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const SNAP = process.env.GLDL_SNAPSHOT, NFL_DIR = process.env.NFL_DIR ?? join(process.cwd(), '.data-cache');
let snap: Record<string, unknown> | null = null;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** One answer from Sleeper ("/league/123/rosters"). Stats, projections and the schedule live on another address. */
export async function sleeper<T>(path: string): Promise<T | null> {
  if (SNAP) { snap ??= JSON.parse(readFileSync(SNAP, 'utf8')); return (snap![path] as T) ?? null; }
  const m = path.match(/^\/(stats|projections)\/nfl\/(\d+)(?:\/(\d+))?$/);
  const url = m ? `https://api.sleeper.app/${m[1]}/nfl/${m[2]}${m[3] ? `/${m[3]}` : ''}?season_type=regular&position[]=QB&position[]=RB&position[]=WR&position[]=TE&position[]=K&position[]=DEF`
    : path.startsWith('/schedule/') ? `https://api.sleeper.app${path}` : `https://api.sleeper.app/v1${path}`;
  for (let k = 0; ; k++) {
    try { const r = await fetch(url); if (r.status === 404) return null; if (!r.ok) throw new Error(`${r.status} ${path}`); return (await r.json()) as T; }
    catch (e) { if (k >= 4) throw e; await sleep(1500 * 2 ** k); }
  }
}

const NV = 'https://github.com/nflverse/nflverse-data/releases/download';
const FILES = {
  pbp: (y: string) => [`${NV}/pbp/play_by_play_${y}.csv.gz`, `pbp_${y}.csv.gz`],
  injuries: (y: string) => [`${NV}/injuries/injuries_${y}.csv`, `inj_${y}.csv`],
  snaps: (y: string) => [`${NV}/snap_counts/snap_counts_${y}.csv`, `snap_${y}.csv`],
  rosters: (y: string) => [`${NV}/weekly_rosters/roster_weekly_${y}.csv`, `ros_${y}.csv`],
  season: (y: string) => [`${NV}/stats_player/stats_player_reg_${y}.csv`, `s_${y}.csv`],
  players: () => [`${NV}/players/players.csv`, 'players.csv'],
  ids: () => ['https://raw.githubusercontent.com/dynastyprocess/data/master/files/db_playerids.csv', 'db_playerids.csv'],
} as const;
/** An nflverse (or DynastyProcess) file, kept on disk for the rest of the run. null when it isn't published yet. */
export async function nflFile(kind: keyof typeof FILES, season = ''): Promise<Buffer | null> {
  const [url, name] = FILES[kind](season);
  const at = join(NFL_DIR, name);
  if (existsSync(at)) return readFileSync(at);
  if (SNAP) return null;
  for (let k = 0; ; k++) {
    try {
      const r = await fetch(url, { redirect: 'follow' });
      if (r.status === 404) return null;
      if (!r.ok) throw new Error(`${r.status} ${url}`);
      const b = Buffer.from(await r.arrayBuffer()); mkdirSync(NFL_DIR, { recursive: true }); writeFileSync(at, b); return b;
    } catch (e) { if (k >= 4) throw e; await sleep(2000 * 2 ** k); }
  }
}

export interface LeagueSeason { season: string; id: string; league: { scoring_settings: Record<string, number>; roster_positions: string[]; settings: Record<string, number> } }
/** Every season of the league, newest first, by following "previous league". */
export async function seasons(root: string): Promise<LeagueSeason[]> {
  const out: LeagueSeason[] = [];
  for (let id: string | null = root; id && id !== '0';) {
    const l: ({ season: string; previous_league_id: string | null } & LeagueSeason['league']) | null = await sleeper(`/league/${id}`);
    if (!l) break;
    out.push({ season: l.season, id, league: l }); id = l.previous_league_id;
  }
  return out;
}
