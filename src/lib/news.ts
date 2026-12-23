// Player news that matters to GLDL rosters, shared by the News page, the strip on Home and the Your team box. Kept apart
// from the News page so Home doesn't have to load the player-value model to show it.
import { useMemo } from 'react';
import { useLeague } from './context';
import { arrived, useAsync } from './hooks';
import { sleeper, type SPlayer } from './sleeper';
import { usePlayers } from '../pages/exploreData';
import { playerName, playerPositions } from './allData';
import { factLine } from './newsImpact';
import { teamPeopleLabel, type SeasonData } from './model';

export interface NewsItem { id: string; at: number; kind: 'injury' | 'news' | 'headline' | 'trending'; text: string; sub?: string; desc?: string; pid?: string; href?: string; team?: string; external?: boolean }

export function rosterIndex(cur?: SeasonData) {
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
    if (!P || !cur) return [] as NewsItem[]; // nobody is "available" until the rosters are in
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
  return { items, states: [players, espn, trend], loading: ![current, players, espn, trend].every(arrived) };
}
