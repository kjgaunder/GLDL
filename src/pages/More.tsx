import { Link } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { decimalsAlways, setDecimalsAlways } from '../lib/format';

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
        <section>
          <div className="sechead"><h2>Display</h2></div>
          <label className="card pad" style={{ display: 'flex', gap: 10, alignItems: 'center', cursor: 'pointer' }}>
            <input type="checkbox" checked={decimalsAlways()} onChange={(e) => setDecimalsAlways(e.target.checked)} style={{ width: 18, height: 18 }} />
            <span><b>Show decimals</b><span className="muted small" style={{ display: 'block' }}>Off: whole numbers, with decimals only when two scores would otherwise look tied or a game was decided by less than a point. On: two decimals on every score and point total. The .00 button at the top does the same.</span></span>
          </label>
        </section>
        {official && <section><div className="sechead"><h2>Officials</h2></div><div className="list-links"><Link className="card" to="/official">Official panel <span>Dates, ballots, members, tests ›</span></Link></div></section>}
      </div>
    </>
  );
}
