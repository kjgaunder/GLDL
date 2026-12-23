import { liveParams } from '../lib/query';
// Manager report: how a manager's decisions played out in a season. Lineup decisions (starter efficiency,
// reasonable swaps vs hindsight, closest calls), waiver pickups and draft picks.
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAll, usePlayers } from './exploreData';
import { usePickRows } from './DraftHindsight';
import { useMyPerson } from '../lib/gameday';
import { useAsync } from '../lib/hooks';
import { sleeper } from '../lib/sleeper';
import { lineIndex } from '../lib/weekdata';
import { playerName, playerPositions } from '../lib/allData';
import { teamPeopleLabel, type SeasonData } from '../lib/model';
import { seasonLineup, weekLineup, REASONABLE, type RSwap, type SeasonLineup } from '../lib/managerReport';
import { production } from '../lib/moves';
import { usePageTab } from '../components/nav';
import { DataStatus, matchupLink } from '../components/ui';
import { Skeleton } from '../components/kit';
import { margin, whole, num } from '../lib/format';

const SLOT: Record<string, string> = { SUPER_FLEX: 'SUPERFLEX', REC_FLEX: 'WR/TE', WRRB_FLEX: 'WR/RB' };
const ord = (n: number) => `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`;

export default function ManagerReport() {
  const all = useAll();
  const players = usePlayers();
  const [sp, setSp] = useSearchParams();
  const [me] = useMyPerson();
  const [tab, bar] = usePageTab([{ key: 'lineup', label: 'Lineup decisions' }, { key: 'waivers', label: 'Waivers' }, { key: 'draft', label: 'Drafting' }]);
  const set = (k: string, v: string | null) => setSp((p) => { const n = liveParams(p); if (v == null) n.delete(k); else n.set(k, v); return n; }, { replace: true });
  const seasons = (all.data?.seasons ?? []).filter((s) => Object.values(all.data!.raw[s.season]?.raw ?? {}).some((ms) => ms.some((m) => (m.starters ?? []).length)));
  const season = sp.get('season') ?? seasons[0]?.season ?? '';
  const sd = seasons.find((s) => s.season === season);
  const raw = all.data?.raw[season]?.raw ?? {};
  const doneWeeks = useMemo(() => (all.data ? [...new Set(all.data.games.filter((g) => g.season === season && g.type === 'regular' && g.final).map((g) => g.weeks[0]))].sort((a, b) => a - b) : []), [all.data, season]);
  const lastW = doneWeeks[doneWeeks.length - 1] ?? 0;
  const upTo = Math.min(Number(sp.get('upto') ?? lastW), lastW);
  const weeks = doneWeeks.filter((w) => w <= upTo);
  const team = sd?.teams.find((t) => t.rosterId === Number(sp.get('team'))) ?? sd?.teams.find((t) => me && t.people.includes(me)) ?? sd?.teams[0];
  const { lineups, projs } = useSeasonLineups(sd, raw, weeks, players.data);
  if (!all.data || !sd || !team) return <><Head />{all.data ? <div className="card empty">No lineups from Sleeper yet.</div> : <Skeleton rows={4} h={60} />}</>;
  return (
    <>
      <Head><select aria-label="Season" value={season} onChange={(e) => setSp({ season: e.target.value, tab }, { replace: true })}>{seasons.map((s) => <option key={s.season} value={s.season}>Season {s.season}</option>)}</select>
        {tab === 'lineup' && <select aria-label="Weeks" value={upTo} onChange={(e) => set('upto', e.target.value)}>{[...doneWeeks].reverse().map((w) => <option key={w} value={w}>Weeks 1–{w}</option>)}</select>}</Head>
      <DataStatus states={[all, players]} />
      {bar}
      <label className="ww-team"><span>Team</span><select value={team.rosterId} onChange={(e) => set('team', e.target.value)}>{sd.teams.map((t) => <option key={t.rosterId} value={t.rosterId}>{teamPeopleLabel(t.people)}</option>)}</select></label>
      {tab === 'lineup' && (lineups ? <Lineup L={lineups} rid={team.rosterId} sd={sd} season={season} players={players.data} noProj={(projs.data ?? []).every((d) => !d?.length)} /> : <Skeleton rows={4} h={70} />)}
      {tab === 'waivers' && <Waivers sd={sd} rid={team.rosterId} season={season} />}
      {tab === 'draft' && <Drafting people={team.people} />}
    </>
  );
}

/** Every team's lineup decisions for a season's weeks (the team page shows the same numbers). */
export function useSeasonLineups(sd: SeasonData | undefined, raw: Record<number, import('../lib/sleeper').SMatchup[]>, weeks: number[], players: Record<string, import('../lib/sleeper').SPlayer> | undefined) {
  const season = sd?.season ?? '';
  const projs = useAsync(() => (season && weeks.length ? Promise.all(weeks.map((w) => sleeper.projections(season, w).then((r) => r.data).catch(() => null))) : Promise.resolve([])), [season, weeks.join(',')]);
  const lineups = useMemo(() => {
    if (!sd || !players || projs.loading) return null;
    const sc = sd.league.scoring_settings ?? {};
    const idx = (projs.data ?? []).map((d) => (d ? lineIndex(d, sc) : null));
    const posOf = (p: string) => (/^[A-Z]{2,3}$/.test(p) ? ['DEF'] : playerPositions(players, p));
    const slots = sd.league.roster_positions ?? [];
    return new Map(sd.teams.map((t) => [t.rosterId, seasonLineup(weeks.map((w, i) => { const m = raw[w]?.find((x) => x.roster_id === t.rosterId); const I = idx[i]; return m ? weekLineup(w, m, slots, posOf, I && I.size ? (p) => I.get(p)?.pts : null) : null; }))]));
  }, [sd, players, projs.loading, projs.data, weeks.join(','), raw]); // eslint-disable-line react-hooks/exhaustive-deps
  return { lineups, projs, noProj: (projs.data ?? []).every((d) => !d?.length) };
}

function Head({ children }: { children?: React.ReactNode }) {
  return <div className="pagehead"><div><div className="eyebrow"><Link to="/teams?tab=power">League analytics</Link></div><h1>Manager report</h1></div><div className="pp-sel" style={{ margin: 0 }}>{children}</div></div>;
}

function Lineup({ L, rid, sd, season, players, noProj }: { L: Map<number, SeasonLineup>; rid: number; sd: SeasonData; season: string; players?: Record<string, import('../lib/sleeper').SPlayer>; noProj: boolean }) {
  const [open, setOpen] = useState<'r' | 'h' | null>(null);
  const [sort, setSort] = useState<'lost' | 'gap'>('lost');
  const [n, setN] = useState(3);
  const x = L.get(rid);
  if (!x || !x.weeks.length) return <div className="card empty">No lineups for this team in these weeks.</div>;
  const rank = 1 + [...L.values()].filter((o) => o.eff > x.eff + 1e-9).length;
  const swaps = x.weeks.flatMap((w) => w.swaps);
  const rs = swaps.filter((s) => s.reasonable).sort((a, b) => (sort === 'lost' ? b.gain - a.gain : ((a.outProj ?? 0) - (a.inProj ?? 0)) - ((b.outProj ?? 0) - (b.inProj ?? 0))));
  const hs = swaps.filter((s) => !s.reasonable).sort((a, b) => b.gain - a.gain);
  const name = (p: string) => playerName(players, p);
  const last = (p: string) => name(p).split(' ').slice(-1)[0];
  const swapCard = (s: RSwap) => (
    <div key={`${s.week}${s.out}${s.in}`} className="card mr-swap">
      <div className="mr-swap-h">Week {s.week} · {SLOT[s.slot] ?? s.slot}</div>
      <div className="mr-row head"><span /><span>Player</span><span>Projected</span><span>Actual</span></div>
      <div className="mr-row"><span className="mr-tag st">Started</span><Link to={`/explore/player/${s.out}`}>{name(s.out)}</Link><span>{s.outProj != null ? whole(s.outProj) : '—'}</span><span>{whole(s.outPts)}</span></div>
      <div className="mr-row"><span className="mr-tag bn">Bench</span><Link to={`/explore/player/${s.in}`}>{name(s.in)}</Link><span>{s.inProj != null ? whole(s.inProj) : '—'}</span><span>{whole(s.inPts)}</span></div>
      <div className="mr-call"><b>Starting {last(s.in)} would have added {margin(s.gain)} pts.</b>{s.outProj != null && s.inProj != null && <span>Projection gap at kickoff · {margin(Math.abs(s.inProj - s.outProj))} pts {s.inProj >= s.outProj ? `(${last(s.in)} was projected higher)` : `(${last(s.out)} was projected higher)`}</span>}</div>
      {s.mid != null && <Link to={matchupLink(season, s.week, s.mid)}>Review Week {s.week} ›</Link>}
    </div>
  );
  return (
    <>
      <div className="sechead"><h2>Starter efficiency</h2><Link to="/rules" className="small">How scoring works ›</Link></div>
      <div className="card mr-eff">
        <div className="mr-big"><b>{num((x.eff * 100))}%</b><span>#{rank} in GLDL</span></div>
        <div className="mr-bar"><i style={{ width: `${x.eff * 100}%` }} /></div>
        <div className="lk-cards" style={{ border: 0, margin: 0 }}><div><b>{whole(x.started)}</b><span>pts started</span></div><div><b>{whole(x.optimal)}</b><span>best possible</span></div></div>
      </div>
      <p className="muted small">Efficiency = points from the starters you picked ÷ points from the best legal lineup each week, over {x.weeks.length} week{x.weeks.length === 1 ? '' : 's'} with lineups from Sleeper.</p>
      <h2 className="ww-h">Where points slipped away</h2>
      <div className="card mr-slip">
        <button className="mr-sliprow" onClick={() => setOpen(open === 'r' ? null : 'r')} aria-expanded={open === 'r'}><b className="r">{whole(x.reasonable)} pts</b><span><b>Reasonable swaps</b><small>Bench options projected within {REASONABLE} points of a starter, or higher.</small></span><i>{open === 'r' ? '▲' : '▼'}</i></button>
        {open === 'r' && <div className="mr-list">{rs.length ? rs.map((s) => <div key={`${s.week}${s.out}`}>Wk {s.week}: {last(s.in)} over {last(s.out)} · +{margin(s.gain)}</div>) : <span className="muted">None.</span>}</div>}
        <button className="mr-sliprow" onClick={() => setOpen(open === 'h' ? null : 'h')} aria-expanded={open === 'h'}><b className="h">{whole(x.hindsight)} pts</b><span><b>Hindsight only</b><small>The rest of the gap to the best lineup.</small></span><i>{open === 'h' ? '▲' : '▼'}</i></button>
        {open === 'h' && <div className="mr-list">{hs.length ? hs.slice(0, 20).map((s) => <div key={`${s.week}${s.out}`}>Wk {s.week}: {last(s.in)} over {last(s.out)} · +{margin(s.gain)}</div>) : <span className="muted">None.</span>}</div>}
      </div>
      {noProj && <p className="notice small">Sleeper projections for these weeks didn’t load, so every missed swap counts as hindsight.</p>}
      <div className="sechead"><h2>Closest calls</h2><select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value as 'lost' | 'gap')}><option value="lost">Sort by points lost</option><option value="gap">Sort by projection gap</option></select></div>
      {rs.length ? <>{rs.slice(0, n).map(swapCard)}{rs.length > n && <button className="chip" onClick={() => setN(rs.length)}>All reasonable swaps ({rs.length}) ›</button>}</> : <div className="card empty">No reasonable swaps would have helped. Every miss was hindsight.</div>}
      <details className="card lk-weeks"><summary><b>Week by week</b></summary>
        <div className="lk-wk head mr"><span>Wk</span><span>Started</span><span>Best</span><span>Reas.</span><span>Hind.</span></div>
        {x.weeks.map((w) => <div key={w.week} className="lk-wk mr"><span>{w.week}</span><span>{whole(w.started)}</span><span>{whole(w.optimal)}</span><span>{whole(w.reasonable)}</span><span>{whole(w.hindsight)}</span></div>)}
      </details>
      <LeagueEff L={L} sd={sd} rid={rid} />
    </>
  );
}

function LeagueEff({ L, sd, rid }: { L: Map<number, SeasonLineup>; sd: SeasonData; rid: number }) {
  const rows = [...L.entries()].sort((a, b) => b[1].eff - a[1].eff);
  return (
    <details className="card lk-weeks"><summary><b>League ranks</b></summary>
      {rows.map(([r, x], i) => <div key={r} className={`lk-wk mr2 ${r === rid ? 'me' : ''}`}><span>{ord(i + 1)}</span><span>{teamPeopleLabel(sd.teams.find((t) => t.rosterId === r)!.people)}</span><span>{num((x.eff * 100))}%</span><span>{whole(x.reasonable)} reas.</span></div>)}
    </details>
  );
}

function Waivers({ sd, rid, season }: { sd: SeasonData; rid: number; season: string }) {
  const V = usePickRows();
  const players = usePlayers();
  const m = V.moves.data;
  if (!m) return <Skeleton rows={4} h={50} />;
  const adds = m.events.filter((e) => e.season === season && (e.kind === 'waiver' || e.kind === 'free_agent')).flatMap((e) => e.legs.filter((l) => l.from == null && l.to === rid && l.asset.startsWith('player:')).map((l) => ({ e, pid: l.asset.slice(7) })));
  const rows = adds.map(({ e, pid }) => ({ e, pid, p: production(m.wr, pid, rid, e) })).sort((a, b) => b.p.started - a.p.started);
  const tot = rows.reduce((s, r) => s + r.p.started, 0);
  const league = sd.teams.map((t) => m.events.filter((e) => e.season === season && (e.kind === 'waiver' || e.kind === 'free_agent')).flatMap((e) => e.legs.filter((l) => l.from == null && l.to === t.rosterId && l.asset.startsWith('player:')).map((l) => production(m.wr, l.asset.slice(7), t.rosterId, e).started)).reduce((s, x) => s + x, 0)).sort((a, b) => b - a);
  const rank = 1 + league.filter((x) => x > tot + 1e-9).length;
  return (
    <>
      <div className="lk-cards"><div><span>Pickups</span><b>{rows.length}</b></div><div><span>Pts started</span><b>{whole(tot)}</b></div><div><span>League rank</span><b>#{rank}</b></div></div>
      <p className="muted small">Points the players you added scored in your starting lineup while you had them ({season}). Waiver claims and free-agent adds from Sleeper.</p>
      {rows[0] && rows[0].p.started > 0 && <div className="card pad mr-best"><span className="eyebrow">Best pickup</span><b><Link to={`/explore/player/${rows[0].pid}`}>{playerName(players.data, rows[0].pid)}</Link></b><span>{whole(rows[0].p.started)} pts started in {rows[0].p.startedWeeks} week{rows[0].p.startedWeeks === 1 ? '' : 's'}</span></div>}
      <div className="card mr-tbl">
        <div className="mr-row head w"><span>Player</span><span>Type</span><span>Started</span><span>Pts</span></div>
        {rows.map((r) => <div key={r.e.id + r.pid} className="mr-row w"><Link to={`/explore/player/${r.pid}`}>{playerName(players.data, r.pid)} <small className="muted">{playerPositions(players.data, r.pid)[0] ?? ''}</small></Link><span className="small">{r.e.kind === 'waiver' ? 'Waiver' : 'Free agent'}</span><span>{r.p.startedWeeks} wk</span><span>{whole(r.p.started)}</span></div>)}
        {!rows.length && <div className="empty">No pickups this season.</div>}
      </div>
    </>
  );
}

function Drafting({ people }: { people: string[] }) {
  const V = usePickRows();
  const players = usePlayers();
  const mine = V.rows.filter((r) => r.people.some((p) => people.includes(p)));
  if (!V.moves.data) return <Skeleton rows={4} h={50} />;
  if (!mine.length) return <div className="card empty">No draft picks recorded for this manager.</div>;
  const counted = mine.reduce((s, r) => s + r.counted, 0);
  const beat = mine.filter((r) => r.value > 0 && r.over > 5).length;
  const rated = mine.filter((r) => r.value > 0); const best = [...(rated.length ? rated : mine)].sort((a, b) => b.over - a.over)[0], worst = [...(rated.length ? rated : mine)].sort((a, b) => a.over - b.over)[0];
  return (
    <>
      <div className="lk-cards"><div><span>Picks</span><b>{mine.length}</b></div><div><span>Beat their slot</span><b>{beat}</b></div><div><span>Pts started</span><b>{whole(counted)}</b></div></div>
      <div className="grid g2e">
        <div className="card pad mr-best"><span className="eyebrow">Best pick vs slot</span><b><Link to={`/explore/player/${best.pid}`}>{playerName(players.data, best.pid)}</Link></b><span>{best.season} {best.round}.{String(best.slot).padStart(2, '0')} · {best.value > 0 ? `${best.over >= 0 ? '+' : ''}${Math.round(best.over)} value vs slot` : 'no rating'}</span></div>
        <div className="card pad mr-best"><span className="eyebrow">Toughest pick</span><b><Link to={`/explore/player/${worst.pid}`}>{playerName(players.data, worst.pid)}</Link></b><span>{worst.season} {worst.round}.{String(worst.slot).padStart(2, '0')} · {worst.value > 0 ? `${Math.round(worst.over)} value vs slot` : 'no rating'}</span></div>
      </div>
      <div className="card mr-tbl">
        <div className="mr-row head w"><span>Player</span><span>Pick</span><span>vs slot</span><span>Pts</span></div>
        {[...mine].sort((a, b) => b.season.localeCompare(a.season) || a.pickNo - b.pickNo).map((r) => <div key={r.e.id} className="mr-row w"><Link to={`/explore/player/${r.pid}`}>{playerName(players.data, r.pid)}</Link><span className="small">{r.season} {r.round}.{String(r.slot).padStart(2, '0')}</span><span className={r.value > 0 ? (r.over > 5 ? 'up' : r.over < -5 ? 'down' : '') : ''}>{r.value > 0 ? `${r.over >= 0 ? '+' : ''}${Math.round(r.over)}` : '—'}</span><span>{whole(r.counted)}</span></div>)}
      </div>
      <p className="muted small">Values: the site’s RosterAudit-based ratings; — means no rating. vs slot: today’s value minus what GLDL picks around that slot are usually worth. Pts: points he scored in this manager’s starting lineup. Full classes under <Link to="/draft?tab=history&part=classes">Draft classes</Link>.</p>
    </>
  );
}

