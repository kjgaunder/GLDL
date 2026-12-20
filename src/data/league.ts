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
export const OFFICIAL_FLAGS: { id: string; area: string; text: string }[] = [
  { id: 'co-champs-2022', area: '2022 final', text: 'Sleeper scored the 2022 final 310.36–309.02 for Ryan Gaunder. The history PDF names both Ryan Gaunder and Kyle Krager champions (Damar Hamlin designation), while the 2024 rulebook’s winner history lists Kyle Krager as champion and Ryan Gaunder as runner-up. Both titles are shown; the head-to-head log counts the game by Sleeper\'s score. Officials can override.' },
  { id: 'b2-awards', area: 'Award criteria', text: 'Most Improved ("most additional wins and points"), Free Agent Acquisition and Rookie of the Year need precise criteria. Leaders are marked pending official selection.' },
  { id: 'pf-2025-alex', area: '2025 standings', text: 'Alex Warman’s 2025 Points For: the history PDF says 2292.82, Sleeper’s roster total says 2292.62. Records computed from Sleeper use 2292.62; the season table shows the PDF figure. Officials can confirm which is right.' },
  { id: 'history-2021', area: '2021 season', text: '2021 was played outside Sleeper. Ranks 1–4, records and points are unknown; only the champion, runner-up, last place and ranks 5–8 are documented.' },
  { id: 'rules-2022-2025', area: 'Rules before 2026', text: 'Only the 2024 rulebook is documented for the eight-team seasons. Its standings order (Record > Points For > Points Against, no head-to-head) is used for 2022–2025 calculations such as playoff odds rewinds. Season results themselves come from Sleeper and the history PDF.' },
  { id: 'jacob-fallback', area: 'Owner map', text: 'Jacob Gaunder\'s Sleeper account disappeared from some old leagues. When exactly one team in a season has no identifiable manager and the history PDF lists Jacob that season, the site credits that team to Jacob and marks it as assumed.' },
  { id: 'league-name', area: 'Sleeper names', text: 'Seasons 2022–2025 were named "Legendary Dynasty 1" in Sleeper; 2026 is "Great Lakes Dynasty League". GLDL is used throughout.' },
];

/** Trades the league undid. All GLDL trades happen in Sleeper; these were rescinded afterwards. */
export const RESCINDED_TRADES = [
  { people: ['john-baird', 'ryan-gaunder', 'colin-brushwyler'], playerName: 'Caleb Williams', note: 'Three-way trade with Caleb Williams between John, Ryan and Colin, rescinded afterwards.' },
];

/** Pairs kept out of featured rivalries (head-to-head pages still show the records). */
export const RIVALRY_EXCLUDE: [string, string][] = [['john-baird', 'kyle-krager']];
