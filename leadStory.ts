// Home's lead story: the game that matters most to whoever is looking, told with the facts that make it matter. Every
// clause is worked out from real results; when nothing special is true, it says something plain instead.
import { payouts } from '../data/seasonRules';
import { chance, ordinal, runLine, scoreLine } from './format';
import { shortTeam, standings, teamPeopleLabel, type Game, type SeasonData, type Team } from './model';
import { verb } from './pronoun';

export interface LeadGame { a: number; b: number; label?: string; type: 'regular' | 'playoff' | 'consolation'; state: 'scheduled' | 'live' | 'final'; /** the first team's chance */ pct: number | null; pts: [number, number] | null; proj: [number | null, number | null]; /** starters still to play */ left: [number, number] | null; to: string }
export interface LeadIn { cur: SeasonData; games: Game[]; every: Game[]; week: number; me: string | null; next: LeadGame[]; /** what the Toilet Bowl's loser has to do */ task?: string | null }
export interface Lead { rid: number; foe: number; g: LeadGame; kicker: string; head: string; text: string; stats: { v: string; l: string }[]; mine: boolean }

const WORD = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'], W = (n: number) => WORD[n] ?? String(n), Cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1), n0 = (x: number) => Math.round(x).toLocaleString('en-US');
const ORDER = [/^Championship/, /^Semifinal/, /^Wild Card/, /^Third/, /^Fifth/, /Toilet Bowl Final/, /^Seventh/, /Toilet Bowl/];
export const roundName = (label: string | undefined, week: number) => (!label ? `Week ${week}` : /^Championship/.test(label) ? 'the Championship' : /^Semifinal/.test(label) ? 'the semifinals' : /^Wild Card/.test(label) ? 'the Wild Card round' : /^Third/.test(label) ? 'the third-place game' : /^Fifth/.test(label) ? 'the fifth-place game' : /^Seventh/.test(label) ? 'the seventh-place game' : /opening/.test(label) ? 'the Toilet Bowl' : /Toilet Bowl/.test(label) ? 'the Toilet Bowl Final' : label);

type Pay = ReturnType<typeof payouts>;
/** The headline once a game is over. */
function ended(L: string, up: number, pay: Pay, O: Team): string {
  if (!up) return 'It ended level';
  const won = up > 0;
  if (/^Championship/.test(L)) return won ? 'That’s the title' : 'One game short';
  if (/^Semifinal/.test(L)) return won ? 'On to the Championship' : 'Out in the semifinals';
  if (/^Wild Card/.test(L)) return won ? 'On to the semifinals' : 'The run ends here';
  if (/^Third/.test(L)) return won ? `Third place, and ${pay.third}` : 'Fourth place';
  if (/^Fifth/.test(L)) return won ? 'Fifth place it is' : 'Sixth place it is';
  if (/^Seventh/.test(L)) return won ? 'Seventh, with two lottery entries' : 'Eighth place it is';
  if (/opening/.test(L)) return won ? 'Clear of the Toilet Bowl Final' : 'Into the Toilet Bowl Final';
  if (/Toilet Bowl/.test(L)) return won ? 'Safe from the punishment' : 'The Toilet Bowl’s loser';
  return won ? `A win over ${shortTeam(O.people)}` : `A loss to ${shortTeam(O.people)}`;
}
/** What the result means next, when it means something. */
const after = (L: string, up: number, pay: Pay) => (!up ? '' : /^Championship/.test(L) ? ` The ${up > 0 ? `champion takes ${pay.champion}` : `runner-up takes ${pay.runnerUp}`}.` : /^Semifinal/.test(L) ? (up > 0 ? ` The Championship is next, for ${pay.champion}.` : ` The third-place game is next, for ${pay.third}.`) : /^Wild Card/.test(L) && up > 0 ? ' The semifinals are next.' : '');

/** Facts about one team this season: its record, scoring, weekly highs, streak, and where the scoring ranks all time. */
export function teamFacts(cur: SeasonData, games: Game[], every: Game[], rid: number) {
  const t = cur.teams.find((x) => x.rosterId === rid)!, reg = games.filter((g) => g.type === 'regular' && g.final), mine = games.filter((g) => g.final && (g.a.rosterId === rid || g.b.rosterId === rid)).sort((x, y) => x.weeks[0] - y.weeks[0]) /* a streak counts playoff and placement games too */, won = (g: Game) => (g.winner === 'tie' || !g.winner ? null : (g.winner === 'a' ? g.a : g.b).rosterId === rid);
  let streak = 0; for (const g of [...mine].reverse()) { const w = won(g); if (w == null) break; if (!streak) streak = w ? 1 : -1; else if (streak > 0 === w) streak += w ? 1 : -1; else break; }
  const weeks = [...new Set(reg.map((g) => g.weeks[0]))], tops = weeks.filter((w) => { const s = reg.filter((g) => g.weeks[0] === w).flatMap((g) => [g.a, g.b]).sort((x, y) => y.points - x.points)[0]; return s?.rosterId === rid; }).length;
  // points a week in every regular season of at least ten weeks, best first
  const by = new Map<string, { s: number; n: number }>(); for (const g of every) if (g.type === 'regular' && g.final) for (const s of [g.a, g.b]) { const k = `${g.season}|${s.rosterId}`, x = by.get(k) ?? { s: 0, n: 0 }; x.s += s.points; x.n++; by.set(k, x); }
  const list = [...by].filter(([, x]) => x.n >= 10).map(([k, x]) => ({ k, p: x.s / x.n })).sort((x, y) => y.p - x.p), all = list.findIndex((x) => x.k === `${cur.season}|${rid}`) + 1, pf = [...cur.teams].sort((x, y) => y.pf - x.pf).findIndex((x) => x.rosterId === rid) + 1;
  return { t, streak, tops, weeks: weeks.length, all, seasons: list.length, pf, rank: standings(cur.teams, reg).overall.findIndex((r) => r.team.rosterId === rid) + 1 };
}
const h2h = (every: Game[], a: Team, b: Team) => { let w = 0, l = 0; for (const g of every) { if (!g.final || !g.winner || g.winner === 'tie') continue; const A = [g.a, g.b].find((s) => s.people.some((p) => a.people.includes(p))), B = [g.a, g.b].find((s) => s.people.some((p) => b.people.includes(p))); if (!A || !B || A === B) continue; if ((g.winner === 'a' ? g.a : g.b) === A) w++; else l++; } return [w, l] as const; };

export function leadStory(I: LeadIn): Lead | null {
  const { cur, games, every, week, me, next, task } = I, team = (rid: number) => cur.teams.find((t) => t.rosterId === rid), mineT = me ? cur.teams.find((t) => t.people.includes(me as never)) : undefined;
  const rank = (g: LeadGame) => { const i = ORDER.findIndex((r) => r.test(g.label ?? '')); return i < 0 ? 99 : i; }, st = standings(cur.teams, games.filter((g) => g.type === 'regular')).overall, place = (rid: number) => st.findIndex((r) => r.team.rosterId === rid) + 1;
  const g = next.find((x) => mineT && (x.a === mineT.rosterId || x.b === mineT.rosterId)) ?? [...next].sort((x, y) => rank(x) - rank(y) || Math.abs((x.pct ?? 0.5) - 0.5) - Math.abs((y.pct ?? 0.5) - 0.5) || place(x.a) + place(x.b) - place(y.a) - place(y.b))[0]; if (!g) return null;
  const mine = !!mineT && (g.a === mineT.rosterId || g.b === mineT.rosterId), aSide = mine ? g.a === mineT!.rosterId : (g.pct ?? 0.5) >= 0.5, rid = aSide ? g.a : g.b, foe = aSide ? g.b : g.a, T = team(rid), O = team(foe); if (!T || !O) return null;
  const F = teamFacts(cur, games, every, rid), pct = g.pct == null ? null : Math.round((aSide ? g.pct : 1 - g.pct) * 100), pay = payouts(cur.season), pl = T.people.length > 1, who = teamPeopleLabel(T.people), vs = teamPeopleLabel(O.people), L = g.label ?? '', [hw, hl] = h2h(every, T, O);
  // ---------- headline ----------
  let head: string; const FO = teamFacts(cur, games, every, foe);
  const played = g.state !== 'scheduled' && g.pts, [us, them] = played ? (aSide ? g.pts! : [g.pts![1], g.pts![0]]) : [0, 0], up = Math.sign(us - them), left = g.left ? g.left[aSide ? 0 : 1] : null, theirs = g.left ? g.left[aSide ? 1 : 0] : null;
  if (played && g.state === 'live') head = `${up ? `${up > 0 ? 'Up' : 'Down'} ${runLine(us, them).margin}` : 'Level'}${left ? ` with ${W(left)} left to play` : left === 0 && theirs ? ', nobody left to play' : ''}`;
  else if (played) head = ended(L, up, pay, O);
  else if (/^Championship/.test(L)) head = 'One win from the title'; else if (/^Semifinal/.test(L)) head = 'One win from the Championship'; else if (/^Wild Card/.test(L)) head = 'Win, or the run ends here'; else if (/^Third/.test(L)) head = `Third place pays ${pay.third}`; else if (/^Fifth/.test(L)) head = 'One more to finish fifth'; else if (/^Seventh/.test(L)) head = 'Two lottery entries for the winner'; else if (/opening/.test(L)) head = 'Stay out of the Toilet Bowl Final'; else if (/Toilet Bowl/.test(L)) head = 'The loser pays for it';
  else if (!F.weeks) head = 'A new season starts with a rival'; else if (F.streak >= 3) head = `${Cap(W(F.streak))} straight, going for ${W(F.streak + 1)}`; else if (F.rank === 1) head = 'Defending first place'; else if (FO.rank === 1) head = 'A shot at first place'; else if (F.streak <= -3) head = 'Time to stop the slide'; else if (F.rank <= 6 && FO.rank <= 6) head = 'A game with playoffs written on it'; else head = `Week ${week} against ${shortTeam(O.people)}`;
  // ---------- the sentence ----------
  const why = F.all === 1 && F.seasons >= 8 ? `after the highest-scoring regular season in GLDL history` : F.all > 1 && F.all <= 3 && F.seasons >= 8 ? `after the ${ordinal(F.all)}-highest-scoring regular season in GLDL history` : F.pf === 1 && F.weeks >= 3 ? `with the league’s best offense` : F.streak >= 3 ? `on a ${W(F.streak)}-game winning streak` : hw + hl >= 3 && hw >= hl * 2 ? `having won ${W(hw)} of ${W(hw + hl)} meetings` : hw + hl >= 3 && hl >= hw * 2 ? `needing a change of luck: ${pl ? 'they’ve' : 'he’s'} lost ${W(hl)} of ${W(hw + hl)} meetings` : F.weeks ? `after a ${T.wins}–${T.losses}${T.ties ? `–${T.ties}` : ''} regular season` : '';
  const reg = !L, tail = reg && F.weeks ? why.replace(/after a (\S+) regular season/, 'at $1').replace('after the', 'on pace for the') : why, round = roundName(g.label, week), odds = pct == null ? null : pct >= 52 ? `as a ${pct}% favorite over ${vs}` : pct <= 48 ? `as a ${pct}% underdog against ${vs}` : `in a coin flip with ${vs}`;
  let text = odds ? `${who} ${verb(T.people, 'enters', 'enter')} ${round} ${odds}${tail ? ` ${tail}` : ''}.` : `${who} ${pl ? 'face' : 'faces'} ${vs} in ${round}${tail ? ` ${tail}` : ''}.`;
  if (played && g.state === 'live') { const p = g.pct == null ? null : chance(aSide ? g.pct : 1 - g.pct); text = `${who} ${up > 0 ? verb(T.people, 'leads', 'lead') : up < 0 ? verb(T.people, 'trails', 'trail') : verb(T.people, 'is', 'are') + ' level with'} ${vs} in ${round}${p ? `, with a ${p} chance to win from here` : ''}.${theirs ? ` ${shortTeam(O.people)} ${verb(O.people, 'has', 'have')} ${W(theirs)} left.` : ''}`; }
  else if (played) { text = `${who} ${up > 0 ? 'beat' : up < 0 ? 'lost to' : 'tied'} ${vs} ${scoreLine(us, them).pair} in ${round}.${after(L, up, pay)}`; }
  if (/Toilet Bowl/.test(L) && !/opening/.test(L) && task && !(played && g.state === 'final')) text += ` The loser has to ${task}.`; if (/^Championship/.test(L) && g.state !== 'final') text += ` The champion takes ${pay.champion}.`;
  // ---------- three numbers ----------
  const stats = [{ v: `${T.wins}–${T.losses}${T.ties ? `–${T.ties}` : ''}`, l: 'record' }]; if (T.pf) stats.push({ v: n0(T.pf), l: `points, ${ordinal(F.pf)}` });
  stats.push(F.tops >= 2 ? { v: String(F.tops), l: 'weekly high scores' } : F.streak >= 2 ? { v: String(F.streak), l: 'straight wins' } : hw + hl ? { v: `${hw}–${hl}`, l: `against ${shortTeam(O.people)}` } : { v: ordinal(F.rank), l: 'in the league' });
  return { rid, foe, g, head, text, stats: stats.slice(0, 3), mine, kicker: `${L ? `${L.replace(/ · .*/, '')}, ` : ''}Week ${week}` };
}
