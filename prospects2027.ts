// The incoming 2027 NFL rookie class for the mock draft, until Sleeper adds the real rookies after the NFL draft.
// Names, positions and schools only. The order is the site's own consensus of public superflex rookie rankings:
// Dynasty Nerds' big board (Dec 16, 2026), the RotoBaller (December 2026) and Dynasty League Football (Dec 11, 2026)
// superflex rookie mock drafts, and Draft Sharks' top 75, which lists more players but carries an earlier date
// (it orders everyone the December lists leave out). lists = how many of the four sources include the player.
// Checked Dec 22, 2026 against the Pro Football Network and Draftanomics declaration trackers and the news: players
// who had announced a return to college for 2027 or a transfer are left out (Dante Moore, LaNorris Sellers, Julian
// Sayin, Fluff Bothwell, Benjamin Brahmer and Duce Robinson returning; Omarion Miller and Mario Craver transferring).
// Underclassmen still deciding (Jeremiah Smith, Charlie Becker, CJ Carr, Arch Manning, Darian Mensah and others)
// choose in January, so the class will still change.
export interface Prospect { rank: number; name: string; pos: 'QB' | 'RB' | 'WR' | 'TE'; school: string; lists: number }
export const PROSPECTS_AS_OF = 'December 2026';
/** When the list was last checked for players who announced a return to college or a transfer. */
export const PROSPECTS_CHECKED = 'Dec 22, 2026';
export const PROSPECTS_SOURCES = 'Dynasty Nerds, RotoBaller, Dynasty League Football and Draft Sharks';
export const PROSPECTS_2027: Prospect[] = [
  { rank: 1, name: "Jeremiah Smith", pos: 'WR', school: "Ohio State", lists: 4 },
  { rank: 2, name: "Charlie Becker", pos: 'WR', school: "Indiana", lists: 4 },
  { rank: 3, name: "Drew Mestemaker", pos: 'QB', school: "Oklahoma State", lists: 4 },
  { rank: 4, name: "Jadan Baugh", pos: 'RB', school: "Florida", lists: 4 },
  { rank: 5, name: "Darian Mensah", pos: 'QB', school: "Miami", lists: 4 },
  { rank: 6, name: "Nick Marsh", pos: 'WR', school: "Indiana", lists: 4 },
  { rank: 7, name: "CJ Carr", pos: 'QB', school: "Notre Dame", lists: 4 },
  { rank: 8, name: "KJ Duff", pos: 'WR', school: "Rutgers", lists: 3 },
  { rank: 9, name: "Jackson Harris", pos: 'WR', school: "LSU", lists: 4 },
  { rank: 10, name: "Reed Harris", pos: 'WR', school: "Arizona State", lists: 3 },
  { rank: 11, name: "Austin Simmons", pos: 'QB', school: "Missouri", lists: 3 },
  { rank: 12, name: "Cam Coleman", pos: 'WR', school: "Texas", lists: 4 },
  { rank: 13, name: "Trey'Dez Green", pos: 'TE', school: "LSU", lists: 3 },
  { rank: 14, name: "Arch Manning", pos: 'QB', school: "Texas", lists: 4 },
  { rank: 15, name: "Kewan Lacy", pos: 'RB', school: "Ole Miss", lists: 3 },
  { rank: 16, name: "Jamari Johnson", pos: 'TE', school: "Oregon", lists: 3 },
  { rank: 17, name: "Deuce Alexander", pos: 'WR', school: "Ole Miss", lists: 2 },
  { rank: 18, name: "Ryan Coleman-Williams", pos: 'WR', school: "Alabama", lists: 3 },
  { rank: 19, name: "Trinidad Chambliss", pos: 'QB', school: "Ole Miss", lists: 2 },
  { rank: 20, name: "Jamal Roberts", pos: 'RB', school: "Missouri", lists: 2 },
  { rank: 21, name: "Nate Frazier", pos: 'RB', school: "Georgia", lists: 3 },
  { rank: 22, name: "Wyatt Young", pos: 'WR', school: "Oklahoma State", lists: 2 },
  { rank: 23, name: "Ahmad Hardy", pos: 'RB', school: "Missouri", lists: 2 },
  { rank: 24, name: "Ryan Wingo", pos: 'WR', school: "Texas", lists: 2 },
  { rank: 25, name: "Luke Reynolds", pos: 'TE', school: "Virginia Tech", lists: 3 },
  { rank: 26, name: "Bryant Wesco", pos: 'WR', school: "Clemson", lists: 2 },
  { rank: 27, name: "Jayden Maiava", pos: 'QB', school: "USC", lists: 2 },
  { rank: 28, name: "Junior Sherrill", pos: 'WR', school: "Vanderbilt", lists: 2 },
  { rank: 29, name: "Carlos Hernandez", pos: 'WR', school: "Wake Forest", lists: 1 },
  { rank: 30, name: "Wayshawn Parker", pos: 'RB', school: "Utah", lists: 1 },
  { rank: 31, name: "Collin Dixon", pos: 'WR', school: "Illinois", lists: 1 },
  { rank: 32, name: "Aiden Flora", pos: 'RB', school: "Iowa State", lists: 1 },
  { rank: 33, name: "Mark Fletcher", pos: 'RB', school: "Miami", lists: 1 },
  { rank: 34, name: "Dylan Riley", pos: 'RB', school: "Boise State", lists: 1 },
  { rank: 35, name: "Isaac Brown", pos: 'RB', school: "Louisville", lists: 1 },
  { rank: 36, name: "Isaiah Sategna III", pos: 'WR', school: "Oklahoma", lists: 1 },
  { rank: 37, name: "DJ Vonnahme", pos: 'TE', school: "Iowa", lists: 1 },
  { rank: 38, name: "Antwan Raymond", pos: 'RB', school: "Rutgers", lists: 1 },
  { rank: 39, name: "LJ Martin", pos: 'RB', school: "BYU", lists: 1 },
  { rank: 40, name: "Cameron Dickey", pos: 'RB', school: "Texas Tech", lists: 1 },
  { rank: 41, name: "Raleek Brown", pos: 'RB', school: "Texas", lists: 1 },
  { rank: 42, name: "Terrance Carter", pos: 'TE', school: "Texas Tech", lists: 1 },
  { rank: 43, name: "Connor Weigman", pos: 'QB', school: "Houston", lists: 1 },
  { rank: 44, name: "TJ Moore", pos: 'WR', school: "Clemson", lists: 1 },
  { rank: 45, name: "Amare Thomas", pos: 'WR', school: "Houston", lists: 1 },
  { rank: 46, name: "Cam Cook", pos: 'RB', school: "West Virginia", lists: 1 },
  { rank: 47, name: "Wayne Knight", pos: 'RB', school: "UCLA", lists: 1 },
  { rank: 48, name: "Waymond Jordan", pos: 'RB', school: "USC", lists: 1 },
  { rank: 49, name: "Brendan Sorsby", pos: 'QB', school: "Texas Tech", lists: 1 },
  { rank: 50, name: "DeSean Bishop", pos: 'RB', school: "Tennessee", lists: 1 },
  { rank: 51, name: "Nyck Harbor", pos: 'WR', school: "South Carolina", lists: 1 },
  { rank: 52, name: "Rocky Beers", pos: 'TE', school: "Oklahoma", lists: 1 },
  { rank: 53, name: "Hollywood Smothers", pos: 'RB', school: "Texas", lists: 1 },
  { rank: 54, name: "Mike Matthews", pos: 'WR', school: "Tennessee", lists: 1 },
  { rank: 55, name: "Chris Marshall", pos: 'WR', school: "Arkansas", lists: 1 },
  { rank: 56, name: "Justice Haynes", pos: 'RB', school: "Georgia Tech", lists: 1 },
  { rank: 57, name: "Beau Sparks", pos: 'WR', school: "Texas State", lists: 1 },
  { rank: 58, name: "Justin Bowick", pos: 'WR', school: "Oklahoma State", lists: 1 },
  { rank: 59, name: "Cooper Barkate", pos: 'WR', school: "Miami", lists: 1 },
  { rank: 60, name: "CJ Bailey", pos: 'QB', school: "NC State", lists: 1 },
  { rank: 61, name: "CJ Baxter", pos: 'RB', school: "Kentucky", lists: 1 },
  { rank: 62, name: "Kamari Moulton", pos: 'RB', school: "Iowa", lists: 1 },
  { rank: 63, name: "Sam Leavitt", pos: 'QB', school: "LSU", lists: 1 },
  { rank: 64, name: "Easton Messer", pos: 'WR', school: "Florida Atlantic", lists: 1 },
  { rank: 65, name: "Giovanni Lopez", pos: 'QB', school: "Wake Forest", lists: 1 },
  { rank: 66, name: "Micahi Danzy", pos: 'WR', school: "Florida State", lists: 1 },
  { rank: 67, name: "Jahiem White", pos: 'RB', school: "North Texas", lists: 1 },
  { rank: 68, name: "Braylon Staley", pos: 'WR', school: "Tennessee", lists: 1 },
  { rank: 69, name: "Dorian Thomas", pos: 'TE', school: "Cal", lists: 1 },
  { rank: 70, name: "Keyjuan Brown", pos: 'RB', school: "Louisville", lists: 1 },
  { rank: 71, name: "Kenny Johnson", pos: 'WR', school: "Texas Tech", lists: 1 },
];
