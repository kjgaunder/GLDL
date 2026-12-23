import { liveParams } from '../lib/query';
import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useValues } from './valueData';
import { useMyPerson } from '../lib/gameday';
import { optimalLineup } from '../lib/analytics';
import { factLine, impactFor, severity } from '../lib/newsImpact';
import { Link } from 'react-router-dom';
import { useLeague } from '../lib/context';
import { useAsync } from '../lib/hooks';
import { sleeper, type SPlayer } from '../lib/sleeper';
import { usePlayers } from './exploreData';
import { playerName, playerPositions } from '../lib/allData';
import { teamPeopleLabel, type SeasonData } from '../lib/model';
import { relTime } from '../lib/time';
import { DataStatus } from '../components/ui';
import { Skeleton } from '../components/kit';

export interface NewsItem { id: string; at: number; kind: 'injury' | 'news' | 'headline' | 'trending'; text: string; sub?: string; desc?: string; pid?: string; href?: string; team?: string; external?: boolean }

function rosterIndex(cur?: SeasonData) {
  const m = new Map<string, { label: string; rid: number }>();
  for (const r of cur?.rosters ?? []) {
    const t = cur!.teams.find((x) => x.rosterId === r.roster_id);
    for (const pid of [...(r.players ?? []), ...(r.reserve ?? []), ...(r.taxi ?? [])]) m.set(pid, { label: t ? teamPeopleLabel(t.people) : `Roster ${r.roster_id}`, rid: r.roster_id });
  }
  return m;
}

/** Player news that matters to GLDL rosters: Sleeper injury/news updates, ESPN headlines naming a rostered player, trending pickups still available. */
export function useNews(windowHours = 72) {
  const { current } = useLeague();
  const players = usePlayers();
  const espn = useAsync(() => sleeper.espnNews().then((r) => r.data.articles ?? []), [], { visibleMs: 15 * 60_000 });
  const trend = useAsync(() => sleeper.trending('add').then((r) => r.data), [], { visibleMs: 30 * 60_000 });
  const items = useMemo(() => {
    const cur = current.data, P = players.data;
    if (!P) return [] as NewsItem[];
    const owned = rosterIndex(cur);
    const out: NewsItem[] = [];
    const since = Date.now() - windowHours * 3600_000;
    for (const [pid, own] of owned) {
      const p: SPlayer | undefined = P[pid];
      if (!p?.news_updated || p.news_updated < since) continue;
      const line = factLine(p, playerName(P, pid));
      if (!line) continue; // nothing concrete to say: suppressed rather than shown as "news update"
      const pos = playerPositions(P, pid)[0] ?? '';
      out.push({ id: `p${pid}`, at: p.news_updated, kind: p.injury_status ? 'injury' : 'news', pid, team: own.label, text: line, sub: `${pos}${p.team ? `, ${p.team}` : ''} · ${own.label}’s roster · Sleeper`, href: `/explore/player/${pid}` });
    }
    // ESPN headlines, matched to a player by full name (rostered players first, then any active player)
    const names = new Map<string, string>();
    for (const [pid, x] of Object.entries(P)) { const n = x.full_name; if (n && n.length > 6 && x.team && x.active !== false && ['QB', 'RB', 'WR', 'TE', 'K'].includes(x.position ?? '')) names.set(n.toLowerCase(), pid); }
    for (const pid of owned.keys()) { const n = P[pid]?.full_name; if (n && n.length > 6) names.set(n.toLowerCase(), pid); }
    for (const a of espn.data ?? []) {
      const at = Date.parse(a.published);
      if (!(at > since) || !a.headline?.trim()) continue;
      const text = `${a.headline} ${a.description ?? ''}`.toLowerCase();
      const hits = [...names.entries()].filter(([n]) => text.includes(n)).map(([, id]) => id);
      const hit = hits.find((id) => owned.has(id)) ?? hits[0];
      const own = hit ? owned.get(hit) : undefined;
      out.push({ id: `e${a.published}${a.headline.slice(0, 20)}`, at, kind: 'headline', text: a.headline, desc: a.description, sub: `ESPN${hit ? ` · ${playerName(P, hit)}${own ? `, ${own.label}’s roster` : ', not on a GLDL roster'}` : ''}`, pid: hit, team: own?.label, href: a.links?.web?.href, external: true });
    }
    for (const t of trend.data ?? []) {
      if (owned.has(t.player_id) || !P[t.player_id]) continue;
      out.push({ id: `t${t.player_id}`, at: Date.now() - 1, kind: 'trending', pid: t.player_id, text: `${playerName(P, t.player_id)} ${playerPositions(P, t.player_id)[0] ?? ''} is a trending pickup and is available in GLDL`, sub: `${t.count.toLocaleString()} adds on Sleeper in 24 h`, href: `/explore/player/${t.player_id}` });
    }
    return out.sort((x, y) => Number(!!y.team) - Number(!!x.team) || y.at - x.at);
  }, [current.data, players.data, espn.data, trend.data, windowHours]);
  return { items, states: [players, espn, trend], loading: players.loading };
}

const KIND: Record<NewsItem['kind'], string> = { injury: 'Injury', news: 'Update', headline: 'NFL', trending: 'Trending' };

function ItemLink({ n, children, className }: { n: NewsItem; children: React.ReactNode; className?: string }) {
  if (!n.href) return <span className={className}>{children}</span>;
  return n.external ? <a href={n.href} target="_blank" rel="noreferrer noopener" className={className}>{children}</a> : <Link to={n.href} className={className}>{children}</Link>;
}

/** Scrolling strip on Home. Pauses on hover; static and swipeable with reduced motion. */
export function NewsTicker() {
  const { items } = useNews(48);
  const list = items.filter((n) => n.team || n.kind === 'trending').slice(0, 18);
  const all = list.length >= 4 ? list : items.slice(0, 18);
  if (!all.length) return null;
  const strip = all.map((n) => <ItemLink key={n.id} n={n} className={`tk ${n.kind}`}><span className="tk-k">{KIND[n.kind]}</span>{n.text}{n.team && n.kind === 'headline' ? <span className="tk-t"> · {n.team}</span> : null}</ItemLink>);
  return (
    <div className="newsbar" aria-label="League news">
      <Link to="/players?tab=news" className="newsbar-h">News</Link>
      <div className="newsbar-v"><div className="newsbar-r" style={{ animationDuration: `${Math.max(40, all.length * 7)}s` }}>{strip}<span aria-hidden>{strip}</span></div></div>
    </div>
  );
}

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
      <p className="muted" style={{ marginTop: 0, fontSize: 14 }}>Real headlines and injury reports, with what each one means for GLDL. The report is the fact; the <b>fantasy impact</b> underneath is our estimate.</p>
      <div className="chips" role="tablist" aria-label="Filter news">
        {([['all', 'All'], ['mine', me ? 'My team' : 'My team (set on Home)'], ['injury', 'Injuries'], ['headline', 'Headlines'], ['trending', 'Pickups']] as const).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={filter === k} disabled={k === 'mine' && !myRid} className={`chip ${filter === k ? 'on' : ''}`} onClick={() => setSp((p) => { const n = liveParams(p); if (k === 'all') n.delete('f'); else n.set('f', k); return n; }, { replace: true })}>{l}</button>
        ))}
      </div>
      {hurtStarters.length > 0 && <div className="notice" style={{ margin: '8px 0' }}><b>Injured likely starters right now:</b> {hurtStarters.map((x) => `${teamPeopleLabel(x.t.people)} (${x.n})`).join(' · ')}</div>}
      {loading ? <Skeleton rows={8} /> : !shown.length ? <div className="card empty">{items.length ? 'Nothing matches this filter.' : states.some((x) => x.error) ? 'News sources didn’t load from Sleeper or ESPN. Try refreshing.' : 'Nothing new this week.'}</div> : (
        <div className="news-list">
          {shown.map((n) => {
            const imp = n.pid && P && V.vals ? impactFor(n.pid, P, owned, value, starters) : null;
            return (
              <article key={n.id} className={`card pad news-card sev-${imp?.sev ?? 'none'}`}>
                <div className="news-top">
                  <span className={`tag ${n.kind === 'injury' ? 'live' : n.kind === 'trending' ? 'conf' : ''}`}> {KIND[n.kind]}</span>
                  {n.pid && P?.[n.pid] && <span className="news-chip">{playerPositions(P, n.pid)[0] ?? ''}{P[n.pid].team ? ` · ${P[n.pid].team}` : ''}</span>}
                  <span className="mono muted" style={{ fontSize: 11.5, marginLeft: 'auto' }}>{n.kind === 'trending' ? 'today' : relTime(new Date(), new Date(n.at))}</span>
                </div>
                <h3 className="news-h"><ItemLink n={n}>{n.text}</ItemLink></h3>
                {n.desc && <p className="news-desc">{n.desc}</p>}
                <div className="muted" style={{ fontSize: 12 }}>{n.sub}{n.external ? ' · opens ESPN' : ''}</div>
                {imp && (
                  <details className="news-impact" open={!!imp.owner && imp.sev !== 'healthy'}>
                    <summary><b>Fantasy impact</b> <span className="muted">(estimate)</span> · {imp.summary}</summary>
                    <ul>
                      {imp.owner && <li>Trade value {Math.round(value(n.pid!)).toLocaleString()}{V.vals?.get(n.pid!)?.rookie ? ' · ROOKIE' : ''}. {imp.ownerStarter ? `In ${imp.owner.label}’s best lineup.` : `Not in ${imp.owner.label}’s best lineup.`}</li>}
                      {imp.owner && imp.sev !== 'healthy' && imp.ownerStarter && <li>{imp.replacements.length ? <>Bench options for {imp.owner.label}: {imp.replacements.map((r) => nm(r.pid)).join(', ')}.</> : <>{imp.owner.label} has no healthy bench option at this position.</>}</li>}
                      {imp.teammates.length > 0 && imp.sev !== 'healthy' && <li>Teammates who could see more work: {imp.teammates.map((t) => `${nm(t.pid)}${t.depth ? ` (depth ${t.depth})` : ''} — ${t.owner ? t.owner.label : 'available'}`).join('; ')}.</li>}
                      {imp.teammates.some((t) => !t.owner) && imp.sev !== 'healthy' && <li><b>Waiver angle:</b> {imp.teammates.filter((t) => !t.owner).map((t) => nm(t.pid)).join(', ')} {imp.teammates.filter((t) => !t.owner).length > 1 ? 'are' : 'is'} unowned in GLDL. <Link to="/free-agents">Free agents ›</Link></li>}
                      {!imp.owner && <li>Not on a GLDL roster{value(n.pid!) > 0 ? `; trade value ${Math.round(value(n.pid!)).toLocaleString()}` : ''}. <Link to="/free-agents">See free agents ›</Link></li>}
                      {imp.owner && imp.sev === 'out' && imp.pickups.length > 0 && <li>Top free agents at the position by value: {imp.pickups.map((x) => nm(x.pid)).join(', ')}.</li>}
                    </ul>
                  </details>
                )}
              </article>
            );
          })}
        </div>
      )}
      <p className="muted" style={{ fontSize: 12 }}>Sources: Sleeper player status and injury reports, and ESPN headlines (they open on ESPN). Bare updates with nothing to report are left out. Impact notes use GLDL rosters, Sleeper depth charts and the <Link to="/players/values">dynasty value model</Link>; “best lineup” means the lineup the model would start. Estimates, not advice.</p>
    </>
  );
}
