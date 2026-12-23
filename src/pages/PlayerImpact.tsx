// Player pages: the player versions of team features (Impact, Lineup history, Rivalries, Return on investment).
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useAll, useMoves } from './exploreData';
import { playerViews } from '../lib/playerViews';
import { teamPeopleLabel } from '../lib/model';
import { margin, plural, whole } from '../lib/format';
import { Skeleton } from '../components/kit';

const nm = (p: string[]) => teamPeopleLabel(p as never);
const rec = (r: [number, number]) => `${r[0]}–${r[1]}`;
const pct = (x: number) => `${Math.round(x * 100)}%`;

export function PlayerImpact({ pid, part }: { pid: string; part: 'impact' | 'lineups' | 'rivals' | 'roi' }) {
  const all = useAll(); const moves = useMoves(all.data);
  const v = useMemo(() => (all.data && moves.data ? playerViews(all.data, moves.data.events, moves.data.wr, pid) : null), [all.data, moves.data, pid]);
  if (!v) return <Skeleton rows={3} />;
  if (part === 'impact') return v.impact.length ? <div className="pv-list">{v.impact.map((x) => (
    <Link key={x.season + x.roster} to={`/explore/analytics?tab=carry&season=${x.season}&team=${x.roster}`} className="pv-card">
      <div className="pv-top"><b>{x.season} · {nm(x.people)}</b><span className="pv-big">{pct(x.share)}</span></div>
      <div className="pv-sub">of the team’s starting points ({whole(x.pts)} of {whole(x.teamPts)}) in {plural(x.starts, 'start')}</div>
      <div className="pv-row"><span>Team when he started <b>{rec(x.withRec)}</b></span><span>when he didn’t <b>{x.withoutRec[0] + x.withoutRec[1] ? rec(x.withoutRec) : '—'}</b></span><span>wins he alone covered <b>{x.decided}</b></span></div>
    </Link>))}</div> : <p className="muted">No GLDL starts in the lineup data yet.</p>;
  if (part === 'lineups') return v.lineup.length ? <div className="tbl-wrap card"><table className="tbl">
    <thead><tr><th>Season</th><th>Team</th><th className="num">Starts</th><th className="num">Longest streak</th><th className="num">Bench pts</th><th className="num">15+ on bench</th><th className="num">First start</th></tr></thead>
    <tbody>{v.lineup.map((x) => <tr key={x.season + x.roster}><td className="mono">{x.season}</td><td><Link to={`/team/${x.season}/${x.roster}`}>{nm(x.people)}</Link></td><td className="num">{x.starts}/{x.weeks}</td><td className="num">{x.longestStreak}</td><td className="num">{margin(x.benchPts)}</td><td className="num">{x.benchedBig}</td><td className="num">{x.firstStartWeek == null ? 'never' : x.firstStartWeek === x.firstWeek ? 'right away' : `Wk ${x.firstStartWeek} (waited ${x.firstStartWeek - x.firstWeek})`}</td></tr>)}</tbody>
  </table><p className="muted small pad">Bench pts: points he scored while not in the lineup. 15+ on bench: weeks he scored 15 or more from the bench. First start: how long after joining that roster he first started.</p></div> : <p className="muted">No GLDL roster weeks in the lineup data yet.</p>;
  if (part === 'rivals') return v.rivals.length ? <div className="pv-list">{v.rivals.slice(0, 10).map((r) => (
    <Link key={r.people.join()} to={`/explore/heartbreak?tab=nem-against&who=${r.people[0]}`} className="pv-card">
      <div className="pv-top"><b>vs {nm(r.people)}</b><span className="pv-big">{margin(r.ppg)}</span></div>
      <div className="pv-sub">points a game in {plural(r.games, 'start')} · his team won {r.won}{r.revenge ? ` · ${plural(r.revenge, 'revenge game')} against a former owner` : ''}</div>
    </Link>))}</div> : <p className="muted">He hasn’t started against anyone yet.</p>;
  return v.invest.length ? <div className="pv-list">{v.invest.map((x, i) => (
    <div key={i} className="pv-card">
      <div className="pv-top"><b>{nm(x.people)}</b><span className="pv-big">{whole(x.pts)}</span></div>
      <div className="pv-sub">{x.how} · cost: {x.cost} · {x.from} to {x.to}</div>
      <div className="pv-row"><span>Starting points for them <b>{whole(x.pts)}</b></span><span>Starts <b>{x.starts}</b></span>{x.ev?.kind === 'trade' && <Link to={`/explore/trade/${x.ev.id}`}>The trade ›</Link>}</div>
    </div>))}</div> : <p className="muted">No GLDL ownership in the data yet.</p>;
}
