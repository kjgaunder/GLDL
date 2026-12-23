import { plural } from '../lib/format';
// Team ranks for the Dynasty power views: eight rankings out of the league, from the site's player values
// (RosterAudit-based) and real rosters and picks. Each team's direction comes from lib/direction, the site's one rule.
import { Fragment, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useFinder, startersOf } from '../pages/TradeFinder';
import { needsOf } from '../lib/tradeFinder';
import { MAX_KEEPERS } from '../pages/Keepers';
import { shortTeam, type Team } from '../lib/model';
import { useMyPerson } from '../lib/gameday';
import { Skeleton, TeamBadge } from './kit';
import { direction } from '../lib/direction';
import { cap } from '../lib/pronoun';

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
      const best = pl.filter((a) => a.pos !== 'K' && a.pos !== 'DEF').sort((a, b) => (b.win ?? 0) - (a.win ?? 0)).slice(0, 9).map((a) => pv(a.id)?.age).filter((x): x is number => x != null);
      return { t, s, age: best.length >= 6 ? best.reduce((a, b) => a + b, 0) / best.length : null, needs: needsOf(strengths.get(t.rosterId), n) };
    });
    if (raw.every((r) => r.s.win === 0 && r.s.long === 0)) return null; // no player values: ranks would all tie
    const rank = (k: RankKey, v: number) => raw.filter((r) => r.s[k] > v).length + 1;
    const rows = raw.map((r) => { const rk = Object.fromEntries(RANKS.map(([k]) => [k, rank(k, r.s[k])])) as Record<RankKey, number>; return { ...r, rk, dir: direction({ n, win: rk.win, long: rk.long, picks: rk.picks, young: rk.young, coreAge: r.age }) }; });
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
      <RankTiles rk={r.rk} />
      <p className="small muted">{r.needs.length ? `Thin at ${r.needs.join(' and ')}. ` : ''}Out of {R.n}, from the site’s RosterAudit-based player values and real rosters and picks. <Link to="/teams">Every team</Link></p>
    </section>
  );
}

/** Every team on one screen (Dec 23, 2026: this was ten tall cards): six ranks each, shaded best to worst. Tap a
 *  heading to sort by it, or a team for its thin spots and what you can do about them. */
const COLS: [RankKey, string][] = [['win', 'Now'], ['long', 'Long'], ['starters', 'Start'], ['depth', 'Depth'], ['young', 'Young'], ['picks', 'Picks']];
const shade = (r: number, n: number) => { const x = (r - 1) / Math.max(1, n - 1); return x <= 0.5 ? `color-mix(in srgb, var(--ok) ${Math.round((0.5 - x) * 76)}%, transparent)` : `color-mix(in srgb, var(--red) ${Math.round((x - 0.5) * 66)}%, transparent)`; };
export function DynastyPower() {
  const { R, loading } = useTeamRanks(), [me] = useMyPerson();
  const [sort, setSort] = useState<RankKey | 'all'>('all'), [open, setOpen] = useState<number | null>(null);
  const by = (rk: Record<RankKey, number>) => (sort === 'all' ? rk.win + rk.long : rk[sort]);
  return (
    <>
      <div className="pagehead"><div><h1>Dynasty power</h1></div></div>
      {!R ? (loading ? <Skeleton rows={6} /> : <div className="card empty">Dynasty power needs player values, which didn’t load.</div>) : <>
        <table className="evt card">
          <caption className="sr-only">Each team’s rank out of {R.n} on six measures</caption>
          <thead><tr><th scope="col"><button type="button" className={sort === 'all' ? 'on' : ''} onClick={() => setSort('all')}>{sort === 'all' ? 'Best now and later' : 'All teams'}</button></th>{COLS.map(([k, l]) => { const full = RANKS.find((x) => x[0] === k)!; return <th key={k} scope="col" aria-sort={sort === k ? 'ascending' : undefined}><button type="button" className={sort === k ? 'on' : ''} title={full[2]} aria-label={`Sort by ${full[1]}`} onClick={() => setSort(k)}>{l}</button></th>; })}</tr></thead>
          <tbody>{[...R.rows].sort((a, b) => by(a.rk) - by(b.rk) || a.rk.win + a.rk.long - (b.rk.win + b.rk.long)).map((r) => { const id = r.t.rosterId, on = open === id, mine = !!me && r.t.people.includes(me); return (
            <Fragment key={id}>
              <tr className={on ? 'on' : ''} data-me={mine || undefined} onClick={() => setOpen(on ? null : id)}>
                <th scope="row"><button type="button" aria-expanded={on}><TeamBadge people={r.t.people} size="sm" /><span><b>{shortTeam(r.t.people)}</b><small className={`dt-${r.dir.cls}`}>{r.dir.label}</small></span></button></th>
                {COLS.map(([k]) => <td key={k} style={{ background: shade(r.rk[k], R.n) }}>{r.rk[k]}</td>)}
              </tr>
              {on && <tr className="evt-x"><td colSpan={7}>
                <p><b>{r.t.teamName}</b>, {r.t.wins}–{r.t.losses}{r.t.ties ? `–${r.t.ties}` : ''}. {cap(r.dir.why)}{r.needs.length ? ` Thin at ${r.needs.join(' and ')}.` : ' No thin spots.'}</p>
                <div><Link className="btn" to={`/team/${R.season}/${id}`}>Open the team</Link>{mine ? <Link className="btn ghost" to={`/trade-center?team=${id}`}>Find a trade</Link> : <Link className="btn ghost" to={`/trade-center?tab=calc&lab-teams=${encodeURIComponent(`${R.rows.find((x) => me && x.t.people.includes(me))?.t.rosterId ?? id},${id}`)}`}>Try a trade</Link>}</div>
              </td></tr>}
            </Fragment>
          ); })}</tbody>
        </table>
        <p className="small muted">Ranks out of {R.n}: this season, long term, starters, depth, players 25 and under, and draft picks. Estimates from the site’s RosterAudit-based values with real rosters and picks.</p>
      </>}
    </>
  );
}
