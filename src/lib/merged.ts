// Old addresses of pages that now live on another page (the combined pages of Dec 2026), and the page each one
// opens. App.tsx redirects them (src/components/ToSection.tsx keeps their filters); this map lets lists and links tell
// that two addresses are the same page, and the tests check that menus and cards use the new addresses.
export const MERGED: Record<string, string> = {
  '/players/boom': '/kickoff', '/weather': '/kickoff',
  '/playoffs': '/league', '/brackets': '/league',
  '/explore/recap': '/league/around',
  '/explore/bonus': '/explore/analytics',
  '/explore/drafts': '/draft', '/explore/picks': '/draft', '/explore/board': '/draft',
  '/explore/partners': '/explore/trades',
  '/explore/score-records': '/explore/records', '/explore/watch': '/explore/records',
  '/explore/graveyard': '/hall', '/explore/byes': '/hall',
  '/explore/one-player': '/explore/whatif-rosters', '/explore/whatif': '/explore/whatif-rosters',
  '/explore/cuts': '/draft',
  '/explore': '/hall', '/history': '/hall',
  '/explore/alltime': '/hall', '/explore/managers': '/hall', // 4.5: Managers is a tab of the Hall of Fame
  '/proposals': '/meeting', '/vote': '/meeting',
  '/rivals': '/explore/h2h',
  '/explore/expendables': '/trade-center',
  '/more': '/s/office',
  // third round (Dec 22, 2026)
  '/rosters': '/teams', '/explore/dynasty': '/teams', '/explore/usage': '/teams',
  '/explore/corrections': '/scores', '/next-season': '/scores',
  '/trivia': '/picks',
  '/news': '/players',
  '/explore/monopoly': '/players/values',
  '/players/splits': '/players/stats', '/players/share': '/players/stats',
  '/explore/waivers': '/free-agents',
  '/explore/moves': '/explore/trades', '/explore/butterfly': '/explore/trades',
  '/explore/h2h/all': '/explore/h2h',
  '/explore/nemeses': '/explore/heartbreak', '/explore/villains': '/explore/heartbreak',
  '/explore/origins': '/explore/movement',
  // fourth round (Dec 22, 2026)
  '/explore/carry': '/explore/analytics', '/explore/td': '/explore/analytics', '/explore/continuity': '/explore/analytics', '/explore/exposure': '/explore/analytics',
  '/explore/power': '/teams',
  '/players/compare': '/compare',
  '/trade-finder': '/trade-center', '/trade-lab': '/trade-center', '/trade-block': '/trade-center',
  '/keepers': '/draft',
  '/explore/dna': '/hall',
  '/explore/spoilers': '/explore/heartbreak',
  '/sandbox': '/rules',
  '/calendar': '/s/office', '/pages': '/s/office',
  // the first round's merges and older addresses
  '/explore/odds': '/teams', '/explore/luck': '/teams',
  '/explore/churn': '/explore/movement', '/explore/revolving': '/explore/movement', '/explore/stash': '/explore/movement',
  '/insights': '/league/around', '/trades': '/explore/trades', '/records': '/explore/records',
};
/** The page an address opens: its path, with an old address swapped for the page that now holds it. */
export const pagePath = (to: string) => { const p = to.split(/[?#]/)[0]; return MERGED[p] ?? p; };
