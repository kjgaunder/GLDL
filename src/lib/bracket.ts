// F1–F3 postseason for the divisional format (2026 onward).

export interface Seeded { key: string; div: 1 | 2; seed: number; overallRank: number }
export interface Score { a: number; b: number; matchupVerified: boolean }
/** tbd: an opponent isn't decided yet · awaiting: both teams are set but Sleeper hasn't posted the matchup ·
 *  scheduled: posted, not kicked off · live: the week has kicked off · final. */
export type GameStatus = 'tbd' | 'awaiting' | 'scheduled' | 'live' | 'final';

export interface BGame {
  id: string; label: string; week: number; bracket: 'champ' | 'losers';
  a: Seeded | null; b: Seeded | null; aFrom?: string; bFrom?: string;
  score?: Score; status: GameStatus; winner?: Seeded; loser?: Seeded; tieRule?: string;
  places?: [number, number]; // placement for winner / loser
  purpose?: string; // what the game decides, in plain words
}

/** Higher seed wins ties (F3). Equal seeds across divisions: better overall C4 rank. */
export function decide(a: Seeded, b: Seeded, s: Score): { w: Seeded; l: Seeded; tieRule?: string } {
  if (s.a > s.b) return { w: a, l: b };
  if (s.b > s.a) return { w: b, l: a };
  if (a.seed !== b.seed) { const w = a.seed < b.seed ? a : b; return { w, l: w === a ? b : a, tieRule: 'Tie: higher seed advances (F3)' }; }
  const w = a.overallRank < b.overallRank ? a : b;
  return { w, l: w === a ? b : a, tieRule: 'Tie between equal seeds: better regular-season standing (F3, C4)' };
}

const PURPOSE: Record<string, string> = {
  wc1: 'Seeds 2 and 3 in Division 1. Winner plays the Division 1 top seed; loser goes to the fifth-place game.',
  wc2: 'Seeds 2 and 3 in Division 2. Winner plays the Division 2 top seed; loser goes to the fifth-place game.',
  sf1: 'Division 1 title game. Winner reaches the Championship; loser plays for third.',
  sf2: 'Division 2 title game. Winner reaches the Championship; loser plays for third.',
  ch: 'Decides 1st and 2nd.',
  p3: 'Decides 3rd and 4th.',
  p5: 'Decides 5th and 6th. Doesn’t change draft order.',
  lb1: 'Division 1 seeds 4 and 5. Winner plays for 7th; loser goes to the Toilet Bowl Final.',
  lb2: 'Division 2 seeds 4 and 5. Winner plays for 7th; loser goes to the Toilet Bowl Final.',
  p7: 'Decides 7th and 8th, which set Toilet Bowl lottery bonuses.',
  tb: 'Decides 9th and 10th. The loser finishes last and owes the punishment.',
};

export interface BracketInput {
  seeds: Seeded[]; // 10 teams, seeds 1–5 per division
  startWeek: number; // Week 15
  currentWeek: number; // NFL week now (or 99 if season is over)
  seasonComplete: boolean;
  score: (week: number, a: string, b: string) => Score | undefined;
  /** has this week kicked off? (any points on the board) — without it the current week counts as live */
  started?: (week: number) => boolean;
}

export function buildBracket(inp: BracketInput) {
  const s = (div: 1 | 2, seed: number) => inp.seeds.find((t) => t.div === div && t.seed === seed) ?? null;
  const games: BGame[] = [];
  const W = inp.startWeek;
  const status = (week: number, a: Seeded | null, b: Seeded | null): GameStatus => {
    if (!a || !b) return 'tbd';
    if (inp.seasonComplete || inp.currentWeek > week) return 'final';
    if (inp.currentWeek === week && (inp.started ? inp.started(week) : true)) return 'live';
    // known from results; Sleeper confirms it by posting both teams with one matchup id
    return inp.score(week, a.key, b.key)?.matchupVerified ? 'scheduled' : 'awaiting';
  };
  const mk = (id: string, label: string, week: number, bracket: BGame['bracket'], a: Seeded | null, b: Seeded | null, aFrom?: string, bFrom?: string, places?: [number, number]) => {
    const g: BGame = { id, label, week, bracket, a, b, aFrom, bFrom, status: status(week, a, b), places, purpose: PURPOSE[id] };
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
  const lb1 = mk('lb1', 'Toilet Bowl opening round · Division 1', W, 'losers', s(1, 4), s(1, 5));
  const lb2 = mk('lb2', 'Toilet Bowl opening round · Division 2', W, 'losers', s(2, 4), s(2, 5));
  const sf1 = mk('sf1', 'Semifinal · Division 1', W + 1, 'champ', s(1, 1), wc1.winner ?? null, undefined, 'Division 1 Wild Card winner');
  const sf2 = mk('sf2', 'Semifinal · Division 2', W + 1, 'champ', s(2, 1), wc2.winner ?? null, undefined, 'Division 2 Wild Card winner');
  mk('p5', 'Fifth-place game', W + 1, 'champ', wc1.loser ?? null, wc2.loser ?? null, 'Division 1 Wild Card loser', 'Division 2 Wild Card loser', [5, 6]);
  mk('p7', 'Seventh-place game', W + 1, 'losers', lb1.winner ?? null, lb2.winner ?? null, 'Division 1 winner', 'Division 2 winner', [7, 8]);
  mk('tb', 'Toilet Bowl Final', W + 1, 'losers', lb1.loser ?? null, lb2.loser ?? null, 'Division 1 loser', 'Division 2 loser', [9, 10]);
  mk('ch', 'Championship', W + 2, 'champ', sf1.winner ?? null, sf2.winner ?? null, 'Division 1 winner', 'Division 2 winner', [1, 2]);
  mk('p3', 'Third-place game', W + 2, 'champ', sf1.loser ?? null, sf2.loser ?? null, 'Division 1 semifinal loser', 'Division 2 semifinal loser', [3, 4]);

  const placements: Record<string, number> = {};
  for (const g of games) if (g.places && g.winner && g.loser) { placements[g.winner.key] = g.places[0]; placements[g.loser.key] = g.places[1]; }
  const champion = games.find((g) => g.id === 'ch')?.winner;
  return { games, placements, champion: inp.seasonComplete ? champion : undefined, provisionalChampion: champion };
}
