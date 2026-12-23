// Your place in the standings, explained: the seed, the gap to the teams around it, what broke a tie, and (late in the
// season) what clinches or ends it. Shows for the viewer's own team in the current season.
import { Link } from 'react-router-dom';
import { useMyTeam } from '../lib/myTeam';
import { DIVISIONAL_FROM, shortTeam, standings, type Game, type SeasonData, type Team } from '../lib/model';
import type { SMatchup } from '../lib/sleeper';
import { ClinchTracker } from './ClinchTracker';
import { TeamBadge } from './kit';
import { ordinal } from '../lib/format';
import { cap, he, verb } from '../lib/pronoun';
import { ruleHref, rulesForSeason } from '../data/seasonRules';

const W = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'];
/** The sentences, on their own so they can be tested. */
export function seedText(cur: SeasonData, games: Game[], t: Team): { head: string; lines: string[] } | null {
  if (!games.some((g) => g.final && g.type === 'regular')) return null; const st = standings(cur.teams, games), div = Number(cur.season) >= DIVISIONAL_FROM, list = div ? st.divs.find((l) => l.some((r) => r.team.rosterId === t.rosterId)) : st.overall; if (!list) return null;
  const i = list.findIndex((r) => r.team.rosterId === t.rosterId), r = list[i], cut = div ? 3 : cur.league.settings.playoff_teams || 4, gb = (a: Team, b: Team) => (a.wins - b.wins + b.losses - a.losses) / 2, games2 = (x: number) => (x === 0 ? 'level' : `${x % 1 ? `${Math.floor(x) || ''}½` : W[x] ?? x} game${x === 1 || x === 0.5 ? '' : 's'}`), over = !games.some((g) => g.type === 'regular' && !g.final), rec = `${t.wins}–${t.losses}${t.ties ? `–${t.ties}` : ''}`, where = div ? ` in Division ${t.division}` : '', in_ = i < cut, up = list[i - 1]?.team, dn = list[i + 1]?.team, last = list[cut - 1]?.team;
  const head = over ? (in_ ? `You finished as the No. ${i + 1} seed${where}` : `You finished ${ordinal(i + 1)}${where}, out of the playoffs`) : `You’re ${ordinal(i + 1)}${where}${in_ ? ', in a playoff spot' : ''}`, lines: string[] = [];
  const was = over ? 'finished' : 'are', a = up ? gb(up, t) : 0, b = dn ? gb(t, dn) : 0;
  if (i === 0 && dn) lines.push(b ? `At ${rec} you ${was} ${games2(b)} clear of ${shortTeam(dn.people)}${div ? `, and first place ${over ? 'brought' : 'brings'} the bye` : ''}.` : `At ${rec} you’re level with ${shortTeam(dn.people)}.`); else if (up) lines.push(a ? `At ${rec} you ${was} ${games2(a)} behind ${shortTeam(up.people)}.` : `At ${rec} you’re level with ${shortTeam(up.people)}, who ${over ? 'took' : 'has'} the better seed.`);
  if (!in_ && last && last !== up) lines.push(`The last playoff spot ${over ? 'went' : 'belongs'} to ${shortTeam(last.people)}, ${games2(gb(last, t)) === 'level' ? 'on a tiebreaker' : `${games2(gb(last, t))} ahead`}.`);
  const tieUp = up && a === 0 ? list[i - 1] : null, note = r.note ?? tieUp?.note, by = note?.match(/ tie on (.+)$/)?.[1].toLowerCase(), them = tieUp?.team.people ?? [];
  if (note) lines.push(!by ? (/recorded/.test(note) ? 'A recorded coin flip decided the order.' : 'Only a coin flip can separate you.') : r.note ? `You ${over ? 'won' : 'win'} that tie on ${by}.` : `${cap(he(them))} ${over ? 'won' : verb(them, 'wins', 'win')} that tie on ${by}.`);
  return { head, lines };
}
export function MySeed({ cur, games, raw }: { cur: SeasonData; games: Game[]; raw?: Record<number, SMatchup[]> }) {
  const { team: t } = useMyTeam(), mine = t && cur.teams.find((x) => x.rosterId === t.rosterId), x = mine ? seedText(cur, games, mine) : null; if (!x || !mine) return null;
  return <section className="card pad myseed"><TeamBadge people={mine.people} size="lg" /><div><h3>{x.head}</h3>{x.lines.map((l) => <p key={l}>{l}</p>)}<p className="small"><Link to={`/league?tab=picture&team=${mine.key}`}>The playoff picture</Link> <Link to={ruleHref(rulesForSeason(cur.season).book === '2026' ? 'F7' : 'C4', rulesForSeason(cur.season).book)}>How ties are broken</Link></p>{raw && <ClinchTracker sd={cur} games={games} teamKey={mine.key} title="What decides it" bare />}</div></section>;
}
