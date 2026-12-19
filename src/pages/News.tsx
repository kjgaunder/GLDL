import { useMemo } from 'react';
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

export interface NewsItem { id: string; at: number; kind: 'injury' | 'news' | 'headline' | 'trending'; text: string; sub?: string; pid?: string; href?: string; team?: string; external?: boolean }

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
      const pos = playerPositions(P, pid)[0] ?? '';
      const inj = p.injury_status ? `${p.injury_status}${p.injury_body_part ? ` (${p.injury_body_part})` : ''}` : null;
      out.push({ id: `p${pid}`, at: p.news_updated, kind: inj ? 'injury' : 'news', pid, team: own.label, text: `${playerName(P, pid)} ${pos}${p.team ? `, ${p.team}` : ''}${inj ? ` · ${inj}` : ' · news update'}`, sub: `${own.label}’s roster${p.injury_notes ? ` · ${p.injury_notes}` : ''}`, href: `/explore/player/${pid}` });
    }
    // ESPN headlines that name a rostered player
    const names = new Map<string, string>();
    for (const pid of owned.keys()) { const n = P[pid]?.full_name; if (n && n.length > 6) names.set(n.toLowerCase(), pid); }
    for (const a of espn.data ?? []) {
      const at = Date.parse(a.published);
      if (!(at > since)) continue;
      const text = `${a.headline} ${a.description ?? ''}`.toLowerCase();
      const hit = [...names.entries()].find(([n]) => text.includes(n));
      out.push({ id: `e${a.published}${a.headline.slice(0, 20)}`, at, kind: 'headline', text: a.headline, sub: hit ? `Mentions ${playerName(P, hit[1])} · ${owned.get(hit[1])!.label}’s roster` : 'ESPN', pid: hit?.[1], team: hit ? owned.get(hit[1])!.label : undefined, href: a.links?.web?.href, external: true });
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
      <Link to="/news" className="newsbar-h">News</Link>
      <div className="newsbar-v"><div className="newsbar-r" style={{ animationDuration: `${Math.max(40, all.length * 7)}s` }}>{strip}<span aria-hidden>{strip}</span></div></div>
    </div>
  );
}

export default function NewsPage() {
  const { items, states, loading } = useNews(24 * 7);
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow">Last 7 days</div><h1>News</h1></div><DataStatus states={states} /></div>
      <p className="muted" style={{ marginTop: 0, fontSize: 14 }}>Player updates from Sleeper for everyone on a GLDL roster, ESPN headlines (ones naming a rostered player come first), and trending pickups that nobody in the league owns. Headlines open on ESPN.</p>
      {loading ? <Skeleton rows={8} /> : !items.length ? <div className="card empty">Nothing new this week.</div> : (
        <div className="card">
          {items.map((n) => (
            <ItemLink key={n.id} n={n} className="news-row">
              <span className={`tag ${n.kind === 'injury' ? 'live' : n.kind === 'trending' ? 'conf' : ''}`}>{KIND[n.kind]}</span>
              <span style={{ flex: 1, minWidth: 0 }}><b>{n.text}</b>{n.sub && <span className="muted" style={{ display: 'block', fontSize: 12.5 }}>{n.sub}</span>}</span>
              <span className="mono muted" style={{ fontSize: 11.5, whiteSpace: 'nowrap' }}>{n.kind === 'trending' ? 'today' : relTime(new Date(), new Date(n.at))}</span>
            </ItemLink>
          ))}
        </div>
      )}
      <p className="muted" style={{ fontSize: 12 }}>News sources: Sleeper player updates and ESPN headlines. If ESPN can’t be reached, only Sleeper updates show.</p>
    </>
  );
}
