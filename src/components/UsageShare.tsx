import { plural } from '../lib/format';
// A player's share of his NFL team's offense for one season, with target share week by week (player game log).
import { Link } from 'react-router-dom';
import { useUsage } from '../pages/usageData';
import { pctTxt, shareOf } from '../lib/share';
import { Skeleton } from './kit';

export function UsageShare({ pid, season }: { pid: string; season: string }) {
  const U = useUsage(season, 18, !/^[A-Z]{2,3}$/.test(pid));
  if (/^[A-Z]{2,3}$/.test(pid)) return null;
  if (!U.data) return U.loading ? <Skeleton rows={2} h={40} /> : null;
  const ls = U.data.players.get(pid);
  if (!ls?.length) return null;
  const s = shareOf(ls, U.data.teams)!;
  const cells: [string, number | null, string][] = [['Snaps', s.snapShare, 'offensive plays'], ['Targets', s.tgtShare, `${s.tgt} targets`], ['Carries', s.attShare, `${s.att} carries`], ['Touches', s.oppShare, 'targets + carries'], ['Red zone', s.rzShare, 'looks inside the 20'], ['Air yards', s.airShare, 'downfield targets'], ['Fantasy points', s.ptsShare, 'of QB/RB/WR/TE points']];
  const shown = cells.filter(([, v]) => v != null && v > 0.005);
  if (!shown.length) return null;
  return (
    <section className="card pad">
      <div className="ms-head"><h3>{season} share of his NFL team</h3><Link className="eyebrow" to={`/players/stats?tab=share&shr-tab=teams&team=${s.team}`}>{s.team} breakdown ›</Link></div>
      <div className="sh-card">{shown.map(([l, v, sub]) => <div key={l}><span className="small muted">{l}</span><b>{pctTxt(v)}</b><span className="small muted">{sub}</span></div>)}</div>
      {s.tgt > 0 && <div className="sh-weeks">{ls.map((l) => { const t = U.data!.teams.get(l.week)?.get(l.team); const v = t?.tgt ? l.tgt / t.tgt : 0; return <span key={l.week} title={`Week ${l.week}: ${Math.round(v * 100)}% of ${l.team} targets`}><i style={{ height: `${Math.min(100, v * 250)}%` }} /><em>{l.week}</em></span>; })}</div>}
      <div className="small muted">{s.tgt > 0 ? 'Bars: his share of the team’s targets each week he played. ' : ''}Counted in the {plural(s.games, 'game')} he played.</div>
    </section>
  );
}
