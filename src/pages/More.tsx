import { Link } from 'react-router-dom';
import { useAuth } from '../lib/auth';
import { decMode, setDecMode, DEC_LABELS, type DecMode } from '../lib/format';

import { BookOpen, CalendarBlank, CheckSquare, Gavel, Handshake, Ticket, UserCircle, WifiHigh, type Icon } from '../components/icons';
import { allEvents } from '../lib/calendar';
import { useNow } from '../lib/hooks';

type Item = { to: string; title: string; sub: string; icon: Icon; event?: string };
const MAIN: Item[] = [
  { to: '/rules', title: 'Rulebook', sub: 'Quick answers and every rule', icon: BookOpen },
  { to: '/pages', title: 'Every page', sub: 'All stats, history and tools in one list', icon: BookOpen },
  { to: '/calendar', title: 'Calendar', sub: 'Every date in one place', icon: CalendarBlank },
  { to: '/vote', title: 'Votes & proposals', sub: 'Ballots, results, suggest a change', icon: Gavel },
  { to: '/meeting', title: 'Annual meeting', sub: 'Step by step on meeting night', icon: Handshake, event: 'meeting' },
  { to: '/draft', title: 'Draft center', sub: 'Lottery, order, pick values', icon: Ticket, event: 'lottery' },
  { to: '/keepers', title: 'Keepers', sub: 'Plan your 20, see likely cuts', icon: CheckSquare, event: 'keepers' },
];
const SMALL: Item[] = [
  { to: '/account', title: 'My account', sub: 'Name, password, leaving', icon: UserCircle },
  { to: '/status', title: 'Connection check', sub: 'Is Sleeper reachable?', icon: WifiHigh },
  { to: '/signin', title: 'Sign in or join', sub: 'Owner sign-in with the league code', icon: UserCircle },
];

export default function More() {
  const auth = useAuth();
  const official = auth.official;
  const now = useNow(60000);
  const evs = allEvents().filter((e) => e.at && e.at > now);
  const when = (k?: string) => { if (!k) return null; const e = evs.find((x) => x.id.includes(k) || x.focus === k); if (!e?.at) return null; const d = Math.ceil((e.at.getTime() - now.getTime()) / 86400000); return `${e.title.split(' and ')[0]} in ${d} day${d === 1 ? '' : 's'}`; };
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow">GLDL</div><h1>League office</h1></div></div>
      <div className="menu-grid">
        {MAIN.map((it) => { const w = when(it.event); const I = it.icon; return (
          <Link key={it.to} to={it.to} className="card menu-card"><I size={28} weight="duotone" aria-hidden="true" /><b>{it.title}</b><span className="small muted">{it.sub}</span>{w && <span className="tag">{w}</span>}</Link>
        ); })}
      </div>
      <div className="grid g2" style={{ marginTop: 12 }}>
        <section>
          <div className="sechead"><h2>Account</h2></div>
          <div className="list-links">{SMALL.map((it) => <Link key={it.to} className="card" to={it.to}>{it.title} <span>{it.sub} ›</span></Link>)}</div>
        </section>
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
