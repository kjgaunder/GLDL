// A player's GLDL career on his page: every season (newest first, playoffs apart), what each manager got from him, and who
// he plays well against. Merges the old Impact, Lineup history, Return on investment, Points by manager and Production by
// team sections (Dec 2026): the numbers are the same, each one shown once.
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useAll, useMoves } from './exploreData';
import { playerViews, type SeasonLine } from '../lib/playerViews';
import { shortPeople, teamPeopleLabel } from '../lib/model';
import { pickLabel, type MoveEvent } from '../lib/moves';
import { margin, num, pct, plural, whole } from '../lib/format';
import { Skeleton } from '../components/kit';
import { pw } from '../lib/pronoun';

const nm = (p: string[]) => teamPeopleLabel(p as never);
const rec = (r: [number, number]) => `${r[0]}–${r[1]}`;

export function useCareer(pid: string) {
  const all = useAll(); const moves = useMoves(all.data);
  return { v: useMemo(() => (all.data && moves.data ? playerViews(all.data, moves.data.events, moves.data.wr, pid) : null), [all.data, moves.data, pid]), events: moves.data?.events };
}

function SeasonCard({ x, pid }: { x: SeasonLine; pid: string }) {
  const W = pw(pid), r = x.reg, p = x.post, only = !x.regWeeks && !!p, // joined for the playoffs
    without = r.withoutRec[0] + r.withoutRec[1];
  return (
    <div className="pv-card">
      <div className="pv-top"><b>{x.season} · <Link to={`/team/${x.season}/${x.roster}`}>{nm(x.people)}</Link></b><span className="pv-big">{whole(only ? p!.pts : r.pts)}<small>pts started</small></span></div>
      <div className="pv-sub">{only ? 'On the roster for the playoffs only' : <>{r.starts} of {plural(x.regWeeks, 'week')} started</>}{r.starts ? <> · <Link to={`/explore/analytics?tab=carry&season=${x.season}&team=${x.roster}`}>{pct(r.share)} of the team’s starting points</Link></> : ''}</div>
      {(r.starts > 0 || without > 0) && <div className="pv-row">{r.starts > 0 && <span>Team with {W.him} starting <b>{rec(r.withRec)}</b></span>}{without > 0 && <span>without <b>{rec(r.withoutRec)}</b></span>}{r.decided > 0 && <span>wins {W.he} covered by {W.self} <b>{r.decided}</b></span>}</div>}
      {p && <div className="pv-row pv-po"><span className="tag gold">Playoffs</span>{p.starts > 0 ? <><span>{plural(p.starts, 'start')}</span><span><b>{whole(p.pts)}</b> points</span><span>team <b>{rec(p.withRec)}</b> with {W.him}</span></> : <span>on the bench; team <b>{rec(p.withoutRec)}</b></span>}</div>}
      <details className="pv-more"><summary>Bench and streaks</summary>
        <div className="pv-row"><span>On the bench <b>{margin(x.benchPts)}</b> points</span><span>15+ from the bench <b>{x.benchedBig}</b></span><span>bench weeks with no points <b>{x.out}</b></span><span>longest run of starts <b>{x.longestStreak}</b></span><span>first start <b>{x.firstStartWeek == null ? 'never' : x.firstStartWeek === x.firstWeek ? 'the first week' : `Week ${x.firstStartWeek}`}</b></span><span>all points while there <b>{whole(x.total)}</b></span></div>
      </details>
    </div>
  );
}

const STRIP = ['var(--c1)', 'var(--c5)', 'var(--c3)', 'var(--c4)', 'var(--c2)', 'var(--quiet)'];
export function PlayerCareer({ pid, part }: { pid: string; part: 'seasons' | 'roi' | 'rivals' }) {
  const { v, events } = useCareer(pid), W = pw(pid);
  if (!v) return <Skeleton rows={3} />;
  if (part === 'seasons') return v.seasons.length ? <div className="pv-list">{v.seasons.map((x) => <SeasonCard key={x.season + x.roster} x={x} pid={pid} />)}</div> : <p className="muted">{W.hasnt} been on a GLDL roster during a season yet.</p>;
  if (part === 'rivals') return v.rivals.length ? <div className="tbl-wrap card"><table className="tbl">
    <thead><tr><th>Against</th><th className="num">A start</th><th className="num">Starts</th><th className="num">Team record</th></tr></thead>
    <tbody>{v.rivals.map((r) => <tr key={r.people.join()}><td><Link to={`/explore/heartbreak?tab=nem-against&who=${r.people[0]}`}>{shortPeople(r.people as never)}</Link>{r.revenge > 0 && <span className="sub">{plural(r.revenge, 'revenge game')}</span>}</td><td className="num"><b>{num(r.ppg)}</b></td><td className="num">{r.starts}</td><td className="num">{r.won}–{r.games - r.won}</td></tr>)}</tbody>
  </table></div> : <p className="muted">{W.hasnt} started against anyone yet.</p>;
  const mine = (events ?? []).filter((e) => e.legs.some((l) => l.asset === `player:${pid}`)), dr = mine.find((e: MoveEvent) => e.kind === 'draft');
  return v.invest.length ? <>
    <section className="card pad"><div className="tw-grid">
      <div><b>{v.invest.length}</b><span>GLDL team{v.invest.length === 1 ? '' : 's'} so far</span></div>
      <div><b>{mine.filter((e) => e.kind === 'trade').length}</b><span>Times traded</span></div>
      <div><b>{dr?.draft ? pickLabel(dr.draft) : '—'}</b><span>{dr?.draft ? `${dr.season} rookie pick` : 'Not a GLDL rookie pick'}</span></div>
    </div>
      {v.invest.length > 1 && v.career > 0 && <div className="h2h-strip" style={{ marginTop: 10 }} role="img" aria-label={v.invest.map((x) => `${nm(x.people)} ${pct(x.share)}`).join(', ')}>{v.invest.map((x, i) => <i key={x.people.join()} style={{ flex: Math.max(x.pts, 0.01), background: STRIP[i % STRIP.length] }} title={`${nm(x.people)}: ${pct(x.share)}`} />)}</div>}
      {v.best && <p className="small" style={{ margin: '10px 0 0' }}><b>Best GLDL start:</b> {whole(v.best.pts)} points for {nm(v.best.people)}, {v.best.season} Week {v.best.week}.</p>}
    </section>
    <div className="pv-list">{v.invest.map((x, i) => (
      <div key={i} className="pv-card" style={{ borderLeftColor: STRIP[i % STRIP.length] }}>
        <div className="pv-top"><b>{nm(x.people)}</b><span className="pv-big">{whole(x.pts)}<small>pts started</small></span></div>
        <div className="pv-sub">{x.how}{x.cost ? `, for ${x.cost}` : ''} · {x.from} to {x.to}</div>
        <div className="pv-row"><span>Starts <b>{x.starts}</b></span>{x.starts > 0 && <span>a start <b>{num(x.pts / x.starts)}</b></span>}{v.invest.length > 1 && v.career > 0 && <span>of {W.his} GLDL points <b>{pct(x.share)}</b></span>}{x.ev?.kind === 'trade' && <Link to={`/explore/trade/${x.ev.id}`}>The trade ›</Link>}</div>
      </div>))}</div>
  </> : <p className="muted">No GLDL ownership in the data yet.</p>;
}
