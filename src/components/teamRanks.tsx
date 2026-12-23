import { plural } from '../lib/format';
// Team ranks for the Dynasty power views: eight rankings out of the league, from the site's player values
// (RosterAudit-based) and real rosters and picks. Tags come from the Win now and Long term ranks.
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useFinder, startersOf } from '../pages/TradeFinder';
import { needsOf } from '../lib/tradeFinder';
import { MAX_KEEPERS } from '../pages/Keepers';
import { teamPeopleLabel, type Team } from '../lib/model';
import { Skeleton } from './kit';

export const RANKS = [
  ['win', 'Win now', 'Best 11-man lineup by this-season value'],
  ['long', 'Long term', 'Best 20 players by long-term value'],
  ['starters', 'Starters', 'Trade value of the players a lineup really uses'],
  ['depth', 'Depth', 'This-season value of the 8 best players outside the lineup'],
  ['young', 'Young core', 'Long-term value of players 25 and under'],
  ['picks', 'Picks', 'Value of every draft pick owned'],
  ['flex', 'Flex', 'This-season value of the best 4 RB/WR/TE after each position’s starters'],
  ['keepers', 'Keepers', `Trade value of the best ${plural(MAX_KEEPERS, 'player')} (the keeper limit)`],
] as const;
export type RankKey = (typeof RANKS)[number][0];

export function tagFor(win: number, long: number, n: number) {
  if (win <= 2) return ['Title favorite', 'gold'];
  if (win <= Math.ceil(n * 0.4)) return [long <= 3 ? 'Dynasty powerhouse' : 'Contender', 'green'];
  if (long <= 3) return ['Building for later', 'blue'];
  if (win > n * 0.7 && long > n * 0.7) return ['Needs a reset', 'red'];
  return ['In the middle', 'grey'];
}

export function useTeamRanks() {
  const { A, teams, strengths, slots } = useFinder();
  const cur = A.cur;
  const R = useMemo(() => {
    if (!cur || !A.vals) return null;
    const V = A.vals; const n = cur.teams.length;
    const pv = (id: string) => V.get(id.slice(7));
    const sum = (xs: number[], k?: number) => [...xs].sort((a, b) => b - a).slice(0, k ?? xs.length).reduce((a, b) => a + b, 0);
    const raw = cur.teams.map((t) => {
      const list = teams.get(t.rosterId) ?? []; const pl = list.filter((a) => a.kind === 'player');
      const st = startersOf(list, slots);
      const posStart: Record<string, number> = { QB: 2, RB: 2, WR: 3, TE: 1 };
      const flexPool = ['RB', 'WR', 'TE'].flatMap((p) => pl.filter((a) => a.pos === p).sort((a, b) => (b.win ?? 0) - (a.win ?? 0)).slice(posStart[p]));
      const s: Record<RankKey, number> = {
        win: sum(pl.map((a) => pv(a.id)?.win ?? 0), 11),
        long: sum(pl.map((a) => pv(a.id)?.dyn ?? 0), 20),
        starters: sum(pl.filter((a) => st.has(a.id)).map((a) => a.value)),
        depth: sum(pl.filter((a) => !st.has(a.id)).map((a) => a.win ?? 0), 8),
        young: sum(pl.filter((a) => (pv(a.id)?.age ?? 99) <= 25).map((a) => pv(a.id)?.dyn ?? 0)),
        picks: sum(list.filter((a) => a.kind === 'pick').map((a) => a.value)),
        flex: sum(flexPool.map((a) => a.win ?? 0), 4),
        keepers: sum(pl.map((a) => a.value), MAX_KEEPERS),
      };
      return { t, s, needs: needsOf(strengths.get(t.rosterId), n) };
    });
    if (raw.every((r) => r.s.win === 0 && r.s.long === 0)) return null; // no player values: ranks would all tie
    const rank = (k: RankKey, v: number) => raw.filter((r) => r.s[k] > v).length + 1;
    const rows = raw.map((r) => { const rk = Object.fromEntries(RANKS.map(([k]) => [k, rank(k, r.s[k])])) as Record<RankKey, number>; return { ...r, rk, tag: tagFor(rk.win, rk.long, n) }; });
    return { rows: rows.sort((a, b) => a.rk.win + a.rk.long - (b.rk.win + b.rk.long)), n, season: cur.season };
  }, [cur, A.vals, teams, strengths, slots]);
  return { R, loading: A.loading };
}

export function RankTiles({ rk, keys }: { rk: Record<RankKey, number>; keys?: RankKey[] }) {
  return <div className="rk-tiles">{RANKS.filter(([k]) => !keys || keys.includes(k)).map(([k, l, help]) => <div key={k} className={`rk ${rk[k] <= 2 ? 'top' : rk[k] >= 9 ? 'low' : ''}`} title={help}><b>#{rk[k]}</b><span>{l}</span></div>)}</div>;
}

/** One team's league ranks, for its team page. */
export function TeamRanksCard({ t }: { t: Team }) {
  const { R, loading } = useTeamRanks();
  if (!R) return loading ? <Skeleton rows={1} h={120} /> : null;
  const r = R.rows.find((x) => x.t.rosterId === t.rosterId); if (!r) return null;
  return (
    <section>
      <div className="sechead"><h2>League ranks</h2><span className="eyebrow">Out of {R.n} · estimate</span></div>
      <div className="card pad"><span className={`dtag ${r.tag[1]}`}>{r.tag[0]}</span><RankTiles rk={r.rk} />
        <div className="small muted" style={{ marginTop: 8 }}>{r.needs.length ? `Thin at ${r.needs.join(', ')}. ` : ''}From the site’s RosterAudit-based player values and real rosters and picks. <Link to="/teams">All teams ›</Link></div></div>
    </section>
  );
}

/** Every team, ranked by Win now plus Long term. */
const SORTS: [string, string, (rk: Record<RankKey, number>) => number][] = [['overall', 'Overall', (r) => r.win + r.long], ['win', 'Win now', (r) => r.win], ['future', 'Future', (r) => r.long + r.young], ['picks', 'Picks', (r) => r.picks]];

export function DynastyPower() {
  const { R, loading } = useTeamRanks();
  const [sort, setSort] = useState('overall');
  const [tag, setTag] = useState('');
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow">League</div><h1>Dynasty power</h1></div></div>
      {!R ? (loading ? <Skeleton rows={6} /> : <div className="card empty">Dynasty power needs player values, which didn’t load.</div>) : <>
        <p className="small" style={{ marginTop: 0 }}>{R.season} · each team’s rank out of {R.n} on six measures. Tags come from the Win now and Long term ranks. Estimates from the site’s RosterAudit-based values.</p>
        <div className="seg dp-sort" role="group" aria-label="Sort by">{SORTS.map(([k, l]) => <button key={k} className={sort === k ? 'on' : ''} aria-pressed={sort === k} onClick={() => setSort(k)}>{l}</button>)}</div>
        <select className="dp-filter" aria-label="Show teams" value={tag} onChange={(e) => setTag(e.target.value)}><option value="">All teams</option>{[...new Set(R.rows.map((r) => r.tag[0]))].map((x) => <option key={x}>{x}</option>)}</select>
        <div className="dp-list">{R.rows.filter((r) => !tag || r.tag[0] === tag).sort((a, b) => { const f = SORTS.find((x) => x[0] === sort)![2]; return f(a.rk) - f(b.rk); }).map((r) => (
          <Link key={r.t.rosterId} to={`/team/${R.season}/${r.t.rosterId}`} className={`card pad dp-card dp-${r.tag[1]}`}>
            <div className="dp-top"><div><b>{teamPeopleLabel(r.t.people)}</b><span className="muted small">{r.t.teamName}</span></div><em>{r.t.wins}–{r.t.losses}{r.t.ties ? `–${r.t.ties}` : ''}</em></div>
            <span className={`dtag ${r.tag[1]}`}>{r.tag[0]}</span>
            <RankTiles rk={r.rk} keys={['win', 'long', 'picks', 'starters', 'depth', 'young']} />
            <span className="small dp-note">{r.needs.length ? `Thin at ${r.needs.join(', ')}` : 'No thin spots'} ›</span>
          </Link>
        ))}</div>
      </>}
    </>
  );
}
