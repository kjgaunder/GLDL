// Next season in one place: the official schedule once it's published (only weeks already revealed),
// and until then the expected opponents from this season's Week 14 standings.
import { Link } from 'react-router-dom';
import { api, backendReady, teamIdFor } from '../lib/backend';
import { useAsync } from '../lib/hooks';
import { useLeague } from '../lib/context';
import { useMyPerson } from '../lib/gameday';
import { teamPeopleLabel } from '../lib/model';
import { ExpectedFromLeague } from './ExpectedOpponents';
import { useUpcomingSeason } from './Owners';
import { Skeleton } from '../components/kit';

export default function NextSeason() {
  const season = useUpcomingSeason();
  const { current } = useLeague();
  const [me] = useMyPerson();
  const sched = useAsync(() => (backendReady ? api.schedule(season) : Promise.resolve(null)), [season]);
  const teams = current.data?.teams ?? [];
  const label = (id: string) => { const t = teams.find((x) => teamIdFor(x.people) === id); return t ? teamPeopleLabel(t.people) : id; };
  const mineId = (() => { const t = teams.find((x) => me && x.people.includes(me as never)); return t ? teamIdFor(t.people) : null; })();
  const s = sched.data;
  const revealed = s ? Math.min(s.revealed_weeks ?? 0, s.weeks.length) : 0;
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow">{season} season</div><h1>Next season</h1></div></div>
      <section>
        <div className="sechead"><h2>{season} schedule</h2>{s ? <span className="tag conf"> official</span> : null}</div>
        {sched.loading && !s ? <Skeleton rows={3} /> : !s ? (
          <div className="card pad small">Not published yet. Officials build it after the annual meeting (<Link to="/rules/C2">C2</Link>), then it appears here week by week. Until then, the expected opponents below show who everyone plays.</div>
        ) : revealed === 0 ? (
          <div className="card pad small">Published. The weeks show here as officials reveal them, starting with Week 1, Rivalry Week.</div>
        ) : (
          <>
            {mineId && <p className="small muted" style={{ margin: '0 0 8px' }}>Your games are in bold.</p>}
            <div className="exp-grid">
              {s.weeks.slice(0, revealed).map((w, i) => (
                <div key={i} className="card pad">
                  <div className="eyebrow">{i === 0 ? 'Week 1 · Rivalry Week' : `Week ${i + 1}`}</div>
                  {w.map(([a, b], j) => (
                    <div key={j} className="ev" style={{ fontWeight: a === mineId || b === mineId ? 800 : 400 }}>
                      <div>{label(a)} <span className="muted">vs</span> {label(b)}</div>
                    </div>
                  ))}
                </div>
              ))}
            </div>
            {revealed < s.weeks.length && <p className="small muted">Weeks {revealed + 1}–{s.weeks.length} appear as officials reveal them.</p>}
            <p className="small muted">Enter the games in Sleeper as listed; Sleeper stays the official record.</p>
          </>
        )}
      </section>
      <ExpectedFromLeague />
      <p className="small"><Link to="/explore/h2h#rivals">Rivalry Week: every rival pair and their history ›</Link></p>
    </>
  );
}
