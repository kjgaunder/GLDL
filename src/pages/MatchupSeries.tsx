// Two-week playoff games (2022–2025): a bar that switches between both weeks and each one, and the page for both weeks
// together. The two-week total decides these games, so it's always on top.
import { Link } from 'react-router-dom';
import { HISTORY } from '../data/history';
import { gameHref, roundLabel, weekly } from '../lib/games';
import { shortPeople, teamPeopleLabel, type Game, type SeasonData } from '../lib/model';
import type { SMatchup, SPlayer } from '../lib/sleeper';
import { margin, scoreLine, whole } from '../lib/format';
import { playerName, playerPositions } from '../lib/allData';
import { teamColor, TeamLetters } from '../components/kit';

/** The winning and losing sides of a finished two-week game. */
const wl = (g: Game) => (g.a.points >= g.b.points ? [g.a, g.b] : [g.b, g.a]) as [Game['a'], Game['b']];
/** What the result settled, in one line (with the 2022 shared title). */
function settled(g: Game): string | null {
  if (!g.final) return null;
  const [w, l] = wl(g), h = HISTORY.find((x) => x.season === g.season), label = roundLabel(g);
  if (label === 'Championship') {
    const co = h?.champions.filter((c) => !c.people.some((p) => w.people.includes(p))) ?? [];
    return `${teamPeopleLabel(w.people)} won the ${g.season} title.${co.length ? ` ${teamPeopleLabel(co[0].people)} is a champion too, by the officials’ Damar Hamlin decision.` : ''}`;
  }
  if (label === 'Semifinal') return `${teamPeopleLabel(w.people)} went to the championship.`;
  if (label === 'Third place') return `${teamPeopleLabel(w.people)} finished third.`;
  if (label === 'Toilet Bowl') return `${teamPeopleLabel(w.people)} won the Toilet Bowl${h?.bottom?.people.some((p) => l.people.includes(p)) && h.bottom.label === 'Toilet Bowl loser' ? `, and ${teamPeopleLabel(l.people)} took the punishment` : ''}.`;
  return null;
}

export function SeriesBar({ g, view }: { g: Game; view: 'both' | number }) {
  const s = scoreLine(g.a.points, g.b.points);
  return (
    <nav className="srs" aria-label="Weeks of this game">
      <div className="srs-t"><b>{g.season} {roundLabel(g)}</b><span>{shortPeople(g.a.people)} <b className={g.a.points > g.b.points ? 'w' : ''}>{s.a}</b> – <b className={g.b.points > g.a.points ? 'w' : ''}>{s.b}</b> {shortPeople(g.b.people)}, two-week total</span></div>
      <div className="seg">
        <Link to={gameHref(g)} className={view === 'both' ? 'on' : ''} aria-current={view === 'both' ? 'page' : undefined}>Both weeks</Link>
        {weekly([g]).map((x) => <Link key={x.id} to={gameHref(x)} className={view === x.weeks[0] ? 'on' : ''} aria-current={view === x.weeks[0] ? 'page' : undefined}>Week {x.weeks[0]}</Link>)}
      </div>
    </nav>
  );
}

export function BothWeeks({ g, sd, raw, players }: { g: Game; sd: SeasonData; raw?: Record<number, SMatchup[]>; players?: Record<string, SPlayer> }) {
  const s = scoreLine(g.a.points, g.b.points), [w] = wl(g), legs = weekly([g]);
  const note = settled(g);
  // every row of the table in the same decimals, enough that each margin adds up
  const d = Math.max(s.d, ...legs.map((x) => scoreLine(x.a.points, x.b.points).d));
  const tot = { a: g.a.points.toFixed(d), b: g.b.points.toFixed(d), m: Math.abs(g.a.points - g.b.points).toFixed(d) };
  // every player who started either week, with his points in the weeks he started
  const starters = (rid: number) => {
    const m = new Map<string, (number | null)[]>();
    g.weeks.forEach((wk, i) => { const x = raw?.[wk]?.find((y) => y.roster_id === rid); (x?.starters ?? []).forEach((p) => { if (!p || p === '0') return; const v = m.get(p) ?? g.weeks.map(() => null); v[i] = x?.players_points?.[p] ?? 0; m.set(p, v); }); });
    return [...m].map(([pid, v]) => ({ pid, v, sum: v.reduce<number>((t, x) => t + (x ?? 0), 0) })).sort((a, b) => b.sum - a.sum);
  };
  const side = (x: Game['a'], right?: boolean) => {
    const t = sd.teams.find((y) => y.rosterId === x.rosterId);
    return (
      <Link to={`/team/${g.season}/${x.rosterId}`} className={`mx-h ${right ? 'r' : ''} ${g.final && x !== w && g.a.points !== g.b.points ? 'behind' : ''}`} style={{ ['--tc' as string]: teamColor(x.people) }}>
        <span className="mx-c"><TeamLetters people={x.people} /><em className={s.d ? 'long' : undefined}>{right ? s.b : s.a}</em></span>
        <span className="mx-n"><b>{shortPeople(x.people)}</b><small>{x.teamName}</small>{t && <small>{t.wins}–{t.losses}{t.ties ? `–${t.ties}` : ''} that season</small>}</span>
      </Link>);
  };
  return (
    <>
      <section className="mx" data-crumb={`${g.season} ${roundLabel(g)}: ${shortPeople(g.a.people)} vs ${shortPeople(g.b.people)}`}>
        <h1 className="sr-only">{teamPeopleLabel(g.a.people)} against {teamPeopleLabel(g.b.people)}, {g.season} {roundLabel(g)}</h1>
        <p className="mx-k"><Link to={`/scores?season=${g.season}&week=${g.weeks[0]}`}>{g.season}, Weeks {g.weeks.join(' and ')}</Link><b>{roundLabel(g)}</b><span>{g.final ? 'Final' : 'In progress'}</span></p>
        <SeriesBar g={g} view="both" />
        <div className="mx-g">{side(g.a)}{side(g.b, true)}</div>
        <p className="mx-l">{g.a.points === g.b.points ? 'Tied' : `${teamPeopleLabel(w.people)} won by ${s.margin}`}{note ? <small>{note}</small> : null}</p>
      </section>
      <section>
        <div className="sechead"><h2>Week by week</h2></div>
        <div className="card tbl-wrap"><table className="tbl">
          <thead><tr><th>Week</th><th className="num">{shortPeople(g.a.people)}</th><th className="num">{shortPeople(g.b.people)}</th><th className="num">Winner</th></tr></thead>
          <tbody>
            {legs.map((x) => { const l = { a: x.a.points.toFixed(d), b: x.b.points.toFixed(d), margin: Math.abs(x.a.points - x.b.points).toFixed(d) }; return <tr key={x.id}><td><Link to={gameHref(x)} className="nowrap">Week {x.weeks[0]}</Link></td><td className="num">{l.a}</td><td className="num">{l.b}</td><td className="num">{x.a.points === x.b.points ? 'Tied' : `${shortPeople((x.a.points > x.b.points ? x.a : x.b).people)} by ${l.margin}`}</td></tr>; })}
            <tr className="total"><td><b>Total</b></td><td className="num"><b>{tot.a}</b></td><td className="num"><b>{tot.b}</b></td><td className="num"><b>{g.a.points === g.b.points ? 'Tied' : `${shortPeople(w.people)} by ${tot.m}`}</b></td></tr>
          </tbody>
        </table></div>
      </section>
      <section>
        <div className="sechead"><h2>Who scored it</h2><span className="eyebrow">Starters, both weeks</span></div>
        <div className="grid g2e">{[g.a, g.b].map((x) => { const list = starters(x.rosterId); return (
          <div key={x.rosterId} className="card tbl-wrap"><table className="tbl">
            <thead><tr><th>{shortPeople(x.people)}</th>{g.weeks.map((wk) => <th key={wk} className="num">Wk {wk}</th>)}<th className="num">Total</th></tr></thead>
            <tbody>{list.map((p) => <tr key={p.pid}><td><span className={`pos ${playerPositions(players, p.pid)[0] ?? ''}`}>{playerPositions(players, p.pid)[0] ?? ''}</span> <Link to={`/explore/player/${p.pid}`}>{playerName(players, p.pid)}</Link></td>{p.v.map((v, i) => <td key={i} className="num">{v == null ? <span className="muted" title="Not in the lineup that week">–</span> : whole(v)}</td>)}<td className="num"><b>{margin(p.sum)}</b></td></tr>)}
              {!list.length && <tr><td colSpan={4} className="muted">Lineups haven’t loaded yet.</td></tr>}</tbody>
          </table></div>); })}</div>
        <p className="small muted">A dash means he wasn’t started that week. Open a week above for its full lineups, lineup calls and play-by-play.</p>
      </section>
    </>
  );
}
