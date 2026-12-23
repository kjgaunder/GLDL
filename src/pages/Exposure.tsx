import { liveParams } from '../lib/query';
// NFL team exposure: which NFL teams a lineup's points depend on (projected before kickoff, real points
// after), the NFL teams two opponents share, and the league-wide picture.
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useLeague } from '../lib/context';
import { useAll, usePlayers } from './exploreData';
import { useMyPerson } from '../lib/gameday';
import { arrived, settled, useAfter } from '../lib/hooks';
import { sleeper, type SMatchup } from '../lib/sleeper';
import { lineIndex } from '../lib/weekdata';
import { playerName, playerPositions } from '../lib/allData';
import { teamPeopleLabel, type SeasonData, shortLabel } from '../lib/model';
import { defenseClashes, exposure, sharedNotes, type ExpPlayer } from '../lib/exposure';
import { usePageTab, useParamKey, useResetParams } from '../components/nav';
import { DataStatus, matchupLink } from '../components/ui';
import { Skeleton } from '../components/kit';
import { whole } from '../lib/format';

const NFL_NAME: Record<string, string> = { ARI: 'Arizona', ATL: 'Atlanta', BAL: 'Baltimore', BUF: 'Buffalo', CAR: 'Carolina', CHI: 'Chicago', CIN: 'Cincinnati', CLE: 'Cleveland', DAL: 'Dallas', DEN: 'Denver', DET: 'Detroit', GB: 'Green Bay', HOU: 'Houston', IND: 'Indianapolis', JAX: 'Jacksonville', KC: 'Kansas City', LAC: 'LA Chargers', LAR: 'LA Rams', LV: 'Las Vegas', MIA: 'Miami', MIN: 'Minnesota', NE: 'New England', NO: 'New Orleans', NYG: 'NY Giants', NYJ: 'NY Jets', PHI: 'Philadelphia', PIT: 'Pittsburgh', SEA: 'Seattle', SF: 'San Francisco', TB: 'Tampa Bay', TEN: 'Tennessee', WAS: 'Washington' };
const full = (t: string) => NFL_NAME[t] ?? t;

export default function Exposure() {
  const { current, games, week: curWeek } = useLeague();
  const all = useAll();
  const players = usePlayers();
  const [sp, setSp] = useSearchParams();
  // own filter names on Team analytics, which hosts several pages (season and team stay shared)
  const K = useParamKey(); const reset = useResetParams(K);
  const [me] = useMyPerson();
  const [tab, bar] = usePageTab([{ key: 'mine', label: 'My lineup' }, { key: 'opp', label: 'Opponent' }, { key: 'league', label: 'League' }]);
  const set = (k: string, v: string | null) => setSp((p) => { const n = liveParams(p); if (v == null) n.delete(K(k)); else n.set(K(k), v); return n; }, { replace: true });
  const cur = current.data;
  const seasons: SeasonData[] = [...(cur ? [cur] : []), ...(all.data?.seasons ?? []).filter((s) => s.season !== cur?.season)];
  const season = sp.get(K('season')) ?? cur?.season ?? '';
  const sd = seasons.find((s) => s.season === season);
  const isCur = season === cur?.season;
  const raw: Record<number, SMatchup[]> = (isCur ? games.data?.raw : all.data?.raw[season]?.raw) ?? {};
  const weeks = Object.keys(raw).map(Number).filter((w) => raw[w]?.some((m) => (m.starters ?? []).length)).sort((a, b) => a - b);
  const wk = Number(sp.get(K('week')) ?? (isCur ? Math.min(curWeek, weeks[weeks.length - 1] ?? curWeek) : weeks[weeks.length - 1] ?? 1));
  const scope = sp.get(K('scope')) === 'roster' ? 'roster' : 'starters';
  const ms = raw[wk] ?? [];
  const lineFor = useWeekLines(sd, wk, isCur, curWeek, players.data);
  if (!sd || !lineFor || !arrived(isCur ? games : all)) return <><Head /><Skeleton rows={4} h={60} /></>;
  const myM = ms.find((m) => m.roster_id === Number(sp.get(K('team')))) ?? ms.find((m) => sd.teams.find((t) => t.rosterId === m.roster_id && me && t.people.includes(me))) ?? ms[0];
  const oppM = myM && myM.matchup_id != null ? ms.find((m) => m.matchup_id === myM.matchup_id && m.roster_id !== myM.roster_id) : undefined;
  const nm = (rid: number) => teamPeopleLabel(sd.teams.find((t) => t.rosterId === rid)?.people ?? []);
  const lineup = (m?: SMatchup) => (m ? (scope === 'roster' ? m.players ?? [] : (m.starters ?? []).filter((p) => p && p !== '0')).map((p) => lineFor.mk(m, p)) : []);
  return (
    <>
      <Head />
      <DataStatus states={[current, all, players]} />
      {bar}
      <div className="pp-sel">
        <select aria-label="Season" value={season} onChange={(e) => reset({ season: e.target.value, tab, week: null, team: null, scope: null })}>{seasons.map((s) => <option key={s.season} value={s.season}>Season {s.season}</option>)}</select>
        <select aria-label="Week" value={wk} onChange={(e) => set('week', e.target.value)}>{weeks.map((w) => <option key={w} value={w}>Week {w}</option>)}</select>
      </div>
      {tab !== 'league' && <div className="pp-sel">
        <select aria-label="Team" value={myM?.roster_id ?? ''} onChange={(e) => set('team', e.target.value)}>{sd.teams.map((t) => <option key={t.rosterId} value={t.rosterId}>{teamPeopleLabel(t.people)}</option>)}</select>
        <select aria-label="Players" value={scope} onChange={(e) => set('scope', e.target.value === 'roster' ? 'roster' : null)}><option value="starters">Starters</option><option value="roster">Whole roster</option></select>
      </div>}
      {!myM ? <div className="card empty">No lineups from Sleeper for Week {wk}.</div>
        : tab === 'league' ? <League ms={ms} lineup={lineup} nm={nm} />
        : <Side mine={lineup(tab === 'opp' ? oppM : myM)} theirs={lineup(tab === 'opp' ? myM : oppM)} who={tab === 'opp' ? (oppM ? nm(oppM.roster_id) : '') : nm(myM.roster_id)} other={tab === 'opp' ? nm(myM.roster_id) : oppM ? nm(oppM.roster_id) : ''} self={tab === 'mine'} players={players.data} oppOf={lineFor.oppOf} link={myM.matchup_id != null ? matchupLink(season, wk, myM.matchup_id) : null} noProj={lineFor.noProj} />}
    </>
  );
}

/** One week's lineup players with their NFL team and points (actual once their game starts, projected before),
 *  for the exposure views here and on the team page. */
export function useWeekLines(sd: SeasonData | undefined, wk: number, isCur: boolean, curWeek: number, players: Record<string, import('../lib/sleeper').SPlayer> | undefined) {
  const season = sd?.season ?? '';
  const up = useAll(), stats = useAfter(up, season, () => (wk ? sleeper.weekStats(season, wk).then((r) => r.data).catch(() => []) : Promise.resolve([])), [season, wk]);
  const proj = useAfter(up, season, () => (wk ? sleeper.projections(season, wk).then((r) => r.data).catch(() => []) : Promise.resolve([])), [season, wk]);
  const sched = useAfter(up, season, () => sleeper.schedule(season).then((r) => r.data).catch(() => []), [season]), ready = [stats, proj, sched].every(settled);
  return useMemo(() => {
    if (!sd || !ready) return null;
    const sc = sd.league.scoring_settings ?? {};
    const S = lineIndex(stats.data ?? [], sc), P = lineIndex(proj.data ?? [], sc);
    const status = new Map<string, string>(); const opp = new Map<string, string>();
    for (const g of sched.data ?? []) if (g.week === wk) { status.set(g.home, g.status); status.set(g.away, g.status); opp.set(g.home, g.away); opp.set(g.away, g.home); }
    const done = isCur ? wk < curWeek : true;
    const mk = (m: SMatchup, pid: string): ExpPlayer => {
      const isDef = /^[A-Z]{2,3}$/.test(pid);
      const nfl = (S.get(pid)?.line.team ?? P.get(pid)?.line.team ?? (isDef ? pid : players?.[pid]?.team) ?? '') as string;
      const started = done || ['in_game', 'complete'].includes(status.get(nfl) ?? '');
      const actual = m.players_points?.[pid];
      const pts = started ? actual ?? S.get(pid)?.pts ?? 0 : P.get(pid)?.pts;
      return { pid, pos: isDef ? 'DEF' : playerPositions(players, pid)[0] ?? '', nfl, pts: pts ?? 0, actual: started, missing: pts == null };
    };
    return { mk, oppOf: (t: string) => opp.get(t) ?? null, noProj: !(proj.data ?? []).length, loading: stats.loading || proj.loading };
  }, [sd, stats.data, stats.loading, proj.data, proj.loading, sched.data, wk, isCur, curWeek, players]);
}

function Head() { return <div className="pagehead"><div><div className="eyebrow"><Link to="/scores">League analytics</Link></div><h1>NFL team exposure</h1></div></div>; }

function Side({ mine, theirs, who, other, self, players, oppOf, link }: { mine: ExpPlayer[]; theirs: ExpPlayer[]; who: string; other: string; self: boolean; players?: Record<string, import('../lib/sleeper').SPlayer>; oppOf: (t: string) => string | null; link: string | null; noProj: boolean }) {
  const [allT, setAllT] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const E = exposure(mine);
  if (!mine.length) return <div className="card empty">No lineup for this side.</div>;
  const anyProj = mine.some((p) => !p.actual), anyAct = mine.some((p) => p.actual);
  const top = allT ? E.teams : E.teams.slice(0, 3);
  const rest = E.teams.slice(3);
  const restPts = rest.reduce((s, t) => s + t.pts, 0);
  const max = Math.max(E.total, 1);
  const short = (pid: string) => playerName(players, pid).split(' ').slice(-1)[0];
  const shared = theirs.length ? sharedNotes(mine, theirs, short) : [];
  const clash = theirs.length ? defenseClashes(mine, theirs, oppOf) : [];
  const first = (s: string) => shortLabel(s);
  const sel = open ?? E.teams[0]?.nfl;
  const selT = E.teams.find((t) => t.nfl === sel);
  return (
    <>
      <h2 className="ww-h">{self ? 'Where your points come from' : `Where ${first(who)}’s points come from`}</h2>
      <p className="muted small">{anyProj && anyAct ? 'Projected points for players yet to play, real points for the rest' : anyProj ? 'Share of projected points' : 'Share of points scored'} · {whole(E.total)} total{mine.some((p) => p.missing) ? ` · ${mine.filter((p) => p.missing).length} player${mine.filter((p) => p.missing).length === 1 ? '' : 's'} without a projection left out` : ''}</p>
      <div className="card ex-bars">
        {top.map((t, i) => <button key={t.nfl} className={`ex-row ${sel === t.nfl ? 'on' : ''}`} onClick={() => setOpen(t.nfl)}><b>{full(t.nfl)}</b><span className="ex-bar"><i className={i === 0 ? 'top' : ''} style={{ width: `${(t.pts / max) * 100}%` }} /></span><em>{whole(t.pts)}</em><small>{Math.round(t.share * 100)}%</small></button>)}
        {!allT && rest.length > 0 && <div className="ex-row other"><b>Other teams</b><span className="ex-bar"><i style={{ width: `${(restPts / max) * 100}%` }} /></span><em>{whole(restPts)}</em><small>{Math.round((restPts / (E.total || 1)) * 100)}%</small></div>}
        {E.teams.length > 3 && <button className="lk-note linkbtn ex-all" onClick={() => setAllT(!allT)}>{allT ? 'Show top 3 ›' : `Show all ${E.teams.length} NFL teams ›`}</button>}
      </div>
      {selT && <div className="card ex-team">
        <div className="ex-team-h"><b>{full(selT.nfl)} · {selT.players.length} {selT.players.length === 1 ? 'player' : 'players'}</b></div>
        {selT.players.map((p) => <div key={p.pid} className="ex-pl"><Link to={/^[A-Z]{2,3}$/.test(p.pid) ? '#' : `/explore/player/${p.pid}`}>{playerName(players, p.pid)}</Link><span>{p.pos}</span><b>{p.missing ? '—' : whole(p.pts)}{!p.actual && !p.missing && <small> proj.</small>}</b></div>)}
      </div>}
      {theirs.length > 0 && <>
        <h2 className="ww-h">Across the matchup</h2>
        {shared.length || clash.length ? <div className="card ex-shared">
          {shared.flatMap((s) => s.theirs.map((p) => <div key={p.pid} className="ex-sh-row"><b>{first(other)} starts {playerName(players, p.pid)}</b><span> · {p.pos} · {p.nfl}</span></div>))}
          <div className="lk-note">{[...shared.filter((s) => !s.generic).map((s) => s.note), ...clash].join(' ')}{shared.some((s) => s.generic) && ` ${shared.filter((s) => !s.generic).length || clash.length ? 'Also in both lineups' : 'Both lineups start players from'}: ${shared.filter((s) => s.generic).map((s) => s.nfl).join(', ')}.`}</div>
        </div> : <div className="card empty">No NFL teams in common with {other}.</div>}
      </>}
      <div className="ex-links">{link && <Link to={link}>Compare scoring plays ›</Link>}<Link to="/free-agents">Check bye weeks ›</Link></div>
    </>
  );
}

function League({ ms, lineup, nm }: { ms: SMatchup[]; lineup: (m?: SMatchup) => ExpPlayer[]; nm: (rid: number) => string }) {
  const everyone = ms.flatMap((m) => lineup(m).map((p) => ({ ...p, rid: m.roster_id })));
  const E = exposure(everyone);
  const heavy = ms.map((m) => { const e = exposure(lineup(m)); return { rid: m.roster_id, t: e.teams[0], total: e.total }; }).filter((x) => x.t).sort((a, b) => b.t.share - a.t.share);
  const max = Math.max(...E.teams.map((t) => t.pts), 1);
  return (
    <>
      <h2 className="ww-h">GLDL’s NFL teams this week</h2>
      <div className="card ex-bars">{E.teams.slice(0, 10).map((t, i) => <div key={t.nfl} className="ex-row"><b>{full(t.nfl)}</b><span className="ex-bar"><i className={i === 0 ? 'top' : ''} style={{ width: `${(t.pts / max) * 100}%` }} /></span><em>{whole(t.pts)}</em><small>{new Set(everyone.filter((p) => p.nfl === t.nfl).map((p) => p.rid)).size} tm</small></div>)}</div>
      <p className="muted small">Points from every GLDL lineup, grouped by NFL team; “tm” = how many GLDL teams start someone from that team.</p>
      <h2 className="ww-h">Most riding on one team</h2>
      <div className="card mr-tbl">{heavy.map((x) => <div key={x.rid} className="mr-row w"><span>{nm(x.rid)}</span><span className="small">{full(x.t.nfl)}</span><span>{Math.round(x.t.share * 100)}%</span><span>{whole(x.t.pts)}</span></div>)}</div>
    </>
  );
}
