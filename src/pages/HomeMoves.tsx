// Home · Recent moves, at the bottom of the page (Kyle, Dec 24, 2026): who traded, claimed, added and cut, newest first.
import { Link } from 'react-router-dom';
import { useAll, useMoves, usePlayers } from './exploreData';
import { recentMoves } from '../lib/recentMoves';
import { isPick, parsePick, pickName } from '../lib/moves';
import { playerName } from '../lib/allData';
import { shortTeam, type SeasonData } from '../lib/model';
import { fmtDate } from '../lib/time';
import { TeamBadge } from '../components/kit';

const and = (l: string[]) => (l.length < 2 ? l[0] ?? '' : l.length > 4 ? `${l.slice(0, 3).join(', ')} and ${l.length - 3} more` : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);

export function HomeMoves({ cur }: { cur: SeasonData }) {
  const all = useAll().data, moves = useMoves(all).data, P = usePlayers().data;
  if (!moves || !P) return null;
  const rows = recentMoves(moves.events, cur.season);
  if (!rows.length) return null;
  const team = (rid: number) => cur.teams.find((t) => t.rosterId === rid), nm = (rid: number) => { const t = team(rid); return t ? shortTeam(t.people) : 'A former team'; };
  const label = (a: string, rid: number) => { if (!isPick(a)) { const pid = a.slice(7), n = playerName(P, pid); return /^[A-Z]{2,3}$/.test(pid) && !/D\/ST|defense/i.test(n) ? `the ${n} defense` : n; } const o = team(parsePick(a as never).orig); return pickName(a, o && o.rosterId !== rid ? shortTeam(o.people) : undefined); };
  return (
    <section>
      <div className="sechead"><h2>Recent moves</h2><Link to="/explore/trades?tab=moves" className="eyebrow">All moves</Link></div>
      <ol className="card hmv">
        {rows.map((m) => {
          const when = fmtDate(new Date(m.ts), { month: 'short', day: 'numeric' });
          if (m.kind === 'trade') return <li key={m.key} className="hmv-row">
            <span className="hmv-d">{when}</span>
            <div><b><Link to={`/explore/trade/${m.id}`}>Trade: {and(m.teams.map((t) => nm(t.rid)))}</Link></b>
              {m.teams.filter((t) => t.got.length).map((t) => <span key={t.rid} className="hmv-who"><TeamBadge people={team(t.rid)?.people ?? []} size="sm" /><span>{nm(t.rid)} got {and(t.got.map((a) => label(a, t.rid)))}</span></span>)}</div>
          </li>;
          const t = m.teams[0];
          return <li key={m.key} className="hmv-row">
            <span className="hmv-d">{when}</span>
            <div><span className="hmv-who"><TeamBadge people={team(t.rid)?.people ?? []} size="sm" /><b>{nm(t.rid)}</b>{m.waiver && <em>Waiver claim</em>}</span>
              <span>{[t.got.length ? `Added ${and(t.got.map((a) => label(a, t.rid)))}` : '', t.gone.length ? `${t.got.length ? 'dropped' : 'Dropped'} ${and(t.gone.map((a) => label(a, t.rid)))}` : ''].filter(Boolean).join(', ')}</span></div>
          </li>;
        })}
      </ol>
    </section>
  );
}
