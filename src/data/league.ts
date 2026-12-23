// GLDL league configuration. Edit this file to correct identities, owner maps or
// season-specific details. Every Sleeper ID stays a string.

export const ROOT_LEAGUE_ID = '1316434193596567552'; // verified 2026-12-19: "Great Lakes Dynasty League", season 2026, 10 rosters
export const LEAGUE_TZ = 'America/Detroit';
export const FOUNDED = 2021;

export type PersonId = string;

export interface Person {
  id: PersonId;
  name: string;
  former?: boolean;
  note?: string;
}

export const PEOPLE: Person[] = [
  { id: 'kyle-gaunder', name: 'Kyle Gaunder' },
  { id: 'ryan-gaunder', name: 'Ryan Gaunder' },
  { id: 'alex-warman', name: 'Alex Warman' },
  { id: 'kyle-krager', name: 'Kyle Krager' },
  { id: 'lucas-meyer', name: 'Lucas Meyer' },
  { id: 'jake-taylor', name: 'Jake Taylor', note: 'Not the same person as Jake Bushu.' },
  { id: 'john-baird', name: 'John Baird', note: 'Not the same person as Jacob Gaunder.' },
  { id: 'colin-brushwyler', name: 'Colin Brushwyler' },
  { id: 'creighton-lee', name: 'Creighton Lee' },
  { id: 'curtis-elliot', name: 'Curtis Elliot', note: 'Co-manages one team with Josiah Goff.' },
  { id: 'josiah-goff', name: 'Josiah Goff', note: 'Co-manages one team with Curtis Elliot.' },
  { id: 'josh-bushu', name: 'Josh Bushu', former: true },
  { id: 'jake-bushu', name: 'Jake Bushu', former: true, note: 'Not the same person as Jake Taylor.' },
  { id: 'jacob-gaunder', name: 'Jacob Gaunder', former: true, note: 'Not the same person as John Baird.' },
];

export const personById = (id: PersonId) => PEOPLE.find((p) => p.id === id);

// Sleeper user_id -> person. Verified against league users endpoints on 2026-12-19.
// A user_id maps to one person in every season unless SEASON_OWNER_OVERRIDES says otherwise.
export const OWNER_MAP: Record<string, PersonId> = {
  '849704983745138688': 'alex-warman', // AlexWarman
  '850148804517789696': 'ryan-gaunder', // rgaunder09
  '850179636926185472': 'kyle-krager', // Krager5
  '850180961692913664': 'lucas-meyer', // lucasmeyer22
  '850195419215552512': 'kyle-gaunder', // spectsg25
  '999456095183687680': 'colin-brushwyler', // brushy33
  '1012509387992178688': 'creighton-lee', // Leezo9
  '1126898119972691968': 'jake-taylor', // JakeTaylor24 (TheAbusmentPark22 in 2024–25)
  '1258089113249140736': 'john-baird', // jbaird33
  '1330405580711411712': 'curtis-elliot', // curtiebounce
  '1330579980115021824': 'josiah-goff', // josigo1717
  '850207055510896640': 'josh-bushu', // JBush96
  '850774960233377792': 'jake-bushu', // bushu10
  '991921440377118720': 'jacob-gaunder', // Gaunder32New (2023–24)
};

// season -> { user_id -> person } for exceptions (e.g. an account shared or reassigned).
export const SEASON_OWNER_OVERRIDES: Record<string, Record<string, PersonId>> = {};

export const OFFICIALS = [
  { office: 'Commissioner', person: 'ryan-gaunder', duty: 'Makes final league decisions' },
  { office: 'Co-Commissioner', person: 'alex-warman', duty: 'Rules when the Commissioner is involved' },
  { office: 'Assistant to the Commissioner', person: 'kyle-gaunder', duty: 'Administers Sleeper and serves as backup' },
];

// C1 divisions (2026 onward). Joint team listed by both people.
export const DIVISIONS: { name: string; members: PersonId[][] }[] = [
  { name: 'Division 1', members: [['kyle-gaunder'], ['alex-warman'], ['lucas-meyer'], ['colin-brushwyler'], ['john-baird']] },
  { name: 'Division 2', members: [['ryan-gaunder'], ['jake-taylor'], ['kyle-krager'], ['creighton-lee'], ['curtis-elliot', 'josiah-goff']] },
];

// Optional official override of the home-page phase: null = automatic.
export const PHASE_OVERRIDE: null | 'regular' | 'playoffs' | 'offseason' = null;

// Items officials need to review. Shown on the Diagnostics page and next to affected data.
/** Settled by officials (Dec 2026): 2022 co-champions, Alex's 2025 PF (Sleeper), award formulas, Jacob's unidentified
 *  2022–24 team, and Record > PF > PA standings for the 8-team seasons. */
export const OFFICIAL_FLAGS: { id: string; area: string; text: string }[] = [
  { id: 'history-2021', area: '2021 season', text: '2021 was played outside Sleeper. Ranks 1–4, records and points are unknown; only the champion, runner-up, last place and ranks 5–8 are documented.' },
  { id: 'league-name', area: 'Sleeper names', text: 'Seasons 2022–2025 were named "Legendary Dynasty 1" in Sleeper; 2026 is "Great Lakes Dynasty League". GLDL is used throughout.' },
];

/** Trades the league undid. All GLDL trades happen in Sleeper; these were rescinded afterwards. */
export const RESCINDED_TRADES = [
  { people: ['john-baird', 'ryan-gaunder', 'colin-brushwyler'], playerName: 'Caleb Williams', note: 'Three-way trade with Caleb Williams between John, Ryan and Colin, rescinded afterwards.' },
];

/** Pairs kept out of featured rivalries (head-to-head pages still show the records). */
export const RIVALRY_EXCLUDE: [string, string][] = [['john-baird', 'kyle-krager']];
