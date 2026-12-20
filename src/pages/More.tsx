import { Link } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { decMode, setDecMode, DEC_LABELS, type DecMode } from '../lib/format';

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
          <div className="card pad">
            <b>Numbers</b>
            <div className="chips" role="radiogroup" style={{ margin: '8px 0 6px' }}>{([0, 1, 2] as DecMode[]).map((m) => <button key={m} role="radio" aria-checked={decMode() === m} className={`chip ${decMode() === m ? 'on' : ''}`} onClick={() => setDecMode(m)}>{DEC_LABELS[m]}</button>)}</div>
            <span className="muted small">How scores and point totals show. Whatever you pick, an extra decimal appears when two different scores would otherwise look tied. The button at the top (0 / .0 / .00) does the same.</span>
          </div>
        </section>
        {official && <section><div className="sechead"><h2>Officials</h2></div><div className="list-links"><Link className="card" to="/official">Official panel <span>Dates, ballots, members, tests ›</span></Link></div></section>}
      </div>
    </>
  );
}
