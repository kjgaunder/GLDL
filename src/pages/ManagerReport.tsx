import { liveParams } from '../lib/query';
// One season's lineup calls, week by week (part of the Perfect GM page): lineup efficiency, and every missed swap judged
// Mistake, Questionable or Hindsight. Drafting, trades, waivers and cuts are graded on the page itself.
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAll, usePlayers } from './exploreData';
import { useAfter } from '../lib/hooks';
import { sleeper } from '../lib/sleeper';
import { lineIndex } from '../lib/weekdata';
import { playerName, playerPositions } from '../lib/allData';
import { teamPeopleLabel, type SeasonData } from '../lib/model';
import { seasonLineup, weekLineup, type RSwap, type SeasonLineup } from '../lib/managerReport';
import { statusOn, useNfl } from '../lib/nfl';
import type { Call } from '../lib/decide';
import { VerdictKey, VerdictTag } from '../components/Calls';
import { DataStatus, matchupLink } from '../components/ui';
import { Skeleton } from '../components/kit';
import { margin, whole, num, plural } from '../lib/format';

const SLOT: Record<string, string> = { SUPER_FLEX: 'SUPERFLEX', REC_FLEX: 'WR/TE', WRRB_FLEX: 'WR/RB' };
const ord = (n: number) => `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`;

/** A manager's lineups, one season at a time, week by week: the Perfect GM page's "Season by week". */
export function SeasonLineups({ people }: { people: string[] }) {
  const all = useAll(), players = usePlayers();
  const [sp, setSp] = useSearchParams();
  const set = (k: string, v: string | null) => setSp((p) => { const n = liveParams(p); if (v == null) n.delete(k); else n.set(k, v); return n; }, { replace: true });
  const seasons = (all.data?.seasons ?? []).filter((s) => s.teams.some((t) => t.people.some((p) => people.includes(p))) && Object.values(all.data!.raw[s.season]?.raw ?? {}).some((ms) => ms.some((m) => (m.starters ?? []).length)));
  const season = seasons.some((s) => s.season === sp.get('season')) ? sp.get('season')! : seasons[0]?.season ?? '';
  const sd = seasons.find((s) => s.season === season);
  const raw = all.data?.raw[season]?.raw ?? {};
  const doneWeeks = useMemo(() => (all.data ? [...new Set(all.data.games.filter((g) => g.season === season && g.type === 'regular' && g.final).map((g) => g.weeks[0]))].sort((a, b) => a - b) : []), [all.data, season]);
  const lastW = doneWeeks[doneWeeks.length - 1] ?? 0;
  const upTo = Math.min(Number(sp.get('upto') ?? lastW), lastW);
  const weeks = doneWeeks.filter((w) => w <= upTo);
  const team = sd?.teams.find((t) => t.people.some((p) => people.includes(p)));
  const { lineups, projs } = useSeasonLineups(sd, raw, weeks, players.data);
  if (!all.data || !sd || !team) return all.data ? <div className="card empty">No lineups from Sleeper yet.</div> : <Skeleton rows={4} h={60} />;
  return (
    <>
      <div className="pp-sel" style={{ margin: '0 0 10px' }}><select aria-label="Season" value={season} onChange={(e) => { set('upto', null); set('season', e.target.value); }}>{seasons.map((s) => <option key={s.season} value={s.season}>Season {s.season}</option>)}</select>
        <select aria-label="Weeks" value={upTo} onChange={(e) => set('upto', e.target.value)}>{[...doneWeeks].reverse().map((w) => <option key={w} value={w}>Weeks 1–{w}</option>)}</select></div>
      <DataStatus states={[all, players]} />
      {lineups ? <Lineup L={lineups} rid={team.rosterId} sd={sd} season={season} players={players.data} noProj={(projs.data ?? []).every((d) => !d?.length)} /> : <Skeleton rows={4} h={70} />}
    </>
  );
}

/** Every team's lineup decisions for a season's weeks (the team page shows the same numbers). */
export function useSeasonLineups(sd: SeasonData | undefined, raw: Record<number, import('../lib/sleeper').SMatchup[]>, weeks: number[], players: Record<string, import('../lib/sleeper').SPlayer> | undefined) {
  const season = sd?.season ?? '', nfl = useNfl(season || null);
  const projs = useAfter(useAll(), season, () => Promise.all(weeks.map((w) => sleeper.projections(season, w).then((r) => r.data).catch(() => null))), [season, weeks.join(',')]);
  const lineups = useMemo(() => {
    if (!sd || !players || projs.loading) return null;
    const sc = sd.league.scoring_settings ?? {};
    const idx = (projs.data ?? []).map((d) => (d ? lineIndex(d, sc) : null));
    const posOf = (p: string) => (/^[A-Z]{2,3}$/.test(p) ? ['DEF'] : playerPositions(players, p));
    const slots = sd.league.roster_positions ?? [];
    return new Map(sd.teams.map((t) => [t.rosterId, seasonLineup(weeks.map((w, i) => { const m = raw[w]?.find((x) => x.roster_id === t.rosterId); const I = idx[i]; return m ? weekLineup(w, m, slots, posOf, I && I.size ? (p) => I.get(p)?.pts : null, nfl ? (p) => statusOn(nfl, p, w) : undefined) : null; }))]));
  }, [sd, players, projs.loading, projs.data, weeks.join(','), raw, nfl]); // eslint-disable-line react-hooks/exhaustive-deps
  return { lineups, projs, noProj: (projs.data ?? []).every((d) => !d?.length) };
}

function Lineup({ L, rid, sd, season, players, noProj }: { L: Map<number, SeasonLineup>; rid: number; sd: SeasonData; season: string; players?: Record<string, import('../lib/sleeper').SPlayer>; noProj: boolean }) {
  const [open, setOpen] = useState<Call | null>(null);
  const [sort, setSort] = useState<'lost' | 'gap'>('lost');
  const [n, setN] = useState(3);
  const x = L.get(rid);
  if (!x || !x.weeks.length) return <div className="card empty">No lineups for this team in these weeks.</div>;
  const rank = 1 + [...L.values()].filter((o) => o.eff > x.eff + 1e-9).length;
  const swaps = x.weeks.flatMap((w) => w.swaps);
  const gap = (y: RSwap) => (y.inProj ?? 0) - (y.outProj ?? 0);
  const rs = swaps.filter((s) => s.call !== 'hindsight').sort((a, b) => (sort === 'lost' ? b.gain - a.gain : gap(b) - gap(a)));
  const of = (c: Call) => swaps.filter((s) => s.call === c).sort((a, b) => b.gain - a.gain);
  const name = (p: string) => playerName(players, p);
  const last = (p: string) => name(p).split(' ').slice(-1)[0];
  const proj = (v: number | null) => (v != null ? `, projected ${whole(v)}` : '');
  const row = (s: RSwap) => (
    <li key={`${s.week}${s.out}${s.in}`} className="mrs">
      <p className="mrs-h"><span>{s.mid != null ? <Link to={matchupLink(season, s.week, s.mid)}>Week {s.week}</Link> : `Week ${s.week}`}, {SLOT[s.slot] ?? s.slot}</span><VerdictTag v={s.call} /><b>+{margin(s.gain)}</b></p>
      <p>Started <Link to={`/explore/player/${s.out}`}>{name(s.out)}</Link>: {whole(s.outPts)}<small>{proj(s.outProj)}</small></p>
      <p>Sat <Link to={`/explore/player/${s.in}`}>{name(s.in)}</Link>: {whole(s.inPts)}<small>{proj(s.inProj)}</small></p>
    </li>
  );
  return (
    <>
      <div className="sechead"><h2>Lineup efficiency</h2></div>
      <div className="card mr-eff">
        <div className="mr-big"><b>{num((x.eff * 100))}%</b><span>#{rank} in GLDL</span></div>
        <div className="mr-bar"><i style={{ width: `${x.eff * 100}%` }} /></div>
        <div className="lk-cards" style={{ border: 0, margin: 0 }}><div><b>{whole(x.started)}</b><span>pts started</span></div><div><b>{whole(x.optimal)}</b><span>best possible</span></div></div>
      </div>
      <p className="muted small">Points from the starters picked, out of the best legal lineup each week. {plural(x.weeks.length, 'week')}.</p>
      <h3 className="gm-h">Where points slipped away</h3>
      <div className="card mr-slip">
        {(['mistake', 'questionable', 'hindsight'] as const).map((c) => { const xs = of(c), sum = c === 'hindsight' ? x.hindsight : xs.reduce((t, y) => t + y.gain, 0); return (
          <div key={c}>
            <button className="mr-sliprow" onClick={() => setOpen(open === c ? null : c)} aria-expanded={open === c}><VerdictTag v={c} /><span><b>{whole(sum)} points</b><small>{plural(xs.length, 'swap')}</small></span><i>{open === c ? 'Hide' : 'List'}</i></button>
            {open === c && <div className="mr-list">{xs.length ? xs.slice(0, 20).map((s) => <div key={`${s.week}${s.out}`}>Week {s.week}: {last(s.in)} over {last(s.out)}, +{margin(s.gain)}</div>) : <span className="muted">None.</span>}</div>}
          </div>); })}
      </div>
      <VerdictKey only={['mistake', 'questionable', 'hindsight']} />
      {noProj && <p className="notice small">Sleeper’s projections for these weeks didn’t load, so every missed swap counts as hindsight.</p>}
      <div className="mrs-t"><h3 className="gm-h">Calls worth a second look</h3>{rs.length > 1 && <select aria-label="Sort the calls" value={sort} onChange={(e) => setSort(e.target.value as 'lost' | 'gap')}><option value="lost">Most points lost</option><option value="gap">Biggest projection gap</option></select>}</div>
      {rs.length ? <><ul className="mrs-l">{rs.slice(0, n).map(row)}</ul>{rs.length > n && <button className="chip" onClick={() => setN(rs.length)}>All {rs.length} ›</button>}</> : <div className="card empty">Nothing before kickoff pointed to a better lineup. Every miss was hindsight.</div>}
      <details className="card lk-weeks"><summary><b>Week by week</b></summary>
        <div className="lk-wk head mr"><span>Week</span><span>Started</span><span>Best</span><span title="Points left by mistakes and questionable calls">Avoidable</span><span>Hindsight</span></div>
        {x.weeks.map((w) => <div key={w.week} className="lk-wk mr"><span>{w.week}</span><span>{whole(w.started)}</span><span>{whole(w.optimal)}</span><span>{whole(w.avoidable)}</span><span>{whole(w.hindsight)}</span></div>)}
        <p className="small muted" style={{ margin: '8px 0 0' }}>Avoidable points are the ones left by mistakes and questionable calls.</p>
      </details>
      <LeagueEff L={L} sd={sd} rid={rid} />
    </>
  );
}

function LeagueEff({ L, sd, rid }: { L: Map<number, SeasonLineup>; sd: SeasonData; rid: number }) {
  const rows = [...L.entries()].sort((a, b) => b[1].eff - a[1].eff);
  return (
    <details className="card lk-weeks"><summary><b>League ranks</b></summary>
      {rows.map(([r, x], i) => <div key={r} className={`lk-wk mr2 ${r === rid ? 'me' : ''}`}><span>{ord(i + 1)}</span><span>{teamPeopleLabel(sd.teams.find((t) => t.rosterId === r)!.people)}</span><span>{num((x.eff * 100))}%</span><span>{whole(x.avoidable)} avoidable</span></div>)}
    </details>
  );
}
