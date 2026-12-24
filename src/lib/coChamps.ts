// Seasons with two champions by league decision (officials confirmed, Dec 2026). The schedule simulations and the injury
// replays only know who won the final on Sleeper, so every number or sentence about "a title he didn't get" checks here
// first: a co-champion is a champion everywhere (4.0). Team numbers are that season's Sleeper roster ids.
export const CO_CHAMPIONS: Record<string, string[]> = { '2022': ['2', '4'] }; // Ryan Gaunder (won the final) and Kyle Krager
export const sharedTitle = (season: string | number, rid: string | number) => (CO_CHAMPIONS[String(season)] ?? []).includes(String(rid));
