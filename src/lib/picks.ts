// Weekly picks (Dec 2026): owners pick the winner of each GLDL game before the week's first NFL kickoff. The database
// keeps the picks and the lock times (supabase update 8); the leaderboard is scored here against Sleeper's results.
import { api, type PickLock, type SeasonPick, type WeekPicks } from './backend';
import type { Game } from './model';
import { ranked } from './ties';

/** A game's name in the database: its two roster ids, smaller first ("3-8"). */
export const gameKey = (g: Pick<Game, 'a' | 'b'>) => { const [x, y] = [g.a.rosterId, g.b.rosterId].sort((p, q) => p - q); return `${x}-${y}`; };
/** The roster that won a final game (null while it's undecided, and for a tie). */
export const winnerOf = (g: Game) => (g.final && g.winner === 'a' ? g.a.rosterId : g.final && g.winner === 'b' ? g.b.rosterId : null);

/** Every GLDL game of one week that both teams are set for (regular season, playoffs and Toilet Bowl games). */
export const weekGames = (games: Game[], season: string, week: number) => games.filter((g) => g.season === season && g.weeks[0] === week);

export interface BoardRow { person: string; name: string; right: number; decided: number; made: number; best: { week: number; right: number } | null; rank: number }
/** The season leaderboard: correct picks of decided games (ties and unfinished games don't count either way). */
export function pickBoard(picks: SeasonPick[], games: Game[], season: string): BoardRow[] {
  const byGame = new Map(games.filter((g) => g.season === season).map((g) => [`${g.weeks[0]}|${gameKey(g)}`, g]));
  const by = new Map<string, { person: string; name: string; right: number; decided: number; made: number; weeks: Map<number, number> }>();
  for (const p of picks) {
    const e = by.get(p.person_id) ?? { person: p.person_id, name: p.name, right: 0, decided: 0, made: 0, weeks: new Map<number, number>() };
    e.made++;
    const g = byGame.get(`${p.week}|${p.game}`);
    const w = g ? winnerOf(g) : null;
    if (w != null) { e.decided++; if (w === p.pick) { e.right++; e.weeks.set(p.week, (e.weeks.get(p.week) ?? 0) + 1); } }
    by.set(p.person_id, e);
  }
  const rows = [...by.values()].map((e) => {
    const best = [...e.weeks].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
    return { person: e.person, name: e.name, right: e.right, decided: e.decided, made: e.made, best: best ? { week: best[0], right: best[1] } : null };
  });
  // most right first; the same number right with fewer decided picks is the better record
  return ranked(rows, (r) => r.right * 1000 - r.decided, rows.length).map((x) => ({ ...x.x, rank: x.rank }));
}

/** One week's picks scored so far: right and decided for each owner, and the best of the week. */
export function weekScores(picks: { person_id: string; name: string; game: string; pick: number }[], games: Game[]) {
  const win = new Map(games.map((g) => [gameKey(g), winnerOf(g)]));
  const by = new Map<string, { person: string; name: string; right: number; decided: number }>();
  for (const p of picks) {
    const e = by.get(p.person_id) ?? { person: p.person_id, name: p.name, right: 0, decided: 0 };
    const w = win.get(p.game);
    if (w != null) { e.decided++; if (w === p.pick) e.right++; }
    by.set(p.person_id, e);
  }
  const rows = [...by.values()];
  const top = Math.max(0, ...rows.map((r) => r.right));
  return { rows, best: top > 0 ? rows.filter((r) => r.right === top) : [], top, done: games.length > 0 && games.every((g) => g.final) };
}

/** A baseline for the leaderboard: always pick the team with the better record going into the week (then more
 *  points for). Scored on the same weeks the owners picked; games between equal teams are skipped. */
export function chalkScore(games: Game[], season: string, weeks: number[]) {
  const reg = games.filter((g) => g.season === season && g.type === 'regular' && g.final);
  const rec = (rid: number, w: number) => {
    let net = 0, pf = 0;
    for (const g of reg) {
      if (g.weeks[0] >= w || (g.a.rosterId !== rid && g.b.rosterId !== rid)) continue;
      const me = g.a.rosterId === rid ? g.a : g.b, op = me === g.a ? g.b : g.a;
      pf += me.points; net += me.points > op.points ? 1 : me.points < op.points ? -1 : 0;
    }
    return net * 1e6 + pf;
  };
  let right = 0, decided = 0;
  for (const w of new Set(weeks)) for (const g of weekGames(games, season, w)) {
    const win = winnerOf(g); if (win == null) continue;
    const ra = rec(g.a.rosterId, w), rb = rec(g.b.rosterId, w); if (ra === rb) continue;
    decided++; if ((ra > rb ? g.a.rosterId : g.b.rosterId) === win) right++;
  }
  return { right, decided };
}

/** The week's biggest upset: a winner that a third of the pickers or fewer took (at least three picked that game). */
export function upsetOf(picks: { game: string; pick: number }[], games: Game[]) {
  let best: { game: Game; side: Game['a']; count: number; total: number } | null = null;
  for (const g of games) {
    const win = winnerOf(g); if (win == null) continue;
    const k = gameKey(g); const ps = picks.filter((p) => p.game === k); if (ps.length < 3) continue;
    const count = ps.filter((p) => p.pick === win).length;
    if (count / ps.length > 1 / 3) continue;
    if (!best || count / ps.length < best.count / best.total) best = { game: g, side: win === g.a.rosterId ? g.a : g.b, count, total: ps.length };
  }
  return best;
}

/** "Thursday 8:15 PM ET" for a lock time. */
export const lockLabel = (iso: string) => {
  const d = new Date(iso);
  const day = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Detroit', weekday: 'long' }).format(d);
  const t = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Detroit', hour: 'numeric', minute: '2-digit' }).format(d);
  return `${day} ${t} ET`;
};

/** First kickoff of each NFL week, from ESPN's public schedule (the feed GLDL LIVE uses). */
export async function firstKickoffs(season: string, weeks: number[], fetcher: typeof fetch = fetch): Promise<{ week: number; lock_at: string }[]> {
  const out: { week: number; lock_at: string }[] = [];
  for (const w of weeks) {
    try {
      const r = await fetcher(`https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard?dates=${season}&seasontype=2&week=${w}`);
      if (!r.ok) continue;
      const j = (await r.json()) as { events?: { date?: string }[] };
      const t = (j.events ?? []).map((e) => Date.parse(e.date ?? '')).filter((x) => Number.isFinite(x));
      if (t.length) out.push({ week: w, lock_at: new Date(Math.min(...t)).toISOString() });
    } catch { /* that week stays as it is */ }
  }
  return out;
}

/** Where picks are kept: the league database, or (in the preview) this browser only, with no lock. */
export interface PickStore {
  kind: 'db' | 'preview';
  locks(season: string): Promise<PickLock[]>;
  week(season: string, week: number): Promise<WeekPicks>;
  season(season: string): Promise<SeasonPick[]>;
  submit(season: string, week: number, game: string, pick: number | null): Promise<void>;
}
export const dbPicks: PickStore = {
  kind: 'db',
  locks: (s) => api.pickLocks(s),
  week: (s, w) => api.weekPicks(s, w),
  season: (s) => api.seasonPicks(s),
  submit: (s, w, g, p) => api.submitPick(s, w, g, p),
};
const PREVIEW_KEY = 'gldl.preview.picks';
type Saved = Record<string, Record<string, number>>; // "season|week" -> game -> pick
const readSaved = (): Saved => { try { return JSON.parse(localStorage.getItem(PREVIEW_KEY) ?? '{}') as Saved; } catch { return {}; } };
export function previewPicks(me: { person: string; name: string } | null): PickStore {
  const mine = (season: string, week: number) => Object.entries(readSaved()[`${season}|${week}`] ?? {});
  return {
    kind: 'preview',
    locks: async () => [],
    week: async (s, w) => ({ lock_at: null, locked: false, pickers: mine(s, w).length ? 1 : 0, picks: me ? mine(s, w).map(([game, pick]) => ({ person_id: me.person, name: me.name, game, pick, mine: true })) : [] }),
    season: async (s) => (me ? Object.entries(readSaved()).filter(([k]) => k.startsWith(`${s}|`)).flatMap(([k, v]) => Object.entries(v).map(([game, pick]) => ({ person_id: me.person, name: me.name, week: Number(k.split('|')[1]), game, pick }))) : []),
    submit: async (s, w, g, p) => {
      const all = readSaved(); const k = `${s}|${w}`; const wk = { ...(all[k] ?? {}) };
      if (p == null) delete wk[g]; else wk[g] = p;
      all[k] = wk;
      try { localStorage.setItem(PREVIEW_KEY, JSON.stringify(all)); } catch { /* storage blocked */ }
    },
  };
}

export interface PickRecord { label: string; value: number; unit: string; who: { person: string; name: string; when?: string }[] }
/** Weekly picks records across seasons (Dec 2026): best single week, most perfect weeks, most weeks with the week's
 *  top score, and the best season. A week counts toward perfect weeks and weekly wins only once all its games are
 *  final; a perfect week needs at least three decided games. Ties share a record. */
export function pickRecords(seasons: { season: string; picks: SeasonPick[] }[], games: Game[]): PickRecord[] {
  const win = new Map(games.map((g) => [`${g.season}|${g.weeks[0]}|${gameKey(g)}`, winnerOf(g)]));
  const weekDone = new Map<string, boolean>();
  for (const g of games) { const k = `${g.season}|${g.weeks[0]}`; weekDone.set(k, (weekDone.get(k) ?? true) && g.final); }
  type W = { person: string; name: string; season: string; week: number; right: number; decided: number };
  const weeks = new Map<string, W>();
  for (const { season, picks } of seasons) for (const p of picks) {
    const w = win.get(`${season}|${p.week}|${p.game}`);
    const k = `${p.person_id}|${season}|${p.week}`;
    const e = weeks.get(k) ?? { person: p.person_id, name: p.name, season, week: p.week, right: 0, decided: 0 };
    if (w != null) { e.decided++; if (w === p.pick) e.right++; }
    weeks.set(k, e);
  }
  const all = [...weeks.values()].filter((w) => w.decided > 0);
  if (!all.length) return [];
  const top = <T,>(xs: T[], f: (x: T) => number) => { const m = Math.max(...xs.map(f)); return { m, xs: xs.filter((x) => f(x) === m) }; };
  const out: PickRecord[] = [];
  const bw = top(all, (w) => w.right);
  if (bw.m > 0) out.push({ label: 'Best week', value: bw.m, unit: 'right', who: bw.xs.map((w) => ({ person: w.person, name: w.name, when: `${w.season} Week ${w.week}` })) });
  // finished weeks only, for perfect weeks and weekly wins
  const done = all.filter((w) => weekDone.get(`${w.season}|${w.week}`));
  const count = (pred: (w: W) => boolean) => { const m = new Map<string, { person: string; name: string; n: number }>(); for (const w of done) if (pred(w)) { const e = m.get(w.person) ?? { person: w.person, name: w.name, n: 0 }; e.n++; m.set(w.person, e); } return [...m.values()]; };
  const perfect = count((w) => w.decided >= 3 && w.right === w.decided);
  if (perfect.length) { const t = top(perfect, (x) => x.n); out.push({ label: 'Most perfect weeks', value: t.m, unit: t.m === 1 ? 'week' : 'weeks', who: t.xs.map((x) => ({ person: x.person, name: x.name })) }); }
  const bestOf = new Map<string, number>();
  for (const w of done) { const k = `${w.season}|${w.week}`; bestOf.set(k, Math.max(bestOf.get(k) ?? 0, w.right)); }
  const wins = count((w) => w.right > 0 && w.right === bestOf.get(`${w.season}|${w.week}`));
  if (wins.length) { const t = top(wins, (x) => x.n); out.push({ label: 'Most weekly wins', value: t.m, unit: t.m === 1 ? 'week' : 'weeks', who: t.xs.map((x) => ({ person: x.person, name: x.name })) }); }
  const bySeason = new Map<string, { person: string; name: string; season: string; right: number }>();
  for (const w of all) { const k = `${w.person}|${w.season}`; const e = bySeason.get(k) ?? { person: w.person, name: w.name, season: w.season, right: 0 }; e.right += w.right; bySeason.set(k, e); }
  const bs = top([...bySeason.values()], (x) => x.right);
  if (bs.m > 0) out.push({ label: 'Best season', value: bs.m, unit: 'right', who: bs.xs.map((x) => ({ person: x.person, name: x.name, when: x.season })) });
  return out;
}
