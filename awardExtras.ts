// What the award leaders need beyond the games (Dec 2026): each player's position, so kickers and defenses stay out
// of Free Agent Acquisition, and today's trade values, which split Trade Maker ties. Values are today's, so they
// are only offered for the season being played: an old season's tie stays a tie rather than being settled by 2026 prices.
import { useMemo } from 'react';
import { useAll, useMoves, usePlayers } from './exploreData';
import { useValues } from './valueData';
import { assetValueNow, draftedMap } from '../lib/values';

export function useAwardExtras(season: string) {
  const players = usePlayers(), V = useValues(), all = useAll(), moves = useMoves(all.data);
  return useMemo(() => {
    const posOf = (pid: string) => players.data?.[pid]?.position ?? undefined;
    const ctx = V.vals && V.cur && moves.data && V.cur.season === season ? { vals: V.vals, curve: V.curve?.curve, drafted: draftedMap(moves.data.events), currentSeason: V.cur.season, teams: V.cur.teams.length } : null;
    return { posOf, tradeValue: ctx ? (asset: string) => assetValueNow(asset, ctx) : undefined };
  }, [players.data, V.vals, V.cur, V.curve, moves.data, season]);
}
