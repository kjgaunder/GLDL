// Shared loading for Heartbreak Index and GLDL Villains (one calculation, both pages).
import { useMemo } from 'react';
import { useAll, usePlayers } from './exploreData';
import { playerPositions } from '../lib/allData';
import { damage } from '../lib/damage';
import { memoOn } from '../lib/memo';
import { personName } from '../lib/model';

export function useDamage() {
  const all = useAll();
  const players = usePlayers();
  const events = useMemo(() => (all.data && players.data ? memoOn([all.data, players.data], 'damage', () => damage(all.data!.seasons, all.data!.games, all.data!.raw, (p) => (/^[A-Z]{2,3}$/.test(p) ? ['DEF'] : playerPositions(players.data, p)))) : null), [all.data, players.data]);
  const people = [...new Set((all.data?.seasons ?? []).flatMap((s) => s.teams.flatMap((t) => t.people)))].filter((p) => !p.startsWith('unmapped:')).sort((a, b) => personName(a).localeCompare(personName(b)));
  return { all, players, events, people };
}
