// Season facts transcribed from "GLDL League History 2021–2026" (PDF).
// Source of record for 2021 and for season-level designations (champions, punishments).
// Sleeper game data fills in weekly results for 2022 onward.
import type { PersonId } from './league';
import type { Game } from '../lib/model';

export interface HistRow {
  rank: number | null; // null = unknown
  people: PersonId[];
  wins: number | null;
  losses: number | null;
  pf: number | null;
  team?: string;
  division?: 1 | 2;
}

export interface HistSeason {
  season: string;
  teams: number;
  source: string;
  coverage: 'full' | 'partial' | 'snapshot';
  champions: { people: PersonId[]; points: number | null; label?: string }[];
  runnerUp?: { people: PersonId[]; points: number | null };
  championshipWeeks?: string;
  bottom?: { label: string; people: PersonId[] };
  punishment?: string | null;
  standings: HistRow[];
  notes?: string[];
}

const P = (...p: PersonId[]) => p;

export const HISTORY: HistSeason[] = [
  {
    season: '2026', teams: 10, coverage: 'snapshot', source: 'History PDF p.2–3 (regular season, Weeks 1–14)',
    champions: [], championshipWeeks: '15–17',
    punishment: 'Sign up for and run in a 5K',
    standings: [
      { rank: 1, division: 1, people: P('kyle-gaunder'), team: '- Revenge of the Smith', wins: 11, losses: 3, pf: 2669.13 },
      { rank: 2, division: 1, people: P('lucas-meyer'), team: 'Curt Top Iron Bottom', wins: 8, losses: 6, pf: 1897.92 },
      { rank: 3, division: 1, people: P('alex-warman'), team: 'Aaron Hernadez (Mr. IR)', wins: 6, losses: 8, pf: 2182.02 },
      { rank: 4, division: 1, people: P('colin-brushwyler'), team: 'Brushy Busch', wins: 6, losses: 8, pf: 1998.18 },
      { rank: 5, division: 1, people: P('john-baird'), team: 'Suka My Bazooka', wins: 3, losses: 11, pf: 1795.29 },
      { rank: 1, division: 2, people: P('creighton-lee'), team: 'Motor City Madman', wins: 11, losses: 3, pf: 2189.71 },
      { rank: 2, division: 2, people: P('ryan-gaunder'), team: 'MCDC’s Kneecaps', wins: 9, losses: 5, pf: 2403.97 },
      { rank: 3, division: 2, people: P('kyle-krager'), team: 'Sherlock Mahomes', wins: 8, losses: 6, pf: 2267.74 },
      { rank: 4, division: 2, people: P('curtis-elliot', 'josiah-goff'), team: 'The Foreigns', wins: 5, losses: 9, pf: 1753.68 },
      { rank: 5, division: 2, people: P('jake-taylor'), team: 'Egbuka Bazooka', wins: 3, losses: 11, pf: 1806.93 },
    ],
    notes: ['First 10-team season with divisions. Ranks are division seeds.', 'Postseason brackets in the PDF are unfinished; live results come from Sleeper.', 'Michael Jackson noises played in the background of the 2026 draft.'],
  },
  {
    season: '2025', teams: 8, coverage: 'full', source: 'History PDF p.4',
    champions: [{ people: P('kyle-gaunder'), points: 399.14 }],
    runnerUp: { people: P('ryan-gaunder'), points: 232.9 }, championshipWeeks: '16–17',
    bottom: { label: 'Toilet Bowl loser', people: P('jake-taylor') }, punishment: 'Armpit Waxing',
    standings: [
      { rank: 1, people: P('alex-warman'), wins: 11, losses: 2, pf: 2292.62 } /* PDF printed 2292.82; officials confirmed Sleeper's 2292.62 (Dec 2026) */,
      { rank: 2, people: P('kyle-krager'), wins: 9, losses: 4, pf: 2295.32 },
      { rank: 3, people: P('kyle-gaunder'), wins: 9, losses: 4, pf: 2245.9 },
      { rank: 4, people: P('ryan-gaunder'), wins: 6, losses: 7, pf: 1990.64 },
      { rank: 5, people: P('josh-bushu'), wins: 5, losses: 8, pf: 1831.92 },
      { rank: 6, people: P('john-baird'), wins: 5, losses: 8, pf: 1764.56 },
      { rank: 7, people: P('jake-taylor'), wins: 4, losses: 9, pf: 1868.14 },
      { rank: 8, people: P('lucas-meyer'), wins: 3, losses: 10, pf: 1651.1 },
    ],
  },
  {
    season: '2024', teams: 8, coverage: 'full', source: 'History PDF p.5',
    champions: [{ people: P('ryan-gaunder'), points: 428.84 }],
    runnerUp: { people: P('josh-bushu'), points: 261.52 }, championshipWeeks: '16–17',
    bottom: { label: 'Last place', people: P('alex-warman') }, punishment: 'Beer Mile',
    standings: [
      { rank: 1, people: P('ryan-gaunder'), wins: 9, losses: 4, pf: 2104.88 },
      { rank: 2, people: P('josh-bushu'), wins: 9, losses: 4, pf: 2096.76 },
      { rank: 3, people: P('jake-taylor'), wins: 8, losses: 5, pf: 2038.94 },
      { rank: 4, people: P('kyle-gaunder'), wins: 7, losses: 6, pf: 1989.84 },
      { rank: 5, people: P('kyle-krager'), wins: 5, losses: 8, pf: 2047.76 },
      { rank: 6, people: P('jacob-gaunder'), wins: 5, losses: 8, pf: 1954.7 },
      { rank: 7, people: P('lucas-meyer'), wins: 5, losses: 8, pf: 1894.6 },
      { rank: 8, people: P('alex-warman'), wins: 4, losses: 9, pf: 2019.86 },
    ],
  },
  {
    season: '2023', teams: 8, coverage: 'full', source: 'History PDF p.6',
    champions: [{ people: P('josh-bushu'), points: 305.68 }],
    // the PDF says 299.32; Sleeper's two weeks add up to 299.22, and Sleeper is what officials went with for 2025's PF
    runnerUp: { people: P('kyle-krager'), points: 299.22 }, championshipWeeks: '16–17',
    bottom: { label: 'Last place', people: P('jacob-gaunder') }, punishment: null,
    standings: [
      { rank: 1, people: P('kyle-krager'), wins: 10, losses: 3, pf: 2103.18 },
      { rank: 2, people: P('josh-bushu'), wins: 8, losses: 5, pf: 1968.24 },
      { rank: 3, people: P('alex-warman'), wins: 7, losses: 6, pf: 2006.02 } /* PDF printed 8–5; his games on Sleeper are 7–6, and the PDF's wins add up to 53 for 52 games */,
      { rank: 4, people: P('kyle-gaunder'), wins: 7, losses: 6, pf: 1958.4 },
      { rank: 5, people: P('lucas-meyer'), wins: 7, losses: 6, pf: 1951.3 },
      { rank: 6, people: P('ryan-gaunder'), wins: 6, losses: 7, pf: 2042.98 },
      { rank: 7, people: P('jake-bushu'), wins: 4, losses: 9, pf: 1714.56 },
      { rank: 8, people: P('jacob-gaunder'), wins: 3, losses: 10, pf: 1936.02 },
    ],
  },
  {
    season: '2022', teams: 8, coverage: 'full', source: 'History PDF p.7',
    champions: [
      { people: P('ryan-gaunder'), points: 310.36, label: 'Champion' },
      { people: P('kyle-krager'), points: 309.02, label: 'Champion / Damar Hamlin' },
    ],
    championshipWeeks: '16–17',
    bottom: { label: 'Last place', people: P('kyle-gaunder') }, punishment: null,
    standings: [
      { rank: 1, people: P('kyle-krager'), wins: 9, losses: 4, pf: 2262.1 },
      { rank: 2, people: P('josh-bushu'), wins: 9, losses: 4, pf: 2256.32 },
      { rank: 3, people: P('ryan-gaunder'), wins: 9, losses: 4, pf: 2144.24 },
      { rank: 4, people: P('lucas-meyer'), wins: 7, losses: 6, pf: 2008.8 },
      { rank: 5, people: P('jacob-gaunder'), wins: 7, losses: 6, pf: 1937.4 },
      { rank: 6, people: P('alex-warman'), wins: 5, losses: 8, pf: 1894.0 },
      { rank: 7, people: P('jake-bushu'), wins: 3, losses: 10, pf: 1881.92 } /* PDF printed 4–9; Sleeper has 3–10, and the PDF's wins add up to 53 for 52 games */,
      { rank: 8, people: P('kyle-gaunder'), wins: 3, losses: 10, pf: 1653.84 },
    ],
    notes: ['Two champions are recognized for 2022 (officials confirmed, Dec 2026): Ryan Gaunder won the final on Sleeper; Kyle Krager is co-champion by the Damar Hamlin designation. Both count as titles everywhere.'],
  },
  {
    season: '2021', teams: 8, coverage: 'partial', source: 'History PDF p.8 (played outside Sleeper)',
    champions: [{ people: P('josh-bushu'), points: null }],
    runnerUp: { people: P('kyle-krager'), points: null }, championshipWeeks: '16–17',
    bottom: { label: 'Last place', people: P('ryan-gaunder') }, punishment: null,
    standings: [
      { rank: null, people: P('josh-bushu'), wins: null, losses: null, pf: null },
      { rank: null, people: P('kyle-krager'), wins: null, losses: null, pf: null },
      { rank: null, people: P('jake-bushu'), wins: null, losses: null, pf: null },
      { rank: null, people: P('lucas-meyer'), wins: null, losses: null, pf: null },
      { rank: 5, people: P('jacob-gaunder'), wins: null, losses: null, pf: null },
      { rank: 6, people: P('alex-warman'), wins: null, losses: null, pf: null },
      { rank: 7, people: P('kyle-gaunder'), wins: null, losses: null, pf: null },
      { rank: 8, people: P('ryan-gaunder'), wins: null, losses: null, pf: null },
    ],
    notes: ['Ranks 1–4, records and points are unknown. They stay blank rather than estimated.'],
  },
];

export const USED_PUNISHMENTS = ['Beer Mile', 'Armpit Waxing'];

/**
 * A season that just finished: when Sleeper's Championship game is final but this file doesn't name the champion
 * yet, fill in the champion and runner-up from the game (and, from 2026 on, last place from the Toilet Bowl Final),
 * so banners, title counts, trophy shelves and trivia update on their own. Anything already written here wins.
 */
export function applyLiveResults(season: string, games: Game[]) {
  const h = HISTORY.find((x) => x.season === season);
  if (!h) return;
  const decided = (g: Game) => g.season === season && g.final && !!g.winner && g.winner !== 'tie';
  const ch = games.find((g) => g.label === 'Championship' && decided(g));
  if (ch && !h.champions.length) {
    const [w, l] = ch.winner === 'a' ? [ch.a, ch.b] : [ch.b, ch.a];
    h.champions = [{ people: w.people, points: w.points }];
    if (!h.runnerUp) h.runnerUp = { people: l.people, points: l.points };
  }
  const tb = games.find((g) => g.label === 'Toilet Bowl Final' && decided(g));
  if (tb && !h.bottom) h.bottom = { label: 'Toilet Bowl loser', people: (tb.winner === 'a' ? tb.b : tb.a).people };
}
