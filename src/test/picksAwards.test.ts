// Weekly picks scoring and official award badges (Dec 2026).
import { describe, it, expect } from 'vitest';
import { firstKickoffs, gameKey, lockLabel, pickBoard, previewPicks, weekScores, winnerOf } from '../lib/picks';
import { managerAwardBadges, playerAwardBadges, teamAwardBadges, winnersBySeason } from '../lib/awardWinners';
import type { Game, Side } from '../lib/model';
import type { AwardRow } from '../lib/backend';

const side = (rosterId: number, points: number, people = [`p${rosterId}`]): Side => ({ rosterId, key: `2026:${rosterId}`, people: people as Side['people'], teamName: `Team ${rosterId}`, points });
const g = (week: number, a: Side, b: Side, final = true): Game => ({ id: `w${week}-${a.rosterId}`, season: '2026', weeks: [week], type: 'regular', a, b, final, winner: !final ? null : a.points > b.points ? 'a' : b.points > a.points ? 'b' : 'tie' });

describe('weekly picks', () => {
  const games = [g(1, side(8, 120), side(3, 100)), g(1, side(1, 90), side(2, 95)), g(2, side(3, 101), side(8, 101)), g(2, side(1, 80), side(2, 70), false)];
  it('names a game by its two rosters, smaller first, whichever side is home', () => {
    expect(gameKey(games[0])).toBe('3-8');
    expect(gameKey(games[1])).toBe('1-2');
  });
  it('knows the winner only once a game is final, and never for a tie', () => {
    expect(winnerOf(games[0])).toBe(8);
    expect(winnerOf(games[2])).toBeNull();
    expect(winnerOf(games[3])).toBeNull();
  });
  it('scores the leaderboard on decided games only, ties sharing a place', () => {
    const picks = [
      { person_id: 'kyle', name: 'Kyle', week: 1, game: '3-8', pick: 8 }, { person_id: 'kyle', name: 'Kyle', week: 1, game: '1-2', pick: 2 },
      { person_id: 'kyle', name: 'Kyle', week: 2, game: '3-8', pick: 3 }, { person_id: 'kyle', name: 'Kyle', week: 2, game: '1-2', pick: 1 },
      { person_id: 'alex', name: 'Alex', week: 1, game: '3-8', pick: 3 }, { person_id: 'alex', name: 'Alex', week: 1, game: '1-2', pick: 2 },
      { person_id: 'jake', name: 'Jake', week: 1, game: '3-8', pick: 3 }, { person_id: 'jake', name: 'Jake', week: 1, game: '1-2', pick: 2 },
    ];
    const b = pickBoard(picks, games, '2026');
    expect(b[0]).toMatchObject({ person: 'kyle', right: 2, decided: 2, made: 4, rank: 1, best: { week: 1, right: 2 } });
    expect(b.slice(1).map((r) => [r.person, r.right, r.rank])).toEqual([['alex', 1, 2], ['jake', 1, 2]]);
  });
  it('takes each week’s first kickoff from the NFL schedule and skips weeks it can’t read', async () => {
    const fake = (async (url: string) => {
      const w = Number(new URL(url).searchParams.get('week'));
      if (w === 17) return new Response('nope', { status: 500 });
      return Response.json({ events: [{ date: '2026-12-27T18:00Z' }, { date: '2026-12-25T01:15Z' }, { date: 'not a date' }] });
    }) as typeof fetch;
    expect(await firstKickoffs('2026', [16, 17], fake)).toEqual([{ week: 16, lock_at: '2026-12-25T01:15:00.000Z' }]);
  });
  it('scores one week so far, with the best of the week (ties share it)', () => {
    const wk = games.filter((x) => x.weeks[0] === 1);
    const r = weekScores([
      { person_id: 'kyle', name: 'Kyle', game: '3-8', pick: 8 }, { person_id: 'kyle', name: 'Kyle', game: '1-2', pick: 1 },
      { person_id: 'alex', name: 'Alex', game: '3-8', pick: 8 }, { person_id: 'alex', name: 'Alex', game: '1-2', pick: 2 },
    ], wk);
    expect(r.rows.map((x) => [x.person, x.right, x.decided])).toEqual([['kyle', 1, 2], ['alex', 2, 2]]);
    expect(r.best.map((x) => x.name)).toEqual(['Alex']);
    expect(r.done).toBe(true);
    expect(weekScores([], games.filter((x) => x.weeks[0] === 2)).done).toBe(false);
  });
  it('writes a lock time the way the league reads it', () => {
    expect(lockLabel('2026-12-25T01:15:00Z')).toBe('Thursday 8:15 PM ET');
  });
  it('the preview keeps picks in this browser only', async () => {
    const mem = new Map<string, string>();
    (globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => mem.set(k, v), removeItem: (k: string) => mem.delete(k) };
    const s = previewPicks({ person: 'kyle-gaunder', name: 'Kyle Gaunder' });
    await s.submit('2026', 15, '3-8', 8);
    expect((await s.week('2026', 15)).picks).toEqual([{ person_id: 'kyle-gaunder', name: 'Kyle Gaunder', game: '3-8', pick: 8, mine: true }]);
    await s.submit('2026', 15, '3-8', null);
    expect((await s.week('2026', 15)).picks).toEqual([]);
    expect(s.kind).toBe('preview');
  });
});

describe('official award winners', () => {
  const rows: AwardRow[] = [
    { season: '2026', award: 'MVP', winners: [{ people: ['kyle-gaunder'], player_id: '4984', player: 'Josh Allen', team: 'Revenge of the Smith' }], note: null, updated_at: '' },
    { season: '2026', award: 'Manager of the Year', winners: [{ people: ['kyle-gaunder'], team: 'Revenge of the Smith' }], note: 'Most points by 40', updated_at: '' },
    { season: '2025', award: 'Unluckiest Team', winners: [{ people: ['curtis-elliot', 'josiah-goff'] }], note: null, updated_at: '' },
  ];
  it('puts team and player awards on the manager’s shelf, newest first', () => {
    const b = managerAwardBadges(rows, 'kyle-gaunder');
    expect(b.map((x) => x.label)).toEqual(['2026 MVP', '2026 Manager of the Year']);
    expect(b[0].detail).toBe('Josh Allen on their team');
    expect(b[1].detail).toBe('Most points by 40');
  });
  it('matches a joint team’s season only with the same managers', () => {
    expect(teamAwardBadges(rows, '2025', ['curtis-elliot', 'josiah-goff'] as never).map((x) => x.label)).toEqual(['2025 Unluckiest Team']);
    expect(teamAwardBadges(rows, '2025', ['curtis-elliot'] as never)).toEqual([]);
  });
  it('gives the player his own award badges', () => {
    expect(playerAwardBadges(rows, '4984').map((x) => [x.label, x.detail])).toEqual([['2026 MVP', 'For Revenge of the Smith']]);
  });
  it('groups winners by season for the Hall of Fame', () => {
    expect(winnersBySeason(rows).map(([s, l]) => [s, l.map((r) => r.award)])).toEqual([['2026', ['MVP', 'Manager of the Year']], ['2025', ['Unluckiest Team']]]);
  });
});
