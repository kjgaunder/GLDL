// Which way a franchise is headed: one rule for the whole site (Teams, team pages, Around the League, trade tools).
// Built from league ranks (win now, long term, draft picks, young talent) and the age of the lineup, so it only ever
// compares GLDL teams with each other. A weak team with picks or young talent is rebuilding, on purpose; "Needs a reset"
// is only for a team that is weak now, weak later and short on both (league note, Dec 2026).
import { ordinal } from './format';

export type DirKey = 'favorite' | 'contender' | 'aging' | 'emerging' | 'fringe' | 'retool' | 'rebuild' | 'early' | 'middle' | 'reset';
export interface DirIn { n: number; win: number; long: number; picks: number; young: number; /** average age of the best lineup, kickers and defenses left out */ coreAge?: number | null }
export interface Direction { key: DirKey; label: string; /** color class of its tag */ cls: string; /** competing this season, building for later, or in between */ side: 'win' | 'build' | 'between'; why: string; advice: string }

const INFO: Record<DirKey, Omit<Direction, 'key' | 'why'>> = {
  favorite: { label: 'Championship favorite', cls: 'gold', side: 'win', advice: 'Go for it. Depth and future picks are there to fix the one spot that could cost you a title.' },
  contender: { label: 'Contender', cls: 'green', side: 'win', advice: 'Good enough to win now. Upgrade the thinnest starting spot while the price is still a pick or a bench player.' },
  aging: { label: 'Aging contender', cls: 'orange', side: 'win', advice: 'The window is open now and closing. Push in this year, or sell the oldest starters while they still bring something back.' },
  emerging: { label: 'Emerging contender', cls: 'teal', side: 'between', advice: 'Young and nearly there. Keep the core and add one proven starter when the price is fair.' },
  fringe: { label: 'Fringe contender', cls: 'mint', side: 'between', advice: 'One real upgrade from contending. Package depth into a starter rather than buying more depth.' },
  retool: { label: 'Retooling', cls: 'blue', side: 'between', advice: 'Competitive with picks to spend. Swap aging pieces for younger ones without tearing it down.' },
  rebuild: { label: 'Rebuilding', cls: 'plum', side: 'build', advice: 'The picks are the plan. Keep turning older starters into firsts and players 24 or younger.' },
  early: { label: 'Early rebuild', cls: 'plum', side: 'build', advice: 'Started, not finished. The next step is turning the last veterans into picks.' },
  middle: { label: 'In the middle', cls: 'grey', side: 'between', advice: 'Not clearly a contender or a rebuilder. Picking a direction usually beats staying in the middle.' },
  reset: { label: 'Needs a reset', cls: 'red', side: 'build', advice: 'Short now, short later and short on picks. Selling starters for picks and young players is the fastest way back.' },
};

export function direction(x: DirIn): Direction {
  const at = (k: number) => Math.max(1, Math.round((k * x.n) / 10)), old = (x.coreAge ?? 26) >= 28;
  const key: DirKey = x.win <= at(2) && !(old && x.long > at(5)) ? 'favorite'
    : x.win <= at(4) ? (x.long > at(6) || (old && x.long > at(4)) ? 'aging' : 'contender')
    : x.win <= at(6) ? (x.long <= at(3) || x.young <= at(2) ? 'emerging' : x.long <= at(5) ? 'fringe' : x.picks <= at(4) ? 'retool' : 'middle')
    : x.picks <= at(3) ? 'rebuild' : x.young <= at(3) || (x.picks <= at(5) && x.long > at(6)) ? 'early'
    : x.win > at(7) && x.long > at(7) ? 'reset' : 'middle';
  const bits = [`${ordinal(x.win)} in win-now strength`, `${ordinal(x.long)} long term`, `${ordinal(x.picks)} in draft picks`, `${ordinal(x.young)} in young talent`];
  return { key, ...INFO[key], why: `${bits.slice(0, 3).join(', ')} and ${bits[3]}${x.coreAge != null ? `, with a lineup that averages ${x.coreAge.toFixed(1)} years old` : ''}.` };
}
/** Every direction and what it means, for the "how it works" lists. */
export const DIRECTIONS = (Object.keys(INFO) as DirKey[]).map((key) => ({ key, ...INFO[key] }));
