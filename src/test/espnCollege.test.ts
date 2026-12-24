import { describe, expect, it } from 'vitest';
import { liveProspect, pickAthlete, plain, readAthlete } from '../lib/espnCollege';

// Trimmed from ESPN's real answers on Dec 24, 2026 (site.api.espn.com): a search with two Charlie Beckers, and the Indiana one's card.
const who = (id: string, displayName: string, location: string, abbreviation: string, league = 'college-football') => ({ id, displayName, type: 'player', sport: 'football', league, teamRelationships: [{ type: 'team', displayName: `${location} X`, core: { location } }], position: { abbreviation } });
const SEARCH = { count: 2, items: [who('5146735', 'Charlie Becker', 'Indiana', 'WR'), who('5382270', 'Charlie Becker', 'Charlotte', 'LS')] };
const stat = (name: string, displayName: string, displayValue: string) => ({ name, displayName, abbreviation: 'X', displayValue });
const CARD = { athlete: { id: '5146735', displayName: 'Charlie Becker', displayHeight: '6\' 4"', displayWeight: '208 lbs', displayExperience: 'Junior',
  statsSummary: { displayName: '2026 season stats', statistics: [stat('receptions', 'Receptions', '73'), stat('receivingYards', 'Receiving Yards', '1,409'), stat('receivingTouchdowns', 'Receiving Touchdowns', '15'), stat('yardsPerReception', 'Yards Per Reception', '19.3')] } } };

describe('live rookie numbers from ESPN', () => {
  it('finds the right player only when the name, school and position all match one man', () => {
    expect(pickAthlete(SEARCH, 'Charlie Becker', 'Indiana', 'WR')).toBe('5146735');
    expect(pickAthlete(SEARCH, 'Charlie Becker', 'Charlotte', 'WR')).toBeNull(); // the long snapper is not him
    expect(pickAthlete(SEARCH, 'Charlie Becker', 'Indiana State', 'WR')).toBeNull();
    expect(pickAthlete({ items: [who('1', 'Cam Coleman', 'Texas Tech', 'WR'), who('2', 'Cam Coleman', 'Texas', 'WR')] }, 'Cam Coleman', 'Texas', 'WR')).toBe('2'); // Texas is not Texas Tech
    expect(pickAthlete({ items: [who('1', 'Mark Fletcher Jr.', 'Miami', 'RB'), who('2', 'Mark Fletcher', 'Miami (OH)', 'RB')] }, 'Mark Fletcher', 'Miami', 'RB')).toBe('1');
    expect(pickAthlete({ items: [who('1', 'T.J. Moore', 'Clemson', 'WR')] }, 'TJ Moore', 'Clemson', 'WR')).toBe('1'); expect(pickAthlete({ items: [who('1', 'Gio Lopez', 'Wake Forest', 'QB')] }, 'Giovanni Lopez', 'Wake Forest', 'QB')).toBe('1');
    expect(pickAthlete({ items: [who('1', 'Dorian Thomas', 'California', 'TE')] }, 'Dorian Thomas', 'Cal', 'TE')).toBe('1');
    expect(pickAthlete({ items: [who('1', 'Nick Marsh', 'Indiana', 'WR'), who('2', 'Nick Marsh', 'Indiana', 'WR')] }, 'Nick Marsh', 'Indiana', 'WR')).toBeNull(); // two the same: don't guess
    expect(pickAthlete({ items: [who('1', 'Nick Marsh', 'Indiana', 'WR', 'nfl')] }, 'Nick Marsh', 'Indiana', 'WR')).toBeNull(); expect(pickAthlete(null, 'A', 'B', 'WR')).toBeNull(); expect(pickAthlete({}, 'A', 'B', 'WR')).toBeNull();
    expect(plain('Trey\'Dez Green')).toBe('treydezgreen'); expect(plain('Isaiah Sategna III')).toBe(plain('isaiah sategna'));
  });
  it('reads class, size and the season line the way the profile shows them', () => {
    expect(readAthlete(CARD)).toEqual({ classYear: 'Junior', height: '6-4', weight: '208 lb', season: '2026', line: '73 catches, 1,409 yards, 15 touchdowns' });
    const rb = { athlete: { displayHeight: '6\' 1"', displayWeight: '225 lbs', displayExperience: 'Junior', statsSummary: { displayName: '2026 season stats', statistics: [stat('rushingAttempts', 'Rushing Attempts', '216'), stat('rushingYards', 'Rushing Yards', '1,057'), stat('rushingTouchdowns', 'Rushing Touchdowns', '17'), stat('yardsPerRushAttempt', 'Yards Per Rush Attempt', '4.9')] } } };
    expect(readAthlete(rb)!.line).toBe('216 carries, 1,057 yards, 17 rushing touchdowns');
    const qb = { athlete: { displayExperience: 'Sophomore', statsSummary: { displayName: '2026 season stats', statistics: [stat('passingYards', 'Passing Yards', '3,926'), stat('passingTouchdowns', 'Passing Touchdowns', '34'), stat('interceptions', 'Interceptions', '11'), stat('adjQBR', 'Adjusted QBR', '75.0')] } } };
    expect(readAthlete(qb)).toEqual({ classYear: 'Sophomore', height: undefined, weight: undefined, season: '2026', line: '3,926 passing yards, 34 touchdowns, 11 interceptions, 75.0 QBR' });
    // a stat ESPN adds later still reads sensibly; a card with nothing useful is nothing
    expect(readAthlete({ athlete: { statsSummary: { displayName: '2027 season stats', statistics: [stat('longReception', 'Long Reception', '80')] } } })!.line).toBe('80 long reception');
    expect(readAthlete({ athlete: {} })).toBeNull(); expect(readAthlete({})).toBeNull(); expect(readAthlete(null)).toBeNull();
    expect(readAthlete({ athlete: { displayHeight: 'tall', displayWeight: 'heavy', displayExperience: 'Senior' } })).toEqual({ classYear: 'Senior', height: undefined, weight: undefined, season: undefined, line: undefined });
  });
  it('asks ESPN twice, and falls back to nothing when it can’t be reached or the match isn’t certain', async () => {
    const calls: string[] = [], ok = (body: unknown) => ({ ok: true, json: async () => body });
    const net = async (u: string) => { calls.push(u); return u.includes('/search?') ? ok(SEARCH) : ok(CARD); };
    const got = await liveProspect('Charlie Becker', 'Indiana', 'WR', net, 1000);
    expect(got).toMatchObject({ id: '5146735', classYear: 'Junior', line: '73 catches, 1,409 yards, 15 touchdowns', at: 1000 });
    expect(calls).toHaveLength(2); expect(calls[0]).toContain('site.api.espn.com/apis/common/v3/search?query=Charlie%20Becker'); expect(calls[1]).toMatch(/college-football\/athletes\/5146735$/);
    expect(await liveProspect('Charlie Becker', 'Charlotte', 'WR', net)).toBeNull(); // no certain match: nothing, never a guess
    expect(await liveProspect('Nobody', 'Nowhere', 'QB', async () => { throw new Error('offline'); })).toBeNull();
    expect(await liveProspect('Nobody', 'Nowhere', 'QB', async () => ({ ok: false, json: async () => ({}) }))).toBeNull();
  });
});
