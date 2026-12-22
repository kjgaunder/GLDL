// Shared loading for the roster-history pages (Roster Churn, Revolving Door, Stash tracker).
import { useMemo } from 'react';
import { useAll, useMoves, usePlayers } from './exploreData';
import { buildStints } from '../lib/stints';
import { memoOn } from '../lib/memo';
import { personName, teamPeopleLabel } from '../lib/model';

export function useStints() {
  const all = useAll();
  const moves = useMoves(all.data);
  const players = usePlayers();
  const stints = useMemo(() => (moves.data ? memoOn([moves.data], 'stints', () => buildStints(moves.data!.wr, moves.data!.events)) : null), [moves.data]);
  const seasons = all.data?.seasons ?? [];
  const teamOf = (roster: number, season: string) => seasons.find((s) => s.season === season)?.teams.find((t) => t.rosterId === roster) ?? seasons[0]?.teams.find((t) => t.rosterId === roster);
  const ownerOf = (roster: number, season: string) => teamPeopleLabel(teamOf(roster, season)?.people ?? []) || `Roster ${roster}`;
  const people = [...new Set(seasons.flatMap((s) => s.teams.flatMap((t) => t.people)))].filter((p) => !p.startsWith('unmapped:')).sort((a, b) => personName(a).localeCompare(personName(b)));
  const mineFor = (person: string) => (season: string, roster: number) => !!teamOf(roster, season)?.people.includes(person);
  return { all, moves, players, stints, ownerOf, teamOf, people, mineFor };
}
