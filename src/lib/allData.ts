// Loads every linked Sleeper season once per page session (responses are cached in IndexedDB).
import { walkChain, loadSeason, loadGames, type ChainEntry, type Game, type SeasonData, type SeasonGames } from './model';
import { sleeper, TTL, type SDraft, type SDraftPick, type SPlayer, type STransaction } from './sleeper';
import { dropNamedRescinds, dropReversedTrades, normalize, weekRosters, type MoveEvent, type SeasonMoves, type TreeCtx, type WeekRoster } from './moves';
import { RESCINDED_TRADES } from '../data/league';

export interface AllData { chain: ChainEntry[]; seasons: SeasonData[]; games: Game[]; raw: Record<string, SeasonGames>; errors: string[] }
let memo: { key: string; p: Promise<AllData> } | null = null;

export function loadAll(currentId: string, currentWeek: number): Promise<AllData> {
  const key = `${currentId}:${currentWeek}`;
  if (memo?.key === key) return memo.p;
  const p = (async () => {
    const chain = await walkChain(currentId);
    const errors: string[] = [];
    const seasons: SeasonData[] = [];
    const games: Game[] = [];
    const raw: Record<string, SeasonGames> = {};
    await Promise.all(chain.map(async (c, i) => {
      const archived = i > 0 || c.status === 'complete';
      try {
        const s = await loadSeason(c.leagueId, archived);
        const g = await loadGames(s, archived ? 99 : currentWeek || 1, archived);
        seasons.push(s); games.push(...g.games); raw[s.season] = g;
      } catch (e) { errors.push(`${c.season}: ${(e as Error).message}`); }
    }));
    seasons.sort((a, b) => b.season.localeCompare(a.season));
    return { chain, seasons, games, raw, errors };
  })();
  memo = { key, p };
  p.catch(() => { memo = null; });
  return p;
}

export interface MovesData { seasonMoves: SeasonMoves[]; events: MoveEvent[]; rescinded: MoveEvent[]; wr: WeekRoster[]; ctx: TreeCtx; errors: string[]; missing: string[] }
let movesMemo: { key: string; p: Promise<MovesData> } | null = null;

/** Transactions (weeks 1–18) and drafts for every linked season. */
export function loadMoves(all: AllData): Promise<MovesData> {
  const key = all.seasons.map((s) => s.leagueId).join(',');
  if (movesMemo?.key === key) return movesMemo.p;
  const p = (async () => {
    const errors: string[] = [], missing: string[] = [];
    const seasonMoves: SeasonMoves[] = await Promise.all(all.seasons.map(async (s) => {
      const archived = s.league.status === 'complete';
      const ttl = archived ? TTL.archive : TTL.medium;
      const weeks = Array.from({ length: 18 }, (_, i) => i + 1);
      let failed = 0;
      const tx = (await Promise.all(weeks.map((w) => sleeper.transactions(s.leagueId, w, ttl).then((r) => r.data).catch(() => { failed++; return [] as STransaction[]; })))).flat();
      if (failed === weeks.length) missing.push(`${s.season} transactions`);
      let drafts: { draft: SDraft; picks: SDraftPick[] }[] = [];
      try {
        const list = (await sleeper.drafts(s.leagueId, archived ? TTL.archive : TTL.hour)).data;
        drafts = await Promise.all(list.map(async (d) => ({ draft: (await sleeper.draft(d.draft_id, ttl).catch(() => ({ data: d }))).data, picks: (await sleeper.draftPicks(d.draft_id, ttl)).data })));
      } catch { missing.push(`${s.season} drafts`); }
      return { season: s.season, transactions: tx, drafts };
    }));
    const players = await loadPlayers().catch(() => undefined);
    const peopleOf = (season: string, rid: number) => all.seasons.find((x) => x.season === season)?.teams.find((t) => t.rosterId === rid)?.people ?? [];
    const step1 = dropReversedTrades(normalize(seasonMoves));
    const step2 = dropNamedRescinds(step1.kept, RESCINDED_TRADES, peopleOf, (pid) => playerName(players, pid));
    const events = step2.kept;
    const rescinded = [...step1.rescinded, ...step2.rescinded];
    const wr = Object.entries(all.raw).flatMap(([season, g]) => weekRosters(season, g.raw));
    const cur = all.seasons[0];
    const currentRosters = new Map(cur?.rosters.filter((r) => r.players).map((r) => [r.roster_id, new Set([...(r.players ?? []), ...(r.reserve ?? [])])]) ?? []);
    const completedDrafts = new Set(seasonMoves.flatMap((m) => m.drafts.filter((d) => d.draft.status === 'complete').map((d) => d.draft.season)));
    return { seasonMoves, events, rescinded, wr, ctx: { events, currentRosters: currentRosters.size ? currentRosters : undefined, completedDrafts }, errors, missing };
  })();
  movesMemo = { key, p };
  p.catch(() => { movesMemo = null; });
  return p;
}

let playersP: Promise<Record<string, SPlayer>> | null = null;
export function loadPlayers() {
  if (!playersP) { playersP = sleeper.players().then((r) => r.data); playersP.catch(() => { playersP = null; }); }
  return playersP;
}

export function playerName(players: Record<string, SPlayer> | undefined, id: string) {
  const p = players?.[id];
  if (p) return p.full_name ?? (`${p.first_name ?? ''} ${p.last_name ?? ''}`.trim() || id);
  if (/^[A-Z]{2,3}$/.test(id)) return `${id} D/ST`;
  return `Player ${id}`;
}
export function playerPositions(players: Record<string, SPlayer> | undefined, id: string): string[] {
  const p = players?.[id];
  if (p) return p.fantasy_positions?.length ? p.fantasy_positions : p.position ? [p.position] : [];
  return /^[A-Z]{2,3}$/.test(id) ? ['DEF'] : [];
}
