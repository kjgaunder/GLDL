// Contract-year notes. public/contracts.json is written at build time by scripts/contracts.mjs from nflverse's
// free copy of OverTheCap's contract list. It holds only the last season of each player's current NFL deal.
// If the file is missing or a player isn't matched, nothing is shown (never a guess).
import { useAsync } from './hooks';
import { sleeper, type SPlayer } from './sleeper';

export interface ContractFile { source: string; fetched: string; byGsis: Record<string, number>; byName: Record<string, number> }

let cache: Promise<ContractFile | null> | null = null;
export function loadContracts(): Promise<ContractFile | null> {
  cache ??= fetch('./contracts.json').then((r) => (r.ok ? r.json() : null)).then((d) => (d && d.byGsis ? d as ContractFile : null)).catch(() => null);
  return cache;
}

export function norm(name: string | undefined): string {
  return String(name ?? '').toLowerCase().replace(/[.'’]/g, '').replace(/\b(jr|sr|ii|iii|iv|v)\b/g, '').replace(/[^a-z]+/g, ' ').trim();
}

/** Last season of the player's current deal, or null when we can't match him. */
export function lastContractSeason(p: SPlayer | undefined, file: ContractFile | null | undefined): number | null {
  if (!p || !file) return null;
  const g = p.gsis_id?.trim();
  if (g && file.byGsis[g] != null) return file.byGsis[g];
  const name = p.full_name ?? [p.first_name, p.last_name].filter(Boolean).join(' ');
  const v = file.byName[`${norm(name)}|${(p.position ?? '').toUpperCase()}`];
  return v ?? null;
}

export interface ContractNote { last: number; season: number; contractYear: boolean; source: string; fetched: string }

/** Contract note for one player against the current NFL season (from Sleeper's NFL state). */
export function useContractNote(p: SPlayer | undefined): ContractNote | null {
  const r = useAsync(async () => {
    const [file, state] = await Promise.all([loadContracts(), sleeper.state().catch(() => null)]);
    return { file, season: state?.data ? Number(state.data.season) : null };
  }, []);
  const file = r.data?.file, season = r.data?.season;
  if (!file || !season || !p?.team) return null; // free agents have no current deal to speak of
  const last = lastContractSeason(p, file);
  if (last == null || last < season) return null; // stale row: say nothing
  return { last, season, contractYear: last === season, source: file.source, fetched: file.fetched };
}
