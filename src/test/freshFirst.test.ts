// 4.4.4: a saved copy of hourly numbers is only shown first while it is still recent (it used to be a week), and the
// season's biggest plays list.
import { beforeEach, describe, expect, it, vi } from 'vitest';

const store = new Map<string, { t: number; v: unknown }>();
vi.mock('../lib/cache', () => ({ cacheGet: async (k: string) => store.get(k), cacheSet: async (k: string, v: unknown) => { store.set(k, { t: Date.now(), v }); } }));
vi.mock('../lib/fixtures', () => ({ FIXTURES: {}, isFixtureMode: () => false }));
import { get, staleFirstFor, TTL } from '../lib/sleeper';
import { topPlays, type BigFile } from '../lib/plays';

const HOUR = 3_600_000, DAY = 24 * HOUR;
const answer = (body: unknown) => vi.fn(async () => ({ ok: true, status: 200, json: async () => body }) as unknown as Response);

describe('saved copies of slow-changing numbers', () => {
  beforeEach(() => { store.clear(); vi.restoreAllMocks(); });
  it('hourly numbers may be shown from a copy under two hours old, the daily player list from one under thirty hours', () => {
    expect(staleFirstFor(TTL.hour)).toBe(2 * HOUR); expect(staleFirstFor(TTL.day)).toBe(30 * HOUR); expect(staleFirstFor(TTL.archive)).toBe(30 * DAY + 6 * HOUR);
  });
  it('a 90-minute-old copy shows at once and is refreshed for next time', async () => {
    store.set('sl:/a', { t: Date.now() - 90 * 60_000, v: { week: 13 } }); const f = answer({ week: 15 }); vi.stubGlobal('fetch', f);
    const r = await get<{ week: number }>('/a', TTL.hour);
    expect(r.data.week).toBe(13); expect(r.stale).toBe(true); expect(f).toHaveBeenCalledTimes(1);
    await new Promise((x) => setTimeout(x, 0)); await new Promise((x) => setTimeout(x, 0));
    expect((store.get('sl:/a')!.v as { week: number }).week).toBe(15);
    expect((await get<{ week: number }>('/a', TTL.hour)).data.week).toBe(15);
  });
  it('a copy from four days ago is not shown: the page waits for the fresh numbers (the Gibbs game log)', async () => {
    store.set('sl:/b', { t: Date.now() - 4 * DAY, v: { week: 13 } }); vi.stubGlobal('fetch', answer({ week: 15 }));
    const r = await get<{ week: number }>('/b', TTL.hour);
    expect(r.data.week).toBe(15); expect(r.stale).toBe(false); expect(r.fromCache).toBe(false);
  });
  it('but if Sleeper cannot be reached, the old copy is still better than nothing', async () => {
    store.set('sl:/c', { t: Date.now() - 4 * DAY, v: { week: 13 } }); vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('offline'); }));
    const r = await get<{ week: number }>('/c', TTL.hour);
    expect(r.data.week).toBe(13); expect(r.stale).toBe(true);
  });
  it('a fresh copy is used without asking Sleeper again', async () => {
    store.set('sl:/d', { t: Date.now() - 10 * 60_000, v: { week: 15 } }); const f = answer({ week: 16 }); vi.stubGlobal('fetch', f);
    expect((await get<{ week: number }>('/d', TTL.hour)).data.week).toBe(15); expect(f).not.toHaveBeenCalled();
  });
});

describe('the season’s biggest plays', () => {
  const row = (w: number, pts: number, c = 'R', yds = 50): BigFile['p'][string][number] => [w, 2, '5:00', pts, c, yds, 'CHI@DET', ''];
  const f: BigFile = { v: 1, season: '2026', week: 15, p: {
    a: [row(12, 1800, 'R', 70), row(15, 1700, 'R', 57), row(8, 900), row(10, 900, 'R', 28), row(2, 800, 'C', 11), row(3, 800, 'C', 11)],
    b: [row(1, 2000, 'P', 80), row(4, 600)],
    c: [row(5, 1700, 'C', 60)],
  } };
  it('puts every player’s plays in one list, most GLDL points first, longer play first on a tie', () => {
    const t = topPlays(f, 4);
    expect(t.map((p) => [p.pid, p.pts])).toEqual([['b', 20], ['a', 18], ['c', 17], ['a', 17]]);
    expect(t[1]).toMatchObject({ w: 12, c: 'R', yds: 70, at: 'CHI@DET' });
  });
  it('can keep only the plays that pass a test (in a GLDL lineup)', () => {
    expect(topPlays(f, 25, (p) => p.pid !== 'b').map((p) => p.pid)).toEqual(['a', 'c', 'a', 'a', 'a', 'a', 'a']);
  });
  it('stops where the saved data can no longer rank every play: a player with all six of his kept plays in the list', () => {
    // a's six kept plays are all in the top 25, so a seventh play of his worth up to 8 may have been dropped: nothing under 8 is listed
    const t = topPlays(f, 25);
    expect(t.map((p) => p.pts)).toEqual([20, 18, 17, 17, 9, 9, 8, 8]); expect(t.some((p) => p.pid === 'b' && p.pts === 6)).toBe(false);
    // a shorter list that doesn't reach his sixth play is complete as it stands
    expect(topPlays(f, 5).length).toBe(5);
  });
});
