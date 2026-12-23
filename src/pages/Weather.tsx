// Game Day Weather: forecast at kickoff for every NFL game, with the GLDL starters playing in it.
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLeague } from '../lib/context';
import { useAfter } from '../lib/hooks';
import { sleeper } from '../lib/sleeper';
import { useMyPerson } from '../lib/gameday';
import { usePlayers } from './exploreData';
import { playerName } from '../lib/allData';
import { forecasts, flagOf, gameKey, isIndoor, kickoffs, STADIUMS, wxLine, type Kick, type Wx } from '../lib/weather';
import { LEAGUE_TZ } from '../data/league';
import { Skeleton } from '../components/kit';

const when = (k: Kick) => (!k.when ? 'Time not set' : k.source === 'sleeper' ? `${new Date(k.when).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: LEAGUE_TZ })} · time unknown` : new Date(k.when).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', minute: '2-digit', timeZone: LEAGUE_TZ }).replace(':00', '') + ' ET');
const ICON: Record<string, string> = { 'High wind': '🌬️', Snow: '❄️', Rain: '🌧️', Freezing: '🥶', Clear: '☀️', Indoors: '🏟️' };

export default function Weather() {
  const { current, games, week: curWeek } = useLeague();
  const cur = current.data;
  const season = cur?.season ?? '';
  const [pickWeek, setWeek] = useState<number | null>(null), week = pickWeek ?? Math.min(Math.max(curWeek || 1, 1), 18); // this week until one is picked, also when the page opens before the league has loaded
  const [mine, setMine] = useState(true);
  const [me] = useMyPerson();
  const players = usePlayers();
  const sched = useAfter(current, season, () => sleeper.schedule(season).then((r) => r.data).catch(() => []), [season]);
  const data = useAfter(sched, sched.data, async () => {
    const ks = await kickoffs(season, week, sched.data ?? []);
    return { ks, wx: await forecasts(ks) };
  }, [season, week, sched.data?.length]);
  const myRid = cur?.teams.find((t) => me && t.people.includes(me))?.rosterId;
  const raw = games.data?.raw[week];
  // starters by NFL team for this week: mine, or every GLDL starter
  const starters = useMemo(() => {
    const m = new Map<string, { pid: string; pos: string; rid: number }[]>();
    for (const x of raw ?? []) { if (mine && myRid != null && x.roster_id !== myRid) continue;
      for (const pid of x.starters ?? []) { if (!pid || pid === '0') continue; const p = players.data?.[pid]; const team = p?.team ?? (/^[A-Z]{2,3}$/.test(pid) ? pid : undefined); if (!team) continue;
        const l = m.get(team) ?? []; l.push({ pid, pos: p?.position ?? 'DEF', rid: x.roster_id }); m.set(team, l); } }
    return m;
  }, [raw, mine, myRid, players.data]);
  const showMine = mine && myRid != null;
  if (!cur) return <Skeleton rows={4} />;
  const rows = (data.data?.ks ?? []).map((k) => { const w = data.data!.wx.get(gameKey(k)); const ind = isIndoor(k); const f = flagOf(w, ind); const st = [...(starters.get(k.home) ?? []), ...(starters.get(k.away) ?? [])]; return { k, w, ind, ...f, st }; });
  const list = (showMine || mine ? rows.filter((r) => r.st.length) : rows).sort((a, b) => b.score - a.score);
  const head = list.find((r) => !r.ind && r.w);
  const espnOk = data.data?.ks.some((k) => k.source === 'espn');
  const src = data.data && [...data.data.wx.values()].some((w) => w.source === 'nws') ? 'Open-Meteo and the National Weather Service' : 'Open-Meteo';
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow">League</div><h1>Game day weather</h1></div></div>
      <div className="wx-ctl">
        <select aria-label="Week" value={week} onChange={(e) => setWeek(Number(e.target.value))}>{Array.from({ length: 18 }, (_, i) => <option key={i} value={i + 1}>Week {i + 1}</option>)}</select>
        <div className="seg" role="group" aria-label="Games shown"><button className={mine ? 'on' : ''} aria-pressed={mine} onClick={() => setMine(true)}>{myRid != null ? 'My lineup' : 'GLDL starters'}</button><button className={!mine ? 'on' : ''} aria-pressed={!mine} onClick={() => setMine(false)}>All games</button></div>
      </div>
      {mine && myRid == null && <p className="small muted">Pick your name on the Home page to see only your lineup; showing every GLDL starter.</p>}
      {data.loading && !data.data ? <Skeleton rows={4} /> : !rows.length ? <div className="card empty">No NFL games found for Week {week}.</div> : <>
        {head && head.w && <section className={`wx-hero wx-${(head.flag ?? 'Clear').replace(' ', '-').toLowerCase()}`}>
          <div className="wx-top"><span className="wx-flag">{head.flag}</span><span>{when(head.k)}</span></div>
          <h2>{head.k.away} at {head.k.home}</h2>
          <div className="wx-city">{head.k.city ?? STADIUMS[head.k.home]?.city}</div>
          <div className="wx-main"><span className="wx-ic" aria-hidden="true">{ICON[head.flag ?? 'Clear']}</span><b>{Math.round(head.w.temp)}°F</b>
            <ul><li>Wind {Math.round(head.w.wind)} mph</li><li>Gusts {Math.round(head.w.gust)} mph</li><li>{wxLine(head.w).sky || 'Precip'} {Math.round(head.w.precip)}%</li></ul></div>
          {head.k.source === 'espn' && head.k.when && new Date(head.k.when).getTime() - 90 * 60_000 > Date.now() && <div className="wx-recheck">⏱ Recheck at {new Date(new Date(head.k.when).getTime() - 90 * 60_000).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: LEAGUE_TZ })} ET, about 90 minutes before kickoff, when inactive lists and newer forecasts are out.</div>}
          {head.st.length > 0 && <div className="wx-st"><b>{head.st.length} starter{head.st.length > 1 ? 's' : ''} affected</b>{head.st.map((s) => <div key={s.pid}><span className="pos-chip">{s.pos}</span><Link to={`/explore/player/${s.pid}`}>{playerName(players.data, s.pid)}</Link></div>)}</div>}
        </section>}
        {head && head.w && <Tip w={head.w} st={head.st} />}
        <div className="sechead"><h2>{head ? 'Other games' : 'Games'}</h2><span className="eyebrow">Kickoff conditions</span></div>
        <div className="wx-list">{list.filter((r) => r !== head).map((r) => (
          <div key={gameKey(r.k)} className="card wx-row">
            <span className="wx-ic sm" aria-hidden="true">{r.ind || r.w ? ICON[r.flag ?? 'Clear'] ?? '·' : '–'}</span>
            <div><b>{r.k.away} at {r.k.home}</b><div className="small muted">{when(r.k)}</div>{r.st.length > 0 && <div className="small">{r.st.map((s) => `${s.pos} ${playerName(players.data, s.pid)}`).join(' · ')}</div>}</div>
            <div className="wx-r">{r.ind ? <><b>Indoors</b><span>{STADIUMS[r.k.home]?.roof === 'retractable' ? 'Retractable roof' : 'Fixed roof'}</span></> : r.w ? <><b>{Math.round(r.w.temp)}°F · {Math.round(r.w.wind)} mph</b><span>{r.flag === 'Clear' ? (wxLine(r.w).sky || 'Clear') : r.flag} {r.w.precip >= 20 ? `${Math.round(r.w.precip)}%` : ''}</span></> : <span className="muted small">No forecast yet</span>}</div>
          </div>
        ))}{!list.length && <div className="card empty">None of {myRid != null && mine ? 'your' : 'the GLDL'} starters play this week, or lineups aren’t set yet.</div>}</div>
        <p className="small muted">Forecasts: {src}, for the three hours from kickoff; they change, so check again close to game time. Kickoff times and venues: {espnOk ? 'ESPN’s public schedule' : 'Sleeper’s game dates (ESPN couldn’t be read), so times show as unknown and use 1 PM Eastern'}. Roofs: built-in stadium list. Forecasts reach about 16 days ahead.</p>
      </>}
    </>
  );
}

/** A short, rule-based note for the worst game: wind and kickers, snow and passing. */
function Tip({ w, st }: { w: Wx; st: { pos: string }[] }) {
  const k = st.some((s) => s.pos === 'K'), q = st.some((s) => s.pos === 'QB' || s.pos === 'WR' || s.pos === 'TE');
  let t: [string, string] | null = null;
  if ((w.wind >= 18 || w.gust >= 30) && k) t = ['Check your kicker first', 'Strong wind cuts field goal range and accuracy. Compare him with a kicker playing indoors.'];
  else if (w.wind >= 18 || w.gust >= 30) t = ['Wind can hurt passing', 'Deep passes and long kicks suffer most in strong, gusty wind.'];
  else if ((w.precip >= 50 && w.temp <= 33) && q) t = ['Snow game', 'Heavy snow tends to slow passing games more than running games.'];
  else if (w.precip >= 60) t = ['Wet ball', 'Heavy rain can mean more fumbles and fewer deep shots.'];
  if (!t) return null;
  return <section className="card pad call"><h3>{t[0]}</h3><p>{t[1]}</p><p className="small muted">General guidance, not a projection.</p></section>;
}
