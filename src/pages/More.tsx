import { Link } from 'react-router-dom';
import { useAuth } from '../lib/auth';

const GROUPS: { title: string; items: [string, string, string][] }[] = [
  { title: 'Offseason', items: [['/draft', 'Draft center', 'Lottery, draft order, pick ownership'], ['/keepers', 'Keepers', 'Who you’re keeping under the 20-player limit'], ['/meeting', 'Annual meeting', 'Agenda, awards, punishment']] },
  { title: 'Rules & votes', items: [['/rules', 'Rulebook', 'Every rule, with visuals'], ['/proposals', 'Proposals', 'Suggest rule changes'], ['/vote', 'Votes', 'Open ballots and results']] },
  { title: 'Your account', items: [['/account', 'My account', 'Name, password, leaving the league'], ['/status', 'Connection check', 'Is Sleeper reachable?']] },
];

export default function More() {
  const auth = useAuth();
  const official = auth.official;
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow">GLDL</div><h1>More</h1></div></div>
      <div className="grid g2">
        {GROUPS.map((g) => (
          <section key={g.title}>
            <div className="sechead"><h2>{g.title}</h2></div>
            <div className="list-links">{g.items.map(([to, t, d]) => <Link key={to} className="card" to={to}>{t} <span>{d} ›</span></Link>)}</div>
          </section>
        ))}
        {official && <section><div className="sechead"><h2>Officials</h2></div><div className="list-links"><Link className="card" to="/official">Official panel <span>Dates, ballots, members, tests ›</span></Link></div></section>}
      </div>
    </>
  );
}
