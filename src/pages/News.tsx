import { liveParams } from '../lib/query';
import { useMemo, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useValues } from './valueData';
import { useMyPerson } from '../lib/gameday';
import { optimalLineup } from '../lib/analytics';
import { impactFor, severity } from '../lib/newsImpact';
import { Link } from 'react-router-dom';
import { playerName, playerPositions } from '../lib/allData';
import { shortTeam } from '../lib/model';
import { int } from '../lib/format';
import { rosterIndex, useNews, type NewsItem } from '../lib/news';
import { ItemLink } from '../components/NewsTicker';
import { relTime } from '../lib/time';
import { DataStatus } from '../components/ui';
import { More, Skeleton } from '../components/kit';


export default function NewsPage() {
  const { items, states, loading } = useNews(24 * 7);
  const V = useValues();
  const [me] = useMyPerson();
  const [sp, setSp] = useSearchParams();
  const filter = sp.get('f') ?? 'all';
  const cur = V.cur, P = V.players.data;
  const owned = useMemo(() => rosterIndex(cur), [cur]);
  const value = (pid: string) => V.vals?.get(pid)?.value ?? 0;
  // who each team would start by value: "starter" in the impact notes means this, not last week's lineup
  const starters = useMemo(() => {
    const set = new Set<string>();
    if (!cur || !V.vals) return set;
    for (const r of cur.rosters) {
      const ids = (r.players ?? []).filter((id) => !(r.reserve ?? []).includes(id) && !(r.taxi ?? []).includes(id));
      const lp = ids.map((id) => ({ id, positions: playerPositions(P, id), points: V.vals!.get(id)?.value ?? 0 }));
      optimalLineup(lp, cur.league.roster_positions).lineup.forEach((x) => x.id && set.add(x.id));
    }
    return set;
  }, [cur, V.vals, P]);
  const myRid = me && cur ? cur.teams.find((t) => t.people.includes(me as never))?.rosterId : undefined;
  const shown = items.filter((n) => filter === 'all' || (filter === 'mine' ? (n.pid && owned.get(n.pid)?.rid === myRid) : filter === 'injury' ? n.kind === 'injury' : filter === 'headline' ? n.kind === 'headline' : n.kind === 'trending'));
  const hurtStarters = cur && P ? cur.teams.map((t) => ({ t, n: [...starters].filter((id) => owned.get(id)?.rid === t.rosterId && severity(P[id]) === 'out').length })).filter((x) => x.n > 0) : [];
  const nm = (pid: string) => playerName(P, pid);
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow">Last 7 days</div><h1>News</h1></div><DataStatus states={states} /></div>
      <div className="chips" role="tablist" aria-label="Filter news">
        {([['all', 'All'], ['mine', me ? 'My team' : 'My team (set on Home)'], ['injury', 'Injuries'], ['headline', 'Headlines'], ['trending', 'Pickups']] as const).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={filter === k} disabled={k === 'mine' && !myRid} className={`chip ${filter === k ? 'on' : ''}`} onClick={() => setSp((p) => { const n = liveParams(p); if (k === 'all') n.delete('f'); else n.set('f', k); return n; }, { replace: true })}>{l}</button>
        ))}
      </div>
      {hurtStarters.length > 0 && <p className="small" style={{ margin: '10px 0' }}><b>Likely starters out now:</b> {hurtStarters.sort((a, b) => b.n - a.n).map((x) => `${shortTeam(x.t.people)} ${x.n}`).join(', ')}.</p>}
      {loading ? <Skeleton rows={8} /> : !shown.length ? <div className="card empty">{items.length ? 'Nothing matches this filter.' : states.some((x) => x.error) ? 'News sources didn’t load from Sleeper or ESPN. Try refreshing.' : 'Nothing new this week.'}</div> : (
        <More key={filter} first={12} step={12} className="news-list">
          {shown.map((n) => {
            const imp = n.pid && P && V.vals ? impactFor(n.pid, P, owned, value, starters) : null;
            return (
              <NewsRow key={n.id} n={n} sev={imp?.sev ?? 'none'} meta={n.pid && P?.[n.pid] ? `${playerPositions(P, n.pid)[0] ?? ''}${P[n.pid].team ? `, ${P[n.pid].team}` : ''}` : ''} open={!!imp?.owner && imp.owner.rid === myRid && imp.sev !== 'healthy'} line={imp ? imp.summary : n.desc ?? n.sub}>
                {imp && <ul>
                  {n.desc && <li>{n.desc}</li>}
                  {imp.owner && <li>Trade value {int(value(n.pid!))}. {imp.ownerStarter ? `In ${imp.owner.label}’s best lineup.` : `Not in ${imp.owner.label}’s best lineup.`}</li>}
                  {imp.owner && imp.sev !== 'healthy' && imp.ownerStarter && <li>{imp.replacements.length ? <>Next in line for {imp.owner.label}: {imp.replacements.map((r) => nm(r.pid)).join(', ')}.</> : <>{imp.owner.label} has no healthy bench option at the position.</>}</li>}
                  {imp.teammates.length > 0 && imp.sev !== 'healthy' && <li>Teammates who could see more work: {imp.teammates.map((t) => `${nm(t.pid)} (${t.owner ? t.owner.label : 'available'})`).join(', ')}.{imp.teammates.some((t) => !t.owner) && <> <Link to="/free-agents">Free agents ›</Link></>}</li>}
                  {!imp.owner && <li>Not on a GLDL roster{value(n.pid!) > 0 ? `; trade value ${int(value(n.pid!))}` : ''}. <Link to="/free-agents">Free agents ›</Link></li>}
                  {imp.owner && imp.sev === 'out' && imp.pickups.length > 0 && <li>Best free agents at the position: {imp.pickups.map((x) => nm(x.pid)).join(', ')}.</li>}
                  <li><Link to={`/explore/player/${n.pid}`}>{nm(n.pid!)}’s page ›</Link></li>
                </ul>}
              </NewsRow>
            );
          })}
        </More>
      )}
      <p className="small muted">Reports come from Sleeper, headlines from ESPN. The line under each report is our estimate of what it means here, from GLDL rosters, Sleeper’s depth charts and the site’s <Link to="/players/values">player values</Link>.</p>
    </>
  );
}

/** One report or headline: what happened, what it means here, and when. Tap a report for the details. */
function NewsRow({ n, sev, meta, line, open, children }: { n: NewsItem; sev: string; meta: string; line?: string | null; open?: boolean; children?: ReactNode }) {
  const when = <time>{n.kind === 'trending' ? 'today' : relTime(new Date(), new Date(n.at))}</time>, body = <><b>{n.text}</b><small>{meta ? `${meta}. ` : ''}{line}{n.external ? ' Opens ESPN.' : ''}</small></>;
  if (!children || !n.pid) return <div className="nwr" data-sev={sev}><span className="nwr-b"><ItemLink n={n}>{body}</ItemLink></span>{when}</div>;
  return <details className="nwr" data-sev={sev} open={open}><summary><span className="nwr-b">{body}</span>{when}</summary>{children}</details>;
}
