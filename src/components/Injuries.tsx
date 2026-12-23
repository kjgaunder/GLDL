// The injury tax on screen: one team's season, the whole league's, one player's time lost, and one matchup.
import { useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { liveParams } from '../lib/query';
import { useAll, usePlayers } from '../pages/exploreData';
import { playerName } from '../lib/allData';
import { useInjuries, mShort } from '../lib/gmData';
import { finText, luckOrDepth, seasonTax, spellWeeks, spellWhat, taxLine, taxOf, taxRank, taxRanks } from '../lib/injuryText';
import type { HurtWeek, StandIn, TaxTeam } from '../lib/injuryTax';
import { DataTable, Skeleton } from './kit';
import { DataNote, SureTag } from './Calls';
import { ordinal, pct, plural, rate, vsScore, whole } from '../lib/format';
import { isDefId } from '../lib/pronoun';

const n0 = (x: number) => Math.round(x).toLocaleString('en-US'), PL = ({ pid, name }: { pid: string; name: string }) => <Link to={`/explore/player/${pid}`}>{name}</Link>;
const How = () => (
  <details className="emb-how"><summary>How it’s worked out</summary><ul className="small">
    <li>Only confirmed injuries count: ruled out, or on injured reserve. Byes, suspensions, benchings and players picked up while already hurt don’t.</li>
    <li>What a player would have scored is his last few healthy projections and his own recent scoring, 60/40. It includes last season when he hadn’t played yet. A player with neither has no estimate and is left out.</li>
    <li>The cost of a week is the best lineup on paper with the hurt players back, less the best lineup without them. So a good bench makes an injury cheaper.</li>
    <li>“Healthy” scores put each hurt player back in the real lineup only where he’d have been projected above the man who started, at his expected points. Cautious and generous use 75% and 125% of that.</li>
    <li>Every healthy season is the whole season played again, standings, bracket and all. Effects are never just added together.</li>
  </ul></details>
);

export function TeamInjuries({ season, rid }: { season: string; rid: number }) {
  const q = useInjuries(), players = usePlayers(), name = (p: string) => playerName(players.data, p), S = seasonTax(q.data, season), t = taxOf(q.data, season, rid), [all, setAll] = useState(false), [wk, setWk] = useState<number | null>(null);
  if (!S || !t) return q.loading ? <Skeleton rows={3} /> : <div className="card empty">No injury numbers for {season} yet.</div>;
  const L = luckOrDepth(S, t), r = taxRank(S, t), sp = t.spells.filter((s) => s.starts > 0 || s.cost > 0), shown = all ? sp : sp.slice(0, 5), max = Math.max(1, ...t.weeks.map((w) => w.cost)), W = t.weeks.find((w) => w.w === wk) ?? [...t.weeks].sort((a, b) => b.cost - a.cost)[0];
  const F: [string, typeof t.real][] = [['What happened', t.real], ['Healthy, cautious', t.healthy[0]], ['Healthy, expected', t.healthy[1]], ['Healthy, generous', t.healthy[2]]];
  return (
    <>
      <p className="gm-lead">{taxLine(t, name)}</p>
      <div className="gm3"><div><b>{n0(t.cost)}</b><span>points lost, {r === 1 ? 'most in the league' : r === S.teams.length ? 'fewest in the league' : `${ordinal(r)} most`}</span></div><div><b>{t.starts}</b><span>starter games missed</span></div><div><b>{Math.round(t.share * 100)}%</b><span>of the healthy lineup’s points was out hurt</span></div></div>
      <p><b>{L.title}.</b> {L.text}</p>
      {t.cost >= 5 && <div className="tbl-wrap card"><table className="tbl gm-lt"><caption className="sr-only">The season with this team healthy</caption><thead><tr><th>Same schedule</th><th className="num">Record</th><th className="num">Place</th><th>Playoffs</th>{t.real.title != null && <th>Title</th>}</tr></thead><tbody>{F.map(([l, f], i) => <tr key={l} className={i === 2 ? 'me' : ''}><td>{l}</td><td className="num"><b>{f.w}–{f.l}</b></td><td className="num">{ordinal(f.rank)}</td><td>{f.made ? 'In' : 'Out'}</td>{f.title != null && <td>{f.title ? 'Won it' : 'No'}</td>}</tr>)}</tbody></table></div>}
      {S.full && <><h3 className="gm-h">Injuries, schedule and lineups together</h3><div className="gm-bars wide">{([['As it was', t.odds.po[0]], ['Healthy', t.odds.po[1]], ['Healthy, projected lineups', t.odds.both.po]] as [string, number][]).map(([l, v]) => <div key={l}><span>{l}</span><i><u style={{ width: `${v * 100}%` }} /></i><b>{pct(v)}</b></div>)}</div><p className="small muted"><SureTag s="sim" /> How often this team makes the playoffs over 2,000 schedules the season could have had.</p></>}
      {!!sp.length && <><h3 className="gm-h">The injuries that cost the most</h3><div className="injl">{shown.map((s) => <div key={s.pid + s.from}><span className="inj-n"><PL pid={s.pid} name={name(s.pid)} /><small>{spellWeeks(s)}, {spellWhat(s)}{s.pre ? ', hurt before the season' : ''}{s.early ? `; left early in Week ${s.early}` : ''}</small><small>{plural(s.starts, 'start')} missed at about {rate(s.exp)} points each{s.value && s.value[0] >= 1000 && s.value[1] < s.value[0] * 0.85 ? `; market value ${n0(s.value[0])} to ${n0(s.value[1])}` : ''}</small></span><b>{s.cost >= 0.5 ? `−${Math.round(s.cost)}` : '0'}</b></div>)}</div>{sp.length > 5 && <button type="button" className="capped-btn" onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${sp.length}`}</button>}</>}
      {t.stand && <p><b>Best stand-in:</b> <Stand s={t.stand} name={name} /></p>}
      {t.cost >= 5 && W && <><h3 className="gm-h">Week by week</h3><div className="inj-wk" role="group" aria-label="Points lost each week">{t.weeks.map((w) => <button key={w.w} type="button" aria-pressed={w.w === W.w} className={w.w === W.w ? 'on' : ''} onClick={() => setWk(w.w)} aria-label={`Week ${w.w}: ${rate(w.cost)} points lost`}><i style={{ height: `${(w.cost / max) * 100}%` }} /><span>{w.w}</span></button>)}</div><WeekLine w={W} name={name} /></>}
      <How />
    </>
  );
}
const Stand = ({ s, name }: { s: StandIn; name: (p: string) => string }) => <><PL pid={s.pid} name={name(s.pid)} />, added once {name(s.out)} was out (Week {s.from} on), scored {n0(s.pts)} points in {plural(s.starts, 'start')}, {pct(s.share)} of what was expected from the injured player.</>;
function WeekLine({ w, name }: { w: HurtWeek; name: (p: string) => string }) {
  const flips = w.won === false && w.would?.[1], f1 = rate;
  return <p className="inj-say"><b>Week {w.w}.</b> {w.out.length ? `Would have started: ${w.out.map(name).join(', ')}. Without ${w.out.length === 1 ? (isDefId(w.out[0]) ? 'it' : 'him') : 'them'} the best lineup was ${f1(w.cost)} points weaker on paper.` : 'No starter was out hurt.'} {w.opp != null && w.out.length ? <>Really {vsScore(w.real, w.opp)} to {vsScore(w.opp, w.real)}, a {w.won ? 'win' : 'loss'}. Healthy, about {whole(w.healthy[0])} to {whole(w.healthy[2])}{flips ? <>: <b>most likely a win</b>.</> : w.won === false && w.would?.[2] ? ', a win only at the top of that range.' : w.won && w.would && !w.would[1] ? ': the fill-in had a big day, and the healthy lineup most likely loses.' : '.'}</> : null}</p>;
}

/** League · Teams · Injuries: every team in a season, then the worst of it all time. */
export function LeagueInjuries() {
  const q = useInjuries(), A = useAll(), players = usePlayers(), name = (p: string) => playerName(players.data, p), [sp, setSp] = useSearchParams(), season = sp.get('season'), setSeason = (v: string) => setSp((p) => { const n = liveParams(p); n.set('season', v); return n; }, { replace: true }), f = q.data, S = f?.seasons.find((s) => s.season === season) ?? f?.seasons[0]; if (!f || !S) return q.loading ? <Skeleton rows={5} /> : <div className="card empty">The injury numbers didn’t load.</div>;
  const R = taxRanks(f), nm = (t: TaxTeam) => mShort(t.m), champ = S.all.champion != null ? S.teams.find((t) => t.rid === S.all.champion) : null, real = S.teams.find((t) => t.real.title), team = (t: TaxTeam, s: string) => <Link to={`/team/${s}/${t.rid}?tab=injuries`}>{nm(t)}, {s}</Link>;
  const items: [string, ReactNode][] = [
    ['Hit hardest in a season', R.worstSeason && <>{team(R.worstSeason.t, R.worstSeason.S.season)}: about {n0(R.worstSeason.t.cost)} points and {R.worstSeason.t.starts} starter games.</>],
    ['Healthiest season', R.healthiest && <>{team(R.healthiest.t, R.healthiest.S.season)}: about {n0(R.healthiest.t.cost)} points all year.</>],
    ['Most damaging injury', R.worstInjury && <><PL pid={R.worstInjury.s.pid} name={name(R.worstInjury.s.pid)} />, {spellWeeks(R.worstInjury.s)} of {R.worstInjury.S.season}: about {n0(R.worstInjury.s.cost)} points for {team(R.worstInjury.t, R.worstInjury.S.season)}.</>],
    ['Worst timing', R.timing && <>{team(R.timing.t, R.timing.S.season)}: {R.timing.w.out.map(name).join(', ')} out in Week {R.timing.w.w}, about {n0(R.timing.w.cost)} points.</>],
    ['A title it may have cost', R.title && <>{team(R.title.t, R.title.S.season)}: really {finText(R.title.t.real)}. Healthy, the same season most likely ends with the title.</>],
    ['Best season despite injuries', R.despite && <>{team(R.despite.t, R.despite.S.season)}: {finText(R.despite.t.real)}, after losing about {n0(R.despite.t.cost)} points.</>],
    ['Best pickup after an injury', R.stand && <>{team(R.stand.t, R.stand.S.season)}: <Stand s={R.stand.t.stand!} name={name} /></>],
    ['Best bench cover', R.resilient && <>{team(R.resilient.t, R.resilient.S.season)}: the fill-ins scored {pct(R.resilient.t.fill)} of what {R.resilient.t.starts} missing starts were expected to bring.</>],
  ];
  return (
    <>
      <div className="pp-sel" style={{ margin: '0 0 10px' }}><select aria-label="Season" value={S.season} onChange={(e) => setSeason(e.target.value)}>{f.seasons.map((s) => <option key={s.season} value={s.season}>Season {s.season}</option>)}</select></div>
      <DataTable rows={S.teams} rowKey={(t) => String(t.rid)} initial={{ key: 'cost', dir: 'desc' }} caption={`What injuries cost in ${S.season}`} cols={[
        { key: 'who', label: 'Manager', value: nm, desc: false, render: (t) => <Link to={`/team/${S.season}/${t.rid}?tab=injuries`}>{nm(t)}</Link> },
        { key: 'cost', label: 'Points lost', num: true, value: (t) => t.cost, render: (t) => <b>{n0(t.cost)}</b>, info: 'Expected points lost to injuries after counting what the bench could cover.' },
        { key: 'real', label: 'Real', num: true, value: (t) => t.real.w, render: (t) => `${t.real.w}–${t.real.l}` },
        { key: 'h', label: 'Healthy', num: true, value: (t) => t.healthy[1].w, render: (t) => <span className={t.healthy[1].w > t.real.w ? 'up2' : t.healthy[1].w < t.real.w ? 'dn2' : ''}>{t.healthy[1].w}–{t.healthy[1].l}</span>, info: 'The most likely record with this team healthy, against the same schedule and everyone else’s real scores.' },
        { key: 'range', label: 'Range', num: true, sortable: false, render: (t) => { const a = Math.min(...t.healthy.map((x) => x.w)), b = Math.max(...t.healthy.map((x) => x.w)); return `${a === b ? a : `${a}–${b}`} win${b === 1 ? '' : 's'}`; }, info: 'Wins with cautious and generous estimates.' },
        { key: 'starts', label: 'Starts missed', num: true, value: (t) => t.starts, info: 'Weeks a player who’d have been in the best lineup was out hurt.' },
        { key: 'fill', label: 'Fill-ins', num: true, value: (t) => t.fill, render: (t) => pct(t.fill), info: 'What the replacements scored, as a share of what the injured starters were expected to.' },
        { key: 'worst', label: 'Costliest injury', value: (t) => t.spells[0]?.cost ?? 0, render: (t) => (t.spells[0]?.cost ? <><PL pid={t.spells[0].pid} name={name(t.spells[0].pid)} /> ({n0(t.spells[0].cost)})</> : '—') },
      ]} />
      <p>{S.full ? <>If nobody in the league had been hurt in {S.season}, the playoffs would most likely have been {S.all.table.filter((x) => x.made).map((x) => { const t = S.teams.find((y) => y.rid === x.rid)!; return `${nm(t)} (${x.w}–${x.l})`; }).join(', ')}{champ ? <>, with <b>{nm(champ)}</b> winning it{champ === real ? ', as in real life' : real ? ` instead of ${nm(real)}` : ''}</> : ''}.</> : null}</p>
      <h3 className="gm-h">The all-time injury list</h3>
      <dl className="uf-dl">{items.map(([l, x]) => x && <div key={l}><dt>{l}</dt><dd>{x}</dd></div>)}</dl>
      <h3 className="gm-h">Points lost a week, every manager</h3>
      <div className="gm-bars wide">{R.managers.map((x) => <div key={x.m}><span>{mShort(x.m)}</span><i><u style={{ width: `${(x.per / R.managers[0].per) * 100}%` }} /></i><b>{rate(x.per)}</b></div>)}</div>
      <How />
      <DataNote><SureTag s="est" /> Injury reports and snaps from nflverse, projections from Sleeper. 2022 has no earlier season behind it, so players hurt before Week 1 that year can’t be estimated.{A.error ? ' Sleeper didn’t answer for part of this.' : ''}</DataNote>
    </>
  );
}

/** A player's time lost while on GLDL rosters, for his page. */
export function PlayerInjuries({ pid }: { pid: string }) {
  const q = useInjuries(), l = (q.data?.seasons ?? []).flatMap((S) => S.teams.flatMap((t) => t.spells.filter((s) => s.pid === pid).map((s) => ({ S, t, s })))); if (!l.length) return null;
  const cost = l.reduce((a, x) => a + x.s.cost, 0), games = l.reduce((a, x) => a + x.s.missed, 0);
  return (
    <>
      <p>He has missed {plural(games, 'game')} hurt while on GLDL rosters. {cost >= 1 ? `After what the bench could cover, that cost about ${n0(cost)} points.` : 'His teams had enough cover that it cost almost nothing.'}</p>
      <div className="injl">{l.map(({ S, t, s }) => <div key={S.season + s.from + t.rid}><span className="inj-n"><Link to={`/team/${S.season}/${t.rid}?tab=injuries`}>{mShort(t.m)}, {S.season}</Link><small>{spellWeeks(s)}, {spellWhat(s)}{s.early ? `; left early in Week ${s.early}` : ''}</small></span><b>{s.cost >= 0.5 ? `−${Math.round(s.cost)}` : '0'}</b></div>)}</div>
      <p className="small muted"><SureTag s="est" /> Points his team lost, after replacements.</p>
    </>
  );
}

/** One finished matchup with both teams healthy. */
export function MatchupInjuries({ season, week, a, b }: { season: string; week: number; a: { rid: number; name: string }; b: { rid: number; name: string } }) {
  const q = useInjuries(), players = usePlayers(), name = (p: string) => playerName(players.data, p), X = [a, b].map((s) => taxOf(q.data, season, s.rid)?.weeks.find((w) => w.w === week)); const [x, y] = X; if (!x || !y || x.real == null || (!x.out.length && !y.out.length)) return null;
  const h = [x.healthy[1], y.healthy[1]], lead = h[0] > h[1] ? 0 : 1, was = x.real > y.real ? 0 : 1, pair = (i: number) => `${vsScore(h[i], h[1 - i])} to ${vsScore(h[1 - i], h[i])}`;
  return (
    <div className="inj-m">
      <p className="gm-lead">{lead === was ? `Healthy, ${[a, b][was].name} most likely still wins, about ${pair(was)}.` : `Healthy, this one most likely goes the other way: ${[a, b][lead].name}, about ${pair(lead)}.`}</p>
      <div className="gm2">{[a, b].map((s, i) => { const w = X[i]!; return <div key={s.rid}><h4>{s.name}</h4><p className="small">{w.out.length ? <>Out hurt and would have started: {w.out.map((p, k) => <span key={p}>{k ? ', ' : ''}<PL pid={p} name={name(p)} /></span>)}. About {rate(w.cost)} points weaker on paper.</> : 'No starter out hurt.'} Really {whole(w.real)}; healthy, {whole(w.healthy[0])} to {whole(w.healthy[2])}.</p></div>; })}</div>
      <p className="small muted"><SureTag s="est" /> Both teams healthy at the same time. <Link to="/teams?tab=injuries">How it’s worked out ›</Link></p>
    </div>
  );
}
