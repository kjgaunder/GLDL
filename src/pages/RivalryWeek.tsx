// Rivalry Week (C2): Week 1 pairs teams that finished with the same division seed at the end of Week 14 the
// season before (first plays first, second plays second, and so on), and rivals meet twice. Pairs change every year.
import { Link } from 'react-router-dom';
import { useLeague } from '../lib/context';
import { standings, teamPeopleLabel, type Game, type Team } from '../lib/model';
import { headToHead } from '../lib/history';
import { useAll } from './exploreData';
import { DataStatus, h2hLink, matchupLink } from '../components/ui';
import { Skeleton, TeamBadge } from '../components/kit';
import { dp } from '../lib/format';

const ord = (k: number) => ['1st', '2nd', '3rd', '4th', '5th'][k] ?? `${k + 1}th`;

export default function RivalryWeek() {
  const { current, games } = useLeague();
  const all = useAll();
  const cur = current.data;
  if (!cur) return <><Head /><DataStatus states={[current]} /><Skeleton rows={6} /></>;
  const reg = (games.data?.games ?? []).filter((g) => g.type === 'regular' && g.weeks[0] <= 14);
  const divs = cur.teams.some((t) => t.division) ? standings(cur.teams, reg).divs : [];
  const regDone = reg.length > 0 && reg.every((g) => g.final) && reg.some((g) => g.weeks[0] === 14);
  const pairs = divs.length === 2 ? divs[0].map((r, k) => [r.team, divs[1][k]?.team] as [Team, Team | undefined]).filter((p): p is [Team, Team] => !!p[1]) : [];
  const allGames = all.data?.games ?? [];
  const next = String(Number(cur.season) + 1);
  // this season's Rivalry Week: Week 1 games, plus each pair's second meeting
  const wk1 = reg.filter((g) => g.weeks[0] === 1);
  return (
    <>
      <Head />
      <p className="small" style={{ marginTop: 0 }}>Week 1 is Rivalry Week. Teams are paired by matching division seed at the end of Week 14 the season before: each division's 1st plays the other division's 1st, 2nd plays 2nd, and so on. Rivals play twice, and the pairs change every year (<Link to="/rules/C2">C2</Link>).</p>
      <section>
        <div className="sechead"><h2>{next} rivals</h2><span className={`tag ${regDone ? 'conf' : 'tent'}`}>{regDone ? 'set by final Week 14 standings' : 'projected from current standings'}</span></div>
        {pairs.length ? <div className="rw-grid">{pairs.map(([a, b], k) => <RivalCard key={k} k={k} a={a} b={b} games={allGames} />)}</div>
          : <div className="card empty">Divisions aren't set for this season, so rivals can't be worked out.</div>}
      </section>
      {wk1.length > 0 && (
        <section>
          <div className="sechead"><h2>{cur.season} Rivalry Week</h2><span className="eyebrow">Week 1 and the rematch</span></div>
          <div className="card pad">{wk1.map((g) => {
            const re = reg.find((x) => x.id !== g.id && x.weeks[0] > 1 && [x.a.key, x.b.key].sort().join() === [g.a.key, g.b.key].sort().join());
            const score = (x: Game) => { const A = x.a.key === g.a.key ? x.a : x.b, B = A === x.a ? x.b : x.a; return x.final ? `${A.points.toFixed(dp())}–${B.points.toFixed(dp())}` : 'upcoming'; };
            return (
              <div key={g.id} className="ev">
                <div><div className="what">{teamPeopleLabel(g.a.people)} vs {teamPeopleLabel(g.b.people)}</div>
                  <div className="small muted"><Link to={matchupLink(g.season, 1, g.id.split('-').pop()!)}>Wk 1: {score(g)}</Link>{re && <> · <Link to={matchupLink(re.season, re.weeks[0], re.id.split('-').pop()!)}>Wk {re.weeks[0]}: {score(re)}</Link></>}</div></div>
                <Link className="small" to={h2hLink(g.a.people, g.b.people)}>H2H ›</Link>
              </div>
            );
          })}<p className="muted small" style={{ marginBottom: 0 }}>Scores shown from the first team's side.</p></div>
        </section>
      )}
      <DataStatus states={[current, games, all]} />
    </>
  );
}

function Head() {
  return <div className="pagehead"><div><div className="eyebrow">Head-to-head</div><h1>Rivalry Week</h1></div></div>;
}

function RivalCard({ k, a, b, games }: { k: number; a: Team; b: Team; games: Game[] }) {
  const h = headToHead(a.people[0], b.people[0], games);
  const fin = h.games.filter((g) => g.final);
  const last = fin[fin.length - 1];
  const aw = h.reg[0] + h.post[0], bw = h.reg[1] + h.post[1];
  let streak = 0, who: Team | null = null;
  for (let i = fin.length - 1; i >= 0; i--) {
    const g = fin[i]; const A = g.a.people.includes(a.people[0]) ? g.a : g.b, B = A === g.a ? g.b : g.a;
    const w = A.points > B.points ? a : A.points < B.points ? b : null;
    if (!w || (who && w !== who)) break; who = w; streak++;
  }
  const total = aw + bw || 1;
  return (
    <Link to={h2hLink(a.people, b.people)} className="card pad rw-card">
      <div className="eyebrow">{ord(k)} vs {ord(k)}</div>
      <div className="rw-teams">
        <span><TeamBadge people={a.people} size="sm" /><b>{teamPeopleLabel(a.people)}</b><span className="muted small">Div 1</span></span>
        <span className="mono">vs</span>
        <span><TeamBadge people={b.people} size="sm" /><b>{teamPeopleLabel(b.people)}</b><span className="muted small">Div 2</span></span>
      </div>
      {fin.length ? <>
        <div className="rw-bar"><i style={{ width: `${(aw / total) * 100}%` }} /></div>
        <div className="row-between small"><span><b>{aw}</b> wins</span><span>{h.reg[2] + h.post[2] ? `${h.reg[2] + h.post[2]} tied · ` : ''}{fin.length} meeting{fin.length === 1 ? '' : 's'}</span><span><b>{bw}</b> wins</span></div>
        <div className="small muted">{streak > 1 && who ? `${teamPeopleLabel(who.people)} has won ${streak} straight. ` : ''}{last ? `Last met ${last.season} Wk ${last.weeks.join('–')}.` : ''}</div>
      </> : <div className="small muted">Have never met in a recorded game.</div>}
    </Link>
  );
}
