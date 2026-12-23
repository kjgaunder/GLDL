// Data checks for officials (audit, Dec 2026). Read-only: each check compares two things the site holds that should
// agree (Sleeper's records and the games, a lineup's points and its starters, one player and one roster) and lists
// every place they don't. Nothing is fixed automatically; an official decides what a difference means.
import type { AllData, MovesData } from './allData';
import { lastSeasonWeek, regularWeeks, teamPeopleLabel, weekStarted, type SeasonData } from './model';
import type { SMatchup } from './sleeper';

export type CheckStatus = 'ok' | 'warn' | 'fail' | 'info';
export interface CheckRow { label: string; detail: string; to?: string }
export interface Check { key: string; title: string; what: string; status: CheckStatus; summary: string; rows: CheckRow[] }

const nm = (sd: SeasonData, rid: number) => teamPeopleLabel(sd.teams.find((t) => t.rosterId === rid)?.people ?? []) || `Roster ${rid}`;
const pts = (m: SMatchup) => m.custom_points ?? m.points ?? 0;
const cents = (x: number) => Math.round(x * 100);
const result = (rows: CheckRow[], bad: CheckStatus, okText: string, badText: (n: number) => string): Pick<Check, 'status' | 'summary' | 'rows'> =>
  ({ status: rows.length ? bad : 'ok', summary: rows.length ? badText(rows.length) : okText, rows });

/** Sleeper's season records against the records the games add up to. */
export function checkRecords(all: AllData): Check {
  const rows: CheckRow[] = [];
  for (const sd of all.seasons) {
    const reg = all.games.filter((g) => g.season === sd.season && g.type === 'regular' && g.final);
    if (!reg.length) continue;
    let w = 0, l = 0;
    for (const t of sd.teams) {
      const mine = reg.filter((g) => g.a.rosterId === t.rosterId || g.b.rosterId === t.rosterId);
      const r = { w: 0, l: 0, t: 0 };
      for (const g of mine) { const me = g.a.rosterId === t.rosterId ? g.a : g.b, op = me === g.a ? g.b : g.a; if (me.points > op.points) r.w++; else if (me.points < op.points) r.l++; else r.t++; }
      w += r.w; l += r.l;
      if (r.w !== t.wins || r.l !== t.losses || r.t !== t.ties) rows.push({ label: `${sd.season} · ${nm(sd, t.rosterId)}`, detail: `Sleeper says ${t.wins}–${t.losses}${t.ties ? `–${t.ties}` : ''}; the ${mine.length} final games add up to ${r.w}–${r.l}${r.t ? `–${r.t}` : ''}.`, to: `/team/${sd.season}/${t.rosterId}?tab=schedule` });
    }
    if (w !== l) rows.push({ label: `${sd.season} · whole league`, detail: `Wins (${w}) and losses (${l}) don’t balance across the league’s final regular-season games.` });
  }
  return { key: 'records', title: 'Records match the games', what: 'Each team’s win–loss record from Sleeper against the record its final regular-season games add up to, and wins against losses across the league.', ...result(rows, 'warn', 'Every season’s records match its games, and wins balance losses.', (n) => `${n} record${n === 1 ? '' : 's'} differ.`) };
}

/** Sleeper's points for and against against the games' scores. */
export function checkPoints(all: AllData): Check {
  const rows: CheckRow[] = [];
  for (const sd of all.seasons) {
    const reg = all.games.filter((g) => g.season === sd.season && g.type === 'regular' && g.final);
    if (!reg.length) continue;
    for (const t of sd.teams) {
      let pf = 0, pa = 0;
      for (const g of reg) { if (g.a.rosterId === t.rosterId) { pf += g.a.points; pa += g.b.points; } else if (g.b.rosterId === t.rosterId) { pf += g.b.points; pa += g.a.points; } }
      const dpf = cents(pf) - cents(t.pf), dpa = cents(pa) - cents(t.pa);
      if (Math.abs(dpf) > 1 || Math.abs(dpa) > 1) rows.push({ label: `${sd.season} · ${nm(sd, t.rosterId)}`, detail: `Points for: Sleeper ${t.pf.toFixed(2)}, games ${pf.toFixed(2)}. Points against: Sleeper ${t.pa.toFixed(2)}, games ${pa.toFixed(2)}.`, to: `/team/${sd.season}/${t.rosterId}?tab=schedule` });
    }
  }
  return { key: 'points', title: 'Points for and against match the scores', what: 'Each team’s season points for and against from Sleeper against the sum of its final regular-season scores (to the cent).', ...result(rows, 'warn', 'Every team’s points for and against match its scores.', (n) => `${n} team season${n === 1 ? '' : 's'} differ.`) };
}

/** A lineup's score against the sum of its starters' points. */
export function checkLineupSums(all: AllData): Check {
  const rows: CheckRow[] = [];
  let checked = 0;
  for (const sd of all.seasons) {
    const raw = all.raw[sd.season]?.raw ?? {};
    for (const [w, list] of Object.entries(raw)) for (const m of list) {
      if (!m.starters_points?.length || !weekStarted(list)) continue;
      checked++;
      const sum = m.starters_points.reduce((a, b) => a + (b ?? 0), 0);
      if (Math.abs(cents(sum) - cents(pts(m))) > 1) rows.push({ label: `${sd.season} Wk ${w} · ${nm(sd, m.roster_id)}`, detail: `Score ${pts(m).toFixed(2)}, starters add up to ${sum.toFixed(2)}.` });
    }
  }
  const r = result(rows, 'warn', checked ? `All ${checked.toLocaleString()} lineups add up to their scores.` : 'No starter-by-starter points to check.', (n) => `${n} lineup${n === 1 ? '' : 's'} don’t add up.`);
  return { key: 'lineups', title: 'Lineups add up to their scores', what: 'Each lineup’s score from Sleeper against the points its starters scored.', ...r, status: checked ? r.status : 'info' };
}

/** Weeks that haven't kicked off: nothing may count as played. */
export function checkUnplayed(all: AllData, moves?: MovesData | null): Check {
  const rows: CheckRow[] = [];
  for (const sd of all.seasons) {
    const sched = all.sched?.[sd.season] ?? {};
    const raw = all.raw[sd.season]?.raw ?? {};
    for (const [w, list] of Object.entries(sched)) {
      const week = Number(w);
      if (week in raw || weekStarted(list)) continue;
      const done = all.games.filter((g) => g.season === sd.season && g.final && g.weeks.includes(week));
      if (done.length) rows.push({ label: `${sd.season} Wk ${week}`, detail: `${done.length} game${done.length === 1 ? ' is' : 's are'} marked final though the week hasn’t kicked off.` });
      const wr = moves?.wr.filter((x) => x.season === sd.season && x.week === week).length ?? 0;
      if (wr) rows.push({ label: `${sd.season} Wk ${week}`, detail: `${wr} lineup${wr === 1 ? '' : 's'} from a week that hasn’t kicked off are in the player stats.` });
    }
  }
  return { key: 'unplayed', title: 'No stats before kickoff', what: 'Weeks Sleeper has posted but that haven’t kicked off: no game may be final and no lineup may count toward player or team stats.', ...result(rows, 'fail', 'Unplayed weeks count for nothing: no final games and no lineups from them.', (n) => `${n} problem${n === 1 ? '' : 's'} with unplayed weeks.`) };
}

/** Trades: the week they count from, and trades outside the season. */
export function checkTradeWeeks(all: AllData, moves?: MovesData | null): Check {
  if (!moves) return { key: 'trades', title: 'Trades sit in the right week', what: 'Trade weeks.', status: 'info', summary: 'Moves haven’t loaded.', rows: [] };
  const rows: CheckRow[] = [];
  let moved = 0;
  for (const e of moves.events) {
    if (e.kind !== 'trade') continue;
    const sd = all.seasons.find((s) => s.season === e.season);
    const last = sd ? lastSeasonWeek(sd.league, sd.season) : 18;
    const date = e.ts > 1e11 ? new Date(e.ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : e.season;
    if (e.sourceLeg != null && e.sourceLeg !== e.leg) { moved++; rows.push({ label: `${date} trade`, detail: `Offered in Week ${e.sourceLeg}, accepted in Week ${e.leg}. The site counts it from Week ${e.leg}.`, to: `/explore/trade/${e.id}` }); }
    if (e.leg > last) rows.push({ label: `${date} trade`, detail: `Stamped Week ${e.leg}, after the ${e.season} season’s last week (${last}).`, to: `/explore/trade/${e.id}` });
  }
  const odd = rows.length - moved;
  return { key: 'trades', title: 'Trades sit in the right week', what: 'Sleeper stamps a trade with the week it was offered; the site counts it from the week it was accepted. Listed: every trade where the two differ, and any stamped after the season ended.',
    status: odd ? 'warn' : rows.length ? 'info' : 'ok', summary: odd ? `${odd} trade${odd === 1 ? '' : 's'} outside the season.` : moved ? `${moved} trade${moved === 1 ? ' was' : 's were'} accepted in a later week than offered; each counts from its accepted week.` : 'Every trade was accepted in the week it was offered.', rows };
}

/** One player, one roster: in every week's lineups and on today's rosters. */
export function checkOwnership(all: AllData, moves?: MovesData | null): Check {
  const rows: CheckRow[] = [];
  const cur = all.seasons[0];
  if (cur) {
    const seen = new Map<string, number>();
    for (const r of cur.rosters) for (const p of new Set([...(r.players ?? []), ...(r.reserve ?? []), ...(r.taxi ?? [])])) {
      if (seen.has(p) && seen.get(p) !== r.roster_id) rows.push({ label: `${cur.season} rosters · player ${p}`, detail: `On ${nm(cur, seen.get(p)!)} and ${nm(cur, r.roster_id)} at the same time.`, to: `/explore/player/${p}` });
      seen.set(p, r.roster_id);
    }
  }
  if (moves) {
    const by = new Map<string, Map<string, number>>();
    for (const w of moves.wr) {
      const k = `${w.season}|${w.week}`; const m = by.get(k) ?? new Map<string, number>(); by.set(k, m);
      for (const p of w.players) {
        if (m.has(p) && m.get(p) !== w.roster) { const sd = all.seasons.find((s) => s.season === w.season); rows.push({ label: `${w.season} Wk ${w.week} · player ${p}`, detail: `In two lineups that week${sd ? `: ${nm(sd, m.get(p)!)} and ${nm(sd, w.roster)}` : ''}.`, to: `/explore/player/${p}` }); }
        m.set(p, w.roster);
      }
    }
  }
  return { key: 'ownership', title: 'One player, one roster', what: 'No player on two rosters at once, today or in any week’s lineups.', ...result(rows, 'fail', 'No player is on two rosters at once.', (n) => `${n} player${n === 1 ? '' : 's'} on two rosters.`) };
}

/** The postseason: how many teams played, and nobody in both brackets. */
export function checkPlayoffs(all: AllData): Check {
  const rows: CheckRow[] = [];
  for (const sd of all.seasons) {
    const po = all.games.filter((g) => g.season === sd.season && g.type === 'playoff');
    if (!po.length) continue;
    const want = sd.league.settings.playoff_teams ?? 0;
    const inPo = new Set(po.flatMap((g) => [g.a.rosterId, g.b.rosterId]).filter((r) => r > 0));
    // top seeds sit out the first round, so the count is only checked once the championship is final
    const done = po.some((g) => g.label === 'Championship' && g.final);
    if (want && done && inPo.size !== want) rows.push({ label: `${sd.season} playoffs`, detail: `${inPo.size} teams played in the playoffs; the league setting is ${want}.`, to: `/league?tab=bracket&season=${sd.season}` });
    const cons = new Set(all.games.filter((g) => g.season === sd.season && g.type === 'consolation').flatMap((g) => [g.a.rosterId, g.b.rosterId]));
    for (const r of inPo) if (cons.has(r)) rows.push({ label: `${sd.season} · ${nm(sd, r)}`, detail: 'Plays in both the playoff bracket and the consolation bracket.', to: `/league?tab=bracket&season=${sd.season}` });
  }
  const bad = rows.some((r) => r.detail.startsWith('Plays in both'));
  return { key: 'playoffs', title: 'Playoff teams', what: 'The number of teams in each postseason against the league setting, and no team in both brackets.', status: bad ? 'fail' : rows.length ? 'warn' : 'ok', summary: rows.length ? `${rows.length} thing${rows.length === 1 ? '' : 's'} to look at.` : 'Every postseason has the right number of teams, each in one bracket.', rows };
}

/** Weekly awards count every team: in playoff weeks too, byes included (league decision, Dec 2026). */
export function checkAwardField(all: AllData): Check {
  const rows: CheckRow[] = [];
  for (const sd of all.seasons) {
    const raw = all.raw[sd.season]?.raw ?? {};
    const reg = regularWeeks(sd.league);
    for (const [w, list] of Object.entries(raw)) {
      if (!weekStarted(list)) continue;
      const have = new Set(list.map((m) => m.roster_id));
      const missing = sd.teams.filter((t) => !have.has(t.rosterId));
      if (missing.length) rows.push({ label: `${sd.season} Wk ${w}${Number(w) > reg ? ' (playoffs)' : ''}`, detail: `No lineup from Sleeper for ${missing.map((t) => nm(sd, t.rosterId)).join(', ')}, so ${missing.length === 1 ? 'that team' : 'those teams'} can’t count toward the week’s high score, low score or league average.` });
    }
  }
  return { key: 'awards', title: 'Weekly awards count every team', what: 'Weekly high score, low score, league average and Player of the Week include every team that week, playoff byes included. Listed: weeks where a team’s lineup is missing.', ...result(rows, 'warn', 'Every played week has a lineup from every team, so weekly awards count all of them.', (n) => `${n} week${n === 1 ? '' : 's'} missing a team.`) };
}

export function runChecks(all: AllData, moves?: MovesData | null): Check[] {
  return [checkRecords(all), checkPoints(all), checkLineupSums(all), checkUnplayed(all, moves), checkTradeWeeks(all, moves), checkOwnership(all, moves), checkPlayoffs(all), checkAwardField(all)];
}

/** The two tables the site only reads, from database updates 6 and 7. A new Supabase project also has to say the site may
 *  read them; without that, LIVE has no saved scores and the Time Machine no daily rosters, and nothing else shows it. */
export const SAVED: [string, string, string, string, string][] = [
  ['live_snapshots', 'taken_at', 'GLDL LIVE’s saved scores', 'UPDATE-6-LIVE.sql', 'scores saved during games'],
  ['history_snapshots', 'taken_on', 'Daily roster history', 'UPDATE-7-HISTORY.sql', 'rosters saved once a day for the Time Machine'],
];
export function savedCheck([table, , title, file, what]: (typeof SAVED)[number], got: { data: unknown; error: { code?: string; message?: string } | null }, last?: string): { k: string; ok: CheckStatus; title: string; text: string } {
  if (!got.error) return { k: table, ok: 'ok', title, text: last ? `Working: ${what}. Last saved ${last}.` : `Ready: ${what}. Nothing saved yet.` };
  const denied = got.error.code === '42501' || /permission denied/i.test(got.error.message ?? '');
  return { k: table, ok: 'fail', title, text: denied ? `The site isn’t allowed to read it yet. Paste this into Supabase → SQL Editor and run it: grant select on public.${table} to anon, authenticated;` : `Not there yet. Paste supabase/${file} into Supabase → SQL Editor and run it.` };
}
