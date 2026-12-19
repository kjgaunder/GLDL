// F1–F3 postseason for the divisional format (2026 onward).

export interface Seeded { key: string; div: 1 | 2; seed: number; overallRank: number }
export interface Score { a: number; b: number; matchupVerified: boolean }
export type GameStatus = 'awaiting' | 'scheduled' | 'live' | 'final';

export interface BGame {
  id: string; label: string; week: number; bracket: 'champ' | 'losers';
  a: Seeded | null; b: Seeded | null; aFrom?: string; bFrom?: string;
  score?: Score; status: GameStatus; winner?: Seeded; loser?: Seeded; tieRule?: string;
  places?: [number, number]; // placement for winner / loser
}

/** Higher seed wins ties (F3). Equal seeds across divisions: better overall C4 rank. */
export function decide(a: Seeded, b: Seeded, s: Score): { w: Seeded; l: Seeded; tieRule?: string } {
  if (s.a > s.b) return { w: a, l: b };
  if (s.b > s.a) return { w: b, l: a };
  if (a.seed !== b.seed) { const w = a.seed < b.seed ? a : b; return { w, l: w === a ? b : a, tieRule: 'Tie: higher seed advances (F3)' }; }
  const w = a.overallRank < b.overallRank ? a : b;
  return { w, l: w === a ? b : a, tieRule: 'Tie between equal seeds: better regular-season standing (F3, C4)' };
}

export interface BracketInput {
  seeds: Seeded[]; // 10 teams, seeds 1–5 per division
  startWeek: number; // Week 15
  currentWeek: number; // NFL week now (or 99 if season is over)
  seasonComplete: boolean;
  score: (week: number, a: string, b: string) => Score | undefined;
}

export function buildBracket(inp: BracketInput) {
  const s = (div: 1 | 2, seed: number) => inp.seeds.find((t) => t.div === div && t.seed === seed) ?? null;
  const games: BGame[] = [];
  const W = inp.startWeek;
  const status = (week: number, a: Seeded | null, b: Seeded | null): GameStatus => {
    if (!a || !b) return 'awaiting';
    if (inp.seasonComplete || inp.currentWeek > week) return 'final';
    return inp.currentWeek === week ? 'live' : 'scheduled';
  };
  const mk = (id: string, label: string, week: number, bracket: BGame['bracket'], a: Seeded | null, b: Seeded | null, aFrom?: string, bFrom?: string, places?: [number, number]) => {
    const g: BGame = { id, label, week, bracket, a, b, aFrom, bFrom, status: status(week, a, b), places };
    if (a && b) {
      const sc = inp.score(week, a.key, b.key);
      if (sc) g.score = sc;
      if (g.status === 'final' && sc) { const d = decide(a, b, sc); g.winner = d.w; g.loser = d.l; g.tieRule = d.tieRule; }
    }
    games.push(g);
    return g;
  };
  const wc1 = mk('wc1', 'Wild Card · Division 1', W, 'champ', s(1, 2), s(1, 3));
  const wc2 = mk('wc2', 'Wild Card · Division 2', W, 'champ', s(2, 2), s(2, 3));
  const lb1 = mk('lb1', 'Opening round · Division 1', W, 'losers', s(1, 4), s(1, 5));
  const lb2 = mk('lb2', 'Opening round · Division 2', W, 'losers', s(2, 4), s(2, 5));
  const sf1 = mk('sf1', 'Semifinal · Division 1', W + 1, 'champ', s(1, 1), wc1.winner ?? null, undefined, 'Division 1 Wild Card winner');
  const sf2 = mk('sf2', 'Semifinal · Division 2', W + 1, 'champ', s(2, 1), wc2.winner ?? null, undefined, 'Division 2 Wild Card winner');
  mk('p5', 'Fifth place', W + 1, 'champ', wc1.loser ?? null, wc2.loser ?? null, 'Division 1 Wild Card loser', 'Division 2 Wild Card loser', [5, 6]);
  mk('p7', 'Seventh place', W + 1, 'losers', lb1.winner ?? null, lb2.winner ?? null, 'Division 1 winner', 'Division 2 winner', [7, 8]);
  mk('tb', 'Toilet Bowl Final', W + 1, 'losers', lb1.loser ?? null, lb2.loser ?? null, 'Division 1 loser', 'Division 2 loser', [9, 10]);
  mk('ch', 'Championship', W + 2, 'champ', sf1.winner ?? null, sf2.winner ?? null, 'Division 1 winner', 'Division 2 winner', [1, 2]);
  mk('p3', 'Third place', W + 2, 'champ', sf1.loser ?? null, sf2.loser ?? null, 'Division 1 semifinal loser', 'Division 2 semifinal loser', [3, 4]);

  const placements: Record<string, number> = {};
  for (const g of games) if (g.places && g.winner && g.loser) { placements[g.winner.key] = g.places[0]; placements[g.loser.key] = g.places[1]; }
  const champion = games.find((g) => g.id === 'ch')?.winner;
  return { games, placements, champion: inp.seasonComplete ? champion : undefined, provisionalChampion: champion };
}
