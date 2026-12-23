// Dec 2026 "fix all of those" pass: the season's champion from the final game, and sign-in on this device.
import { describe, it, expect, afterEach } from 'vitest';
import { HISTORY, applyLiveResults } from '../data/history';
import type { Game, Side } from '../lib/model';
import { allTime } from '../lib/history';

const side = (people: string[], points: number, rosterId: number): Side => ({ rosterId, key: `2026:${rosterId}`, people: people as Side['people'], teamName: 'T', points });
const game = (label: string, a: Side, b: Side, winner: Game['winner'], final = true): Game => ({ id: `2026-${label}`, season: '2026', weeks: [17], type: 'playoff', label, a, b, winner, final });
const h26 = () => HISTORY.find((h) => h.season === '2026')!;
const before = JSON.stringify(h26());
afterEach(() => { Object.assign(h26(), JSON.parse(before)); if (!('runnerUp' in JSON.parse(before))) delete h26().runnerUp; if (!('bottom' in JSON.parse(before))) delete h26().bottom; });

describe('the 2026 champion comes from the final Championship game', () => {
  const a = side(['kyle-gaunder'], 151.2, 1), b = side(['alex-warman'], 140.04, 2);
  it('waits while the Championship is undecided', () => {
    applyLiveResults('2026', [game('Championship', a, b, null, false)]);
    expect(h26().champions).toEqual([]);
  });
  it('fills in the champion and runner-up once it is final', () => {
    applyLiveResults('2026', [game('Championship', a, b, 'a')]);
    expect(h26().champions[0].people).toEqual(['kyle-gaunder']);
    expect(h26().runnerUp?.people).toEqual(['alex-warman']);
    // the all-time table counts the title without a separate hint
    expect(allTime(HISTORY, []).find((l) => l.person === 'kyle-gaunder')!.titles).toContain('2026');
  });
  it('fills in the Toilet Bowl Final loser', () => {
    applyLiveResults('2026', [game('Toilet Bowl Final', side(['jake-taylor'], 99, 3), side(['jacob-gaunder'], 101, 4), 'b')]);
    expect(h26().bottom).toEqual({ label: 'Toilet Bowl loser', people: ['jake-taylor'] });
  });
  it('never overwrites a season that already has its results recorded', () => {
    const h25 = HISTORY.find((h) => h.season === '2025')!;
    const champs = JSON.stringify(h25.champions);
    applyLiveResults('2025', [{ ...game('Championship', a, b, 'b'), season: '2025' }]);
    expect(JSON.stringify(h25.champions)).toBe(champs);
  });
});
