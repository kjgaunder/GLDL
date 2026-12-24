// His NFL team (4.3): where the offense ranks and who is ahead of and behind him on the depth chart.
// Ranks are counted from Sleeper's season stat lines; the depth chart is Sleeper's own, which can lag a real change by a day or two.
import { Link } from 'react-router-dom';
import { useLeague } from '../lib/context';
import { useAfter } from '../lib/hooks';
import { sleeper } from '../lib/sleeper';
import { depthChart, teamRanks } from '../lib/playerNfl';
import { Skeleton } from '../components/kit';
import { shortTeam } from '../lib/model';
import { usePlayers } from './exploreData';
import { isDefId, pw } from '../lib/pronoun';

const ord = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
const TAG: Record<string, string> = { Questionable: 'Q', Doubtful: 'D', Out: 'O', IR: 'IR', PUP: 'PUP', Sus: 'SUS', NA: 'NA' };

export function NflTeamCard({ pid }: { pid: string }) {
  const { current } = useLeague(), cur = current.data, players = usePlayers(), W = pw(pid);
  const team = isDefId(pid) ? pid : players.data?.[pid]?.team ?? null;
  const stats = useAfter(current, cur?.season, () => sleeper.seasonStats(cur!.season).then((r) => r.data).catch(() => null), [cur?.season]);
  if (!players.data || !cur) return <Skeleton rows={2} h={70} />;
  if (!team) return <section className="card pad"><div className="empty">{W.He} isn’t on an NFL team right now.</div></section>;
  const ranks = teamRanks(stats.data ?? undefined, team), chart = depthChart(players.data, team), cols = Math.max(1, ...chart.map((r) => r.players.length));
  const owner = new Map<string, string>(); for (const r of cur.rosters) { const t = cur.teams.find((x) => x.rosterId === r.roster_id); if (t) for (const id of [...(r.players ?? []), ...(r.reserve ?? []), ...(r.taxi ?? [])]) owner.set(id, shortTeam(t.people)); }
  return (
    <>
      <section className="card pad">
        <div className="ms-head"><h3>{team} offense, {cur.season}</h3><span className="muted small">Rank of 32</span></div>
        {!stats.data ? (stats.loading ? <Skeleton rows={1} h={56} /> : <div className="empty">Sleeper’s season numbers didn’t load.</div>) : !ranks.length ? <div className="empty">No {cur.season} numbers for {team} yet.</div> : (
          <div className="tr-grid">{ranks.map((r) => <div key={r.key} className={`tr-box ${r.rank <= 10 ? 'good' : r.rank <= 22 ? 'mid' : 'bad'}`}><span>{r.label}</span><b>{ord(r.rank)}</b><small>{Math.round(r.value).toLocaleString()}</small></div>)}</div>
        )}
        <p className="muted small" style={{ margin: '8px 0 0' }}>Added up from each player’s {cur.season} stat line on Sleeper. A player traded during the season counts for the team he is on now, so these can be a few spots off the official ranks.</p>
      </section>
      <section className="card pad">
        <div className="ms-head"><h3>{team} depth chart</h3><span className="muted small">As Sleeper lists it</span></div>
        {!chart.length ? <div className="empty">Sleeper has no depth chart for {team} right now.</div> : (
          <div className="tbl-wrap"><table className="tbl dc-tbl">
            <thead><tr><th>Spot</th><th>Starter</th>{cols > 1 && <th>2nd</th>}{cols > 2 && <th>3rd</th>}</tr></thead>
            <tbody>{chart.map((r) => <tr key={r.spot}><td><b className={`dc-pos pos-${r.spot.replace(/\d/, '')}`}>{r.spot}</b></td>{Array.from({ length: cols }, (_, i) => { const p = r.players[i]; return <td key={i} className={p?.pid === pid ? 'dc-me' : ''}>{p ? <><Link to={`/explore/player/${p.pid}`}>{p.name}</Link>{p.status && TAG[p.status] && <i className="dc-inj" title={p.status}>{TAG[p.status]}</i>}<small>{[p.age != null ? `${p.age}` : null, owner.get(p.pid) ?? 'Free agent'].filter(Boolean).join(' · ')}</small></> : ''}</td>; })}</tr>)}</tbody>
          </table></div>
        )}
        <p className="muted small" style={{ margin: '8px 0 0' }}>Under each name: his age and the GLDL team that has him. Sleeper’s depth chart can be a day or two behind a real change.</p>
      </section>
    </>
  );
}
