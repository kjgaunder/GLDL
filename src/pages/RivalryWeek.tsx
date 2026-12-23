// Rivalry Week (C2): Week 1 pairs teams that finished with the same division seed at the end of Week 14 the
// season before (first plays first, second plays second, and so on), and rivals meet twice. Pairs change every year.
import { arrived } from '../lib/hooks';
import { Link } from 'react-router-dom';
import { useLeague } from '../lib/context';
import { shortTeam, standings, teamPeopleLabel, type Game, type Team } from '../lib/model';
import { headToHead } from '../lib/history';
import { useAll } from './exploreData';
import { DataStatus, h2hLink } from '../components/ui';
import { gameHref } from '../lib/games';
import { Skeleton, TeamBadge, teamColor } from '../components/kit';
import { scorePair } from '../lib/format';

const ord = (k: number) => ['1st', '2nd', '3rd', '4th', '5th'][k] ?? `${k + 1}th`;

export default function RivalryWeek() {
  const { current, games } = useLeague();
  const all = useAll();
  const cur = current.data;
  if (!cur || !arrived(games)) return <><Head /><DataStatus states={[current, games]} /><Skeleton rows={6} /></>;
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
        <div className="sechead"><h2>{next} rivals</h2><span className={`tag ${regDone ? 'conf' : 'tent'}`}> {regDone ? 'set by final Week 14 standings' : 'projected from current standings'}</span></div>
        {pairs.length ? <div className="hrs">{pairs.map(([a, b], k) => <RivalCard key={k} k={k} a={a} b={b} games={allGames} known={arrived(all)} />)}</div>
          : <div className="card empty">Divisions aren't set for this season, so rivals can't be worked out.</div>}
      </section>
      {wk1.length > 0 && (
        <section>
          <div className="sechead"><h2>{cur.season} Rivalry Week</h2><span className="eyebrow">Week 1 and the rematch</span></div>
          <div className="hrs">{wk1.map((g) => {
            const re = reg.find((x) => x.id !== g.id && x.weeks[0] > 1 && [x.a.key, x.b.key].sort().join() === [g.a.key, g.b.key].sort().join()), side = (x: Game) => (x.a.key === g.a.key ? [x.a, x.b] : [x.b, x.a]), won = [g, re].filter((x): x is Game => !!x?.final).reduce((t, x) => { const [A, B] = side(x); return A.points > B.points ? [t[0] + 1, t[1]] : B.points > A.points ? [t[0], t[1] + 1] : t; }, [0, 0]);
            return (
              <div key={g.id} className="hr">
                <span className="hr-g"><TeamBadge people={g.a.people} size="sm" /><b>{shortTeam(g.a.people)}</b><span className="hr-v">{won[0]}</span><span className="hr-v r">{won[1]}</span><b className="r">{shortTeam(g.b.people)}</b><TeamBadge people={g.b.people} size="sm" /></span>
                <span className="hr-w">{[g, re].filter((x): x is Game => !!x).map((x) => <Link key={x.id} to={gameHref(x)}>Week {x.weeks[0]}{x.final ? `, ${scorePair(side(x)[0].points, side(x)[1].points)}` : ', to play'}</Link>)}</span>
              </div>
            );
          })}</div>
        </section>
      )}
      <DataStatus states={[current, games, all]} />
    </>
  );
}

function Head() {
  return <div className="pagehead"><div><div className="eyebrow">Head-to-head</div><h1>Rivalry Week</h1></div></div>;
}

function RivalCard({ k, a, b, games, known }: { k: number; a: Team; b: Team; games: Game[]; /** every season is in */ known: boolean }) {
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
  const total = aw + bw;
  return (
    <Link to={h2hLink(a.people, b.people)} className="hr">
      <span className="hr-l"><span>{ord(k)} seeds</span><span>{!known ? '' : !fin.length ? 'First meeting' : streak > 1 && who ? `${shortTeam(who.people)} has won ${streak} straight` : last ? `Last met ${last.season}, Week ${last.weeks.join('–')}` : ''}</span></span>
      <span className="hr-g"><TeamBadge people={a.people} size="sm" /><b>{shortTeam(a.people)}</b><span className="hr-v">{fin.length ? aw : ''}</span><span className="hr-v r">{fin.length ? bw : ''}</span><b className="r">{shortTeam(b.people)}</b><TeamBadge people={b.people} size="sm" /></span>
      <span className="gcd-b" style={{ margin: 0 }} role="img" aria-label={`${teamPeopleLabel(a.people)} ${aw} wins, ${teamPeopleLabel(b.people)} ${bw}`}>{total ? <><i style={{ width: `${(aw / total) * 100}%`, background: teamColor(a.people) }} /><i style={{ width: `${(bw / total) * 100}%`, background: teamColor(b.people) }} /></> : <i style={{ width: '100%', background: 'var(--line)' }} />}</span>
    </Link>
  );
}
