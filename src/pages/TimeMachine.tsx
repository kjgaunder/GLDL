import { liveParams } from '../lib/query';
// GLDL Time Machine: travel to any season, week or date and see the league as it was then, using only what was
// known at that moment. Optional spoilers reveal what happened next; compare mode shows what changed between two
// dates. Read-only: nothing here touches current league data.
import { useState } from 'react';
import { memoOn } from '../lib/memo';
import { Link, useSearchParams } from 'react-router-dom';
import { useValues } from './valueData';
import { useAsync } from '../lib/hooks';
import { sleeper } from '../lib/sleeper';
import { backendReady, db, api } from '../lib/backend';
import { useMyPerson } from '../lib/gameday';
import { playerName, playerPositions } from '../lib/allData';
import { DIVISIONAL_FROM, personName, shortTeam, standings, teamPeopleLabel, type SeasonData } from '../lib/model';
import { isFuture, knownGames, knownMoves, leadersAt, picksAt, powerAt, recordsAt, rosterAt, weekForDate, type Point, type Src } from '../lib/timeMachine';
import { teamSeasons, FINISH_LABEL } from '../lib/seasonTeams';
import { rulesForSeason } from '../data/seasonRules';
import { draftedMap } from '../lib/values';
import { parsePick } from '../lib/moves';
import { gameHref } from '../lib/gameLink';
import { usePageTab } from '../components/nav';
import { DataStatus } from '../components/ui';
import { Skeleton } from '../components/kit';
import { margin, vsScore, whole, scorePair, scoreLine } from '../lib/format';

type Pl = Record<string, import('../lib/sleeper').SPlayer> | undefined;
const SRC_LABEL: Record<Src, string> = { verified: 'Verified', reconstructed: 'Reconstructed', estimated: 'Estimated', unavailable: 'Unavailable' };
const Badge = ({ s }: { s: Src }) => <span className={`tm-src ${s}`} title={SRC_LABEL[s]}>{SRC_LABEL[s]}</span>;
const pName = (p: Point) => `${p.season} · ${p.week === 0 ? 'before Week 1' : `Week ${p.week} (${p.edge === 'start' ? 'start' : 'end'})`}`;

export default function TimeMachine() {
  const V = useValues();
  const [me] = useMyPerson();
  const [sp, setSp] = useSearchParams();
  const [tab, bar] = usePageTab([{ key: 'league', label: 'League' }, { key: 'team', label: 'Team' }, { key: 'moves', label: 'Moves & picks' }, { key: 'compare', label: 'Compare dates' }, { key: 'how', label: 'About the data' }]);
  const set = (k: string, v: string | null) => setSp((p) => { const n = liveParams(p); if (v == null) n.delete(k); else n.set(k, v); return n; }, { replace: true });
  const all = V.all.data, M = V.moves.data, players = V.players.data;
  const seasons = (all?.seasons ?? []).filter((s) => s.teams.length && (all?.games ?? []).some((g) => g.season === s.season)).map((s) => s.season).sort();
  const season = sp.get('season') && seasons.includes(sp.get('season')!) ? sp.get('season')! : seasons[seasons.length - 1] ?? '';
  const sd = all?.seasons.find((s) => s.season === season);
  const maxW = sd ? Math.max(0, ...(all?.games ?? []).filter((g) => g.season === season).flatMap((g) => g.weeks)) : 0;
  const week = Math.min(Number(sp.get('week') ?? Math.min(5, maxW)), maxW);
  const edge: Point['edge'] = sp.get('edge') === 'start' ? 'start' : 'end';
  const P: Point = { season, week, edge };
  const spoil = sp.get('spoil') === '1';
  const sched = useAsync(() => (season ? sleeper.schedule(season).then((r) => r.data).catch(() => null) : Promise.resolve(null)), [season]);
  const goDate = (d: string) => { const y = d.slice(0, 4); const s = Number(d.slice(5, 7)) <= 2 ? String(+y - 1) : y; if (!seasons.includes(s)) return; void sleeper.schedule(s).then((r) => { const w = weekForDate(r.data ?? [], d); setSp((p) => { const n = liveParams(p); n.set('season', s); n.set('week', String(w)); n.set('date', d); return n; }, { replace: true }); }); };
  if (all && M && !sd) return <><Head /><div className="card empty">No seasons with games in the data yet.</div></>;
  if (!all || !M || !sd) return <><Head /><DataStatus states={[V.all, V.moves]} /><Skeleton rows={4} h={60} /></>;
  const si = seasons.indexOf(season);
  const step = (dw: number) => { let s = season, w = week + dw; if (w < 0 && si > 0) { s = seasons[si - 1]; w = Math.max(0, ...all.games.filter((g) => g.season === s).flatMap((g) => g.weeks)); } if (w > maxW && si < seasons.length - 1) { s = seasons[si + 1]; w = 0; } setSp((p) => { const n = liveParams(p); n.set('season', s); n.set('week', String(Math.max(0, Math.min(w, s === season ? maxW : 18)))); n.delete('date'); return n; }, { replace: true }); };
  const team = sd.teams.find((t) => t.rosterId === Number(sp.get('team'))) ?? sd.teams.find((t) => me && t.people.includes(me)) ?? sd.teams[0];
  return (
    <>
      <div className="tm-banner" role="status"><span>⏱ Time Machine · <b>{pName(P)}</b>{sp.get('date') ? ` · ${sp.get('date')}` : ''} · spoilers {spoil ? 'on' : 'off'}</span><Link to="/">Return to present</Link></div>
      <Head />
      <DataStatus states={[V.all, V.moves, V.players]} />
      <div className="tm-ctl">
        <select aria-label="Season" value={season} onChange={(e) => setSp({ season: e.target.value, week: '0', tab }, { replace: true })}>{seasons.map((s) => <option key={s} value={s}>{s}</option>)}</select>
        <select aria-label="Week" value={week} onChange={(e) => set('week', e.target.value)}><option value={0}>Before Week 1</option>{Array.from({ length: maxW }, (_, i) => i + 1).map((w) => <option key={w} value={w}>Week {w}</option>)}</select>
        <div className="seg"><button className={edge === 'start' ? 'on' : ''} onClick={() => set('edge', 'start')}>Start of week</button><button className={edge === 'end' ? 'on' : ''} onClick={() => set('edge', null)}>End of week</button></div>
        <input type="date" aria-label="Go to a date" value={sp.get('date') ?? ''} onChange={(e) => e.target.value && goDate(e.target.value)} />
        <div className="tm-step"><button onClick={() => setSp({ season: seasons[Math.max(0, si - 1)], week: '0', tab }, { replace: true })} disabled={si <= 0}>« Season</button><button onClick={() => step(-1)}>‹ Week</button><button onClick={() => step(1)}>Week ›</button><button onClick={() => setSp({ season: seasons[Math.min(seasons.length - 1, si + 1)], week: '0', tab }, { replace: true })} disabled={si >= seasons.length - 1}>Season »</button></div>
        <label className="tm-spoil"><input type="checkbox" checked={spoil} onChange={(e) => set('spoil', e.target.checked ? '1' : null)} /> Spoilers</label>
      </div>
      {bar}
      {tab === 'league' && <LeagueTab sd={sd} P={P} all={all} wr={M.wr} players={players} spoil={spoil} sched={sched.data ?? null} />}
      {tab === 'team' && <TeamTab sd={sd} P={P} all={all} M={M} players={players} spoil={spoil} rid={team.rosterId} setTeam={(r) => set('team', String(r))} date={sp.get('date')} />}
      {tab === 'moves' && <MovesTab sd={sd} P={P} M={M} players={players} spoil={spoil} />}
      {tab === 'compare' && <Compare sd={sd} P={P} all={all} M={M} players={players} b={{ season: sp.get('bs') ?? season, week: Number(sp.get('bw') ?? maxW), edge: 'end' }} setB={(s, w) => { set('bs', s); set('bw', String(w)); }} seasons={seasons} />}
      {tab === 'how' && <How />}
    </>
  );
}

function Head() { return <div className="pagehead"><div><div className="eyebrow"><Link to="/hall">League history</Link></div><h1>GLDL Time Machine</h1></div></div>; }

function LeagueTab({ sd, P, all, wr, players, spoil, sched }: { sd: SeasonData; P: Point; all: NonNullable<ReturnType<typeof useValues>['all']['data']>; wr: import('../lib/moves').WeekRoster[]; players: Pl; spoil: boolean; sched: import('../lib/sleeper').SGame[] | null }) {
  const games = knownGames(all.games, P);
  const reg = games.filter((g) => g.type === 'regular');
  const st = standings(sd.teams, reg);
  const div = Number(P.season) >= DIVISIONAL_FROM;
  const rec = (k: string) => { let w = 0, l = 0, t = 0, pf = 0; for (const g of reg) { const me = g.a.key === k ? g.a : g.b.key === k ? g.b : null; if (!me) continue; const op = me === g.a ? g.b : g.a; pf += me.points; if (me.points > op.points) w++; else if (me.points < op.points) l++; else t++; } return { w, l, t, pf }; };
  const thisWeek = all.games.filter((g) => g.season === P.season && g.weeks.includes(P.week));
  const pw = powerAt(sd, games);
  const leaders = leadersAt(wr, P);
  const R = recordsAt(all.games, P);
  const champ = spoil ? memoOn([sd, all], 'tsNoPos', () => teamSeasons([sd], all.games, all.raw, () => [])).find((t) => t.finish === 'champion') : null;
  const nm = (k: string) => teamPeopleLabel(sd.teams.find((t) => t.key === k)?.people ?? []);
  const posOf = (p: string) => (/^[A-Z]{2,3}$/.test(p) ? 'DEF' : playerPositions(players, p)[0] ?? '');
  const book = rulesForSeason(P.season).book;
  const playoffStart = sd.league.settings.playoff_week_start || 15;
  return (
    <>
      {spoil && champ && <p className="sob-say need"><b>Spoiler:</b> {teamPeopleLabel(champ.people)} won the {P.season} title.</p>}
      <h2 className="ww-h">Standings <Badge s="reconstructed" /></h2>
      {(div ? st.divs : [st.overall]).map((rows, i) => (
        <div key={i} className="card sob-table" role="table">
          {div && <div className="sob-row hd tm4"><span>Division {i + 1}</span><span /><span /><span /></div>}
          <div className="sob-row hd tm4" role="row"><span>Team</span><span>W–L</span><span>PF</span><span>All-play</span></div>
          {rows.map((r) => { const x = rec(r.team.key); const p = pw.find((y) => y.t.key === r.team.key)!; return <div key={r.team.key} role="row" className="sob-row tm4"><span><b>{r.rank}. {teamPeopleLabel(r.team.people)}</b><small>{r.team.teamName}</small></span><span>{x.w}–{x.l}{x.t ? `–${x.t}` : ''}</span><span>{whole(x.pf)}</span><span>{Math.round(p.ap * 100)}%</span></div>; })}
        </div>))}
      {!reg.length && <p className="small muted">No games played yet at this point.</p>}
      <h2 className="ww-h">Week {P.week || 1} matchups {P.edge === 'end' && P.week ? <Badge s="verified" /> : null}</h2>
      {!thisWeek.length ? <div className="card empty">No GLDL games that week.</div> : <div className="card nm-lgl">{thisWeek.map((g) => <Link key={g.id} to={gameHref(g, all.raw[P.season]?.raw)} className="nm-lg"><span><b>{shortTeam(g.a.people)} vs {shortTeam(g.b.people)}</b><small>{g.type === 'regular' ? 'Regular season' : g.label}</small></span><span /><em>{P.edge === 'end' && P.week && g.final ? `${vsScore(g.a.points, g.b.points)}–${vsScore(g.b.points, g.a.points)}` : 'Not played yet'}</em></Link>)}</div>}
      {P.week >= playoffStart && <p className="small"><Link to={`/league?tab=bracket&season=${P.season}`}>Bracket ›</Link> (shows the finished bracket; results after this week are spoilers)</p>}
      {P.week > 0 && P.week < playoffStart && <p className="small"><Link to={`/league?tab=picture&season=${P.season}&week=${P.edge === 'end' ? P.week + 1 : P.week}`}>Playoff picture as of this week ›</Link> <Badge s="reconstructed" /></p>}
      <h2 className="ww-h">Power ranking <Badge s="reconstructed" /></h2>
      <div className="card nm-lgl">{pw.slice(0, 10).map((x, i) => <div key={x.t.key} className="nm-lg"><span><b>{i + 1}. {nm(x.t.key)}</b><small>{whole(x.ppg)} a week</small></span><span /><em>{Math.round(x.ap * 100)}%</em></div>)}</div>
      <p className="small muted">By all-play record through this point, then points. No later games are used.</p>
      <h2 className="ww-h">Scoring leaders <Badge s="verified" /></h2>
      {!leaders.length ? <div className="card empty">No games yet.</div> : <div className="grid g2">{['QB', 'RB', 'WR', 'TE'].map((pos) => <div key={pos}><h3 className="ci-bh">{pos}</h3><div className="card nm-lgl">{leaders.filter((x) => posOf(x.pid) === pos).slice(0, 3).map((x) => <div key={x.pid} className="nm-lg"><span><b>{playerName(players, x.pid)}</b><small>{shortTeam(sd.teams.find((t) => t.rosterId === x.roster)?.people ?? [])}</small></span><span /><em>{whole(x.pts)}</em></div>)}</div></div>)}</div>}
      <h2 className="ww-h">League records by then <Badge s="verified" /></h2>
      <div className="nm-kv">
        {R.top && <><span>Highest score</span><b>{whole(R.top.s.points)} · {shortTeam(R.top.s.people)}, {R.top.g.season} Wk {R.top.g.weeks[0]}</b></>}
        {R.low && <><span>Lowest score</span><b>{whole(R.low.s.points)} · {shortTeam(R.low.s.people)}, {R.low.g.season} Wk {R.low.g.weeks[0]}</b></>}
        {R.blow && <><span>Biggest win</span><b>{scoreLine(R.blow.s.points, R.blow.o.points).margin} · {shortTeam(R.blow.s.people)}, {R.blow.g.season} Wk {R.blow.g.weeks[0]}</b></>}
        {R.close && <><span>Closest win</span><b>{margin(R.close.s.points - R.close.o.points)} · {shortTeam(R.close.s.people)}, {R.close.g.season} Wk {R.close.g.weeks[0]}</b></>}
      </div>
      <h2 className="ww-h">Rules and owners</h2>
      <div className="nm-kv"><span>Rulebook in force</span><b><Link to={`/rules?book=${book}`}>{book} rulebook</Link> <Badge s="verified" /></b><span>Teams</span><b>{sd.teams.length}, {sd.league.settings.playoff_teams ?? '—'} make the playoffs</b><span>NFL schedule</span><b>{sched ? 'Loaded' : 'Not loaded'}</b></div>
      <div className="card nm-lgl">{sd.teams.map((t) => <div key={t.key} className="nm-lg"><span><b>{t.teamName}</b><small>{t.people.map(personName).join(' & ')}</small></span><span /><Badge s="verified" /></div>)}</div>
      <p className="small muted">Team names are as Sleeper last recorded them for that season. Owners are that season’s managers.</p>
    </>
  );
}

function TeamTab({ sd, P, all, M, players, spoil, rid, setTeam, date }: { sd: SeasonData; P: Point; all: NonNullable<ReturnType<typeof useValues>['all']['data']>; M: NonNullable<ReturnType<typeof useValues>['moves']['data']>; players: Pl; spoil: boolean; rid: number; setTeam: (r: number) => void; date: string | null }) {
  const [vals, setVals] = useState<Map<string, number> | null>(null);
  const t = sd.teams.find((x) => x.rosterId === rid)!;
  const R = rosterAt(M.wr, M.events, rid, P);
  const daily = useAsync(async () => { if (!backendReady || !date) return null; const sb = await db(); const { data } = await sb.from('history_snapshots').select('body').eq('league_id', sd.leagueId).eq('kind', 'rosters').eq('taken_on', date).limit(1); return (data?.[0]?.body as { roster_id: number; players?: string[]; reserve?: string[]; taxi?: string[] }[] | undefined)?.find((r) => r.roster_id === rid) ?? null; }, [date, rid, sd.leagueId]);
  const games = knownGames(all.games, P).filter((g) => g.a.rosterId === rid || g.b.rosterId === rid);
  const upcoming = all.games.filter((g) => g.season === P.season && (g.a.rosterId === rid || g.b.rosterId === rid) && !games.includes(g)).slice(0, 4);
  const pts = leadersAt(M.wr, P);
  const posOf = (p: string) => (/^[A-Z]{2,3}$/.test(p) ? 'DEF' : playerPositions(players, p)[0] ?? '');
  const moves = knownMoves(M.events, P).filter((e) => e.season === P.season && e.legs.some((l) => l.from === rid || l.to === rid));
  const future = spoil ? M.events.filter((e) => isFuture(e, P) && e.legs.some((l) => l.from === rid && R?.players.includes(l.asset.slice(7)))) : [];
  const later = spoil ? memoOn([sd, all], 'tsNoPos', () => teamSeasons([sd], all.games, all.raw, () => [])).find((x) => x.key === t.key) : null;
  const picks = picksAt(M.events, P, sd.teams.map((x) => x.rosterId), Number((sd.league.settings as Record<string, number>).draft_rounds) || 4, new Set(draftedMap(M.events).keys()));
  const mine = [...picks].filter(([, o]) => o === rid).map(([a]) => parsePick(a));
  const notYet = R ? M.wr.filter((w) => w.roster === rid && (w.season > P.season || (w.season === P.season && w.week > P.week))).flatMap((w) => w.players).filter((p, i, a) => a.indexOf(p) === i && !R.players.includes(p)).slice(0, 8) : [];
  const loadVals = async () => { if (!date || !R) return; const m = new Map<string, number>(); for (const pid of R.players.slice(0, 25)) { const h = await api.valueHistory(pid).catch(() => []); const row = (h as { day: string; trade: number }[]).filter((x) => x.day <= date).sort((a, b) => b.day.localeCompare(a.day))[0]; if (row) m.set(pid, row.trade); } setVals(m); };
  const rec = { w: 0, l: 0 }; for (const g of games.filter((g) => g.type === 'regular')) { const me = g.a.rosterId === rid ? g.a : g.b, op = me === g.a ? g.b : g.a; if (me.points > op.points) rec.w++; else if (me.points < op.points) rec.l++; }
  const byPos = new Map<string, number>(); for (const p of R?.players ?? []) byPos.set(posOf(p), (byPos.get(posOf(p)) ?? 0) + (pts.find((x) => x.pid === p)?.pts ?? 0));
  return (
    <>
      <label className="ww-team"><span>Team</span><select value={rid} onChange={(e) => setTeam(Number(e.target.value))}>{sd.teams.map((x) => <option key={x.rosterId} value={x.rosterId}>{teamPeopleLabel(x.people)}</option>)}</select></label>
      <h2 className="ww-h">{t.teamName} · {rec.w}–{rec.l}</h2>
      {spoil && later && <p className="sob-say need"><b>Spoiler:</b> finished {later.w}–{later.l}, {FINISH_LABEL[later.finish].toLowerCase()}.</p>}
      <h3 className="ci-bh">Roster {R ? <Badge s={daily.data ? 'verified' : R.src} /> : <Badge s="unavailable" />}</h3>
      {!R ? <div className="card empty">No roster recorded at or before this point.</div> : <>
        <p className="small muted">{daily.data ? `From the daily snapshot on ${date}, with IR and taxi.` : `From ${R.base}.`} {R.src === 'verified' ? 'Starters as set that week.' : ''}</p>
        <div className="card nm-lgl">{[...R.players].sort((a, b) => (pts.find((x) => x.pid === b)?.pts ?? 0) - (pts.find((x) => x.pid === a)?.pts ?? 0)).map((p) => { const nextMove = spoil ? future.find((e) => e.legs.some((l) => l.asset === `player:${p}` && l.from === rid)) : null; return (
          <Link key={p} to={`/explore/player/${p}`} className="nm-lg"><span><b>{playerName(players, p)}</b><small>{posOf(p)}{R.starters.includes(p) ? ' · started' : R.starters.length ? ' · bench' : ''}{daily.data?.reserve?.includes(p) ? ' · IR' : ''}{daily.data?.taxi?.includes(p) ? ' · taxi' : ''}{nextMove ? ` · spoiler: ${nextMove.kind === 'trade' ? 'traded' : 'released'} ${nextMove.season} Wk ${nextMove.leg}` : ''}</small></span><span className="small">{vals?.get(p) != null ? `value ${vals.get(p)}` : ''}</span><em>{whole(pts.find((x) => x.pid === p)?.pts ?? 0)}</em></Link>); })}</div>
        <p className="small muted">Points are GLDL points so far this season.</p>
      </>}
      <div className="nm-kv">
        <span>Positional strength (points so far)</span><b>{[...byPos].filter(([k]) => k).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${whole(v)}`).join(' · ') || '—'}</b>
        <span>Draft capital <Badge s="reconstructed" /></span><b>{mine.length ? [...new Set(mine.map((x) => x.season))].map((s) => `${s}: ${mine.filter((x) => x.season === s).map((x) => `R${x.round}${x.orig !== rid ? ` (${shortTeam(sd.teams.find((y) => y.rosterId === x.orig)?.people ?? [])})` : ''}`).join(', ')}`).join(' · ') : 'None'}</b>
        <span>Historical values</span><b>{date && date >= '2026-12-20' ? <button className="linkish" onClick={() => void loadVals()}>{vals ? 'Loaded' : 'Load values on this date'}</button> : <>Unavailable before Dec 20, 2026 <Badge s="unavailable" /></>}</b>
      </div>
      <h3 className="ci-bh">Results so far</h3>
      <div className="card nm-lgl">{games.map((g) => { const me = g.a.rosterId === rid ? g.a : g.b, op = me === g.a ? g.b : g.a; return <Link key={g.id} to={gameHref(g, all.raw[P.season]?.raw)} className="nm-lg"><span><b>{g.type === 'regular' ? `Week ${g.weeks[0]}` : g.label} vs {shortTeam(op.people)}</b></span><span /><em className={me.points > op.points ? 'up' : 'down'}>{vsScore(me.points, op.points)}–{vsScore(op.points, me.points)}</em></Link>; })}{!games.length && <div className="nm-lg"><span>None yet</span></div>}</div>
      <h3 className="ci-bh">Coming up</h3>
      <div className="card nm-lgl">{upcoming.map((g) => <div key={g.id} className="nm-lg"><span><b>{g.type === 'regular' ? `Week ${g.weeks[0]}` : g.label} vs {shortTeam((g.a.rosterId === rid ? g.b : g.a).people)}</b></span><span /><em>{spoil && g.final ? `${scorePair((g.a.rosterId === rid ? g.a : g.b).points, (g.a.rosterId === rid ? g.b : g.a).points)}` : ''}</em></div>)}{!upcoming.length && <div className="nm-lg"><span>Nothing left this season</span></div>}</div>
      <h3 className="ci-bh">Moves so far this season</h3>
      <div className="card nm-lgl">{moves.slice(-12).reverse().map((e) => <div key={e.id} className="nm-lg"><span><b>{e.season} Wk {e.leg} · {e.kind.replace('_', ' ')}</b><small>{e.legs.filter((l) => l.asset.startsWith('player:')).map((l) => `${l.to === rid ? '+' : '−'}${playerName(players, l.asset.slice(7))}`).join(', ')}</small></span></div>)}{!moves.length && <div className="nm-lg"><span>None</span></div>}</div>
      {notYet.length > 0 && <p className="small">{spoil ? <><b>Spoiler:</b> later joined: {notYet.map((p) => playerName(players, p)).join(', ')}.</> : 'Players who join later are hidden (turn on spoilers).'}</p>}
    </>
  );
}

function MovesTab({ sd, P, M, players, spoil }: { sd: SeasonData; P: Point; M: NonNullable<ReturnType<typeof useValues>['moves']['data']>; players: Pl; spoil: boolean }) {
  const moves = knownMoves(M.events, P).filter((e) => e.season === P.season).reverse();
  const drafted = draftedMap(M.events);
  const picks = picksAt(M.events, P, sd.teams.map((x) => x.rosterId), Number((sd.league.settings as Record<string, number>).draft_rounds) || 4, new Set(drafted.keys()));
  const nm = (rid: number | null) => (rid == null ? 'FA' : shortTeam(sd.teams.find((t) => t.rosterId === rid)?.people ?? []));
  const ros = new Set(M.wr.filter((w) => w.season === P.season && w.week === P.week).flatMap((w) => w.players));
  const lead = leadersAt(M.wr, P);
  const fa = lead.filter((x) => !ros.has(x.pid)).slice(0, 10);
  return (
    <>
      <h2 className="ww-h">Transactions up to this point <Badge s="verified" /></h2>
      {!moves.length ? <div className="card empty">No moves yet this season.</div> : <div className="card nm-lgl">{moves.slice(0, 40).map((e) => <div key={e.id} className="nm-lg"><span><b>{e.leg ? `Wk ${e.leg}` : 'Offseason'} · {e.kind.replace('_', ' ')}</b><small>{e.legs.map((l) => `${l.asset.startsWith('player:') ? playerName(players, l.asset.slice(7)) : l.asset.replace(/^pick:(\d+):(\d+):(\d+)/, (_m, y, r, o) => `${y} R${r} (${nm(+o)})`)} ${nm(l.from)}→${nm(l.to)}`).join('; ')}</small></span></div>)}</div>}
      <h2 className="ww-h">Draft pick ownership <Badge s="reconstructed" /></h2>
      <div className="card nm-lgl">{sd.teams.map((t) => { const mine = [...picks].filter(([, o]) => o === t.rosterId).map(([a]) => a); return <div key={t.key} className="nm-lg"><span><b>{teamPeopleLabel(t.people)}</b><small>{[...new Set(mine.map((a) => parsePick(a).season))].map((s) => `${s}: ${mine.filter((a) => parsePick(a).season === s).map((a) => { const p = parsePick(a); return `R${p.round}${p.orig !== t.rosterId ? `·${nm(p.orig)}` : ''}${spoil && drafted.get(a) ? ` → ${playerName(players, drafted.get(a)!)}` : ''}`; }).join(', ')}`).join(' · ') || 'No picks'}</small></span><span /><em>{mine.length}</em></div>; })}</div>
      <p className="small muted">Every future pick starts with its original team; trades known by this point move it. {spoil ? 'Spoilers show who each pick became.' : 'Turn on spoilers to see who each pick became.'}</p>
      <h2 className="ww-h">Best available free agents <Badge s="reconstructed" /></h2>
      {P.week === 0 ? <div className="card empty">The free-agent pool isn’t recorded before Week 1.</div> : !fa.length ? <div className="card empty">None found.</div> : <div className="card nm-lgl">{fa.map((x) => <div key={x.pid} className="nm-lg"><span><b>{playerName(players, x.pid)}</b><small>last on {nm(x.roster)}</small></span><span /><em>{whole(x.pts)}</em></div>)}</div>}
      <p className="small muted">Players who scored on a GLDL roster earlier this season but weren’t on any roster in Week {P.week}. Players who never joined a GLDL roster aren’t listed.</p>
    </>
  );
}

function Compare({ sd, P, all, M, players, b, setB, seasons }: { sd: SeasonData; P: Point; all: NonNullable<ReturnType<typeof useValues>['all']['data']>; M: NonNullable<ReturnType<typeof useValues>['moves']['data']>; players: Pl; b: Point; setB: (s: string, w: number) => void; seasons: string[] }) {
  const sdB = all.seasons.find((s) => s.season === b.season) ?? sd;
  const maxB = Math.max(0, ...all.games.filter((g) => g.season === b.season).flatMap((g) => g.weeks));
  const rankOf = (p: Point, s: SeasonData) => { const st = standings(s.teams, knownGames(all.games, p).filter((g) => g.type === 'regular')); return new Map(st.overall.map((r) => [r.team.rosterId, r.rank])); };
  const rA = rankOf(P, sd), rB = rankOf(b, sdB);
  const between = M.events.filter((e) => !knownMoves([e], P).length && knownMoves([e], b).length);
  const pfOf = (p: Point, rid: number) => knownGames(all.games, p).filter((g) => g.type === 'regular').reduce((t, g) => t + (g.a.rosterId === rid ? g.a.points : g.b.rosterId === rid ? g.b.points : 0), 0);
  const picks = (p: Point, s: SeasonData) => picksAt(M.events, p, s.teams.map((x) => x.rosterId), Number((s.league.settings as Record<string, number>).draft_rounds) || 4, new Set(draftedMap(M.events).keys()));
  const pa = picks(P, sd), pb = picks(b, sdB);
  return (
    <>
      <h2 className="ww-h">Compare with another point</h2>
      <div className="pp-sel"><span className="small">{pName(P)} → </span>
        <select aria-label="Second season" value={b.season} onChange={(e) => setB(e.target.value, 0)}>{seasons.map((s) => <option key={s} value={s}>{s}</option>)}</select>
        <select aria-label="Second week" value={b.week} onChange={(e) => setB(b.season, Number(e.target.value))}><option value={0}>Before Week 1</option>{Array.from({ length: maxB }, (_, i) => i + 1).map((w) => <option key={w} value={w}>End of Week {w}</option>)}</select>
      </div>
      <p className="sob-say">{between.filter((e) => e.kind === 'trade').length} trades and {between.filter((e) => e.kind === 'waiver' || e.kind === 'free_agent').length} pickups happened in between.</p>
      <div className="sob-mgr">{sd.teams.map((t) => {
        const A = rosterAt(M.wr, M.events, t.rosterId, P), B = rosterAt(M.wr, M.events, t.rosterId, b);
        const add = (B?.players ?? []).filter((p) => !(A?.players ?? []).includes(p)), drop = (A?.players ?? []).filter((p) => !(B?.players ?? []).includes(p));
        const ra = rA.get(t.rosterId), rb = rB.get(t.rosterId);
        const capA = [...pa.values()].filter((o) => o === t.rosterId).length, capB = [...pb.values()].filter((o) => o === t.rosterId).length;
        return (
          <details key={t.key} className="card tm-cmp"><summary><b>{teamPeopleLabel(t.people)}</b><span className="small">{ra && rb ? `No. ${ra} → No. ${rb}` : ''} · +{add.length} / −{drop.length}</span></summary>
            <div className="sob-mb"><div className="nm-kv">
              <span>Standings</span><b>{ra ?? '—'} → {rb ?? '—'}</b>
              <span>Points for (season so far)</span><b>{whole(pfOf(P, t.rosterId))} → {whole(pfOf(b, t.rosterId))}</b>
              <span>Draft picks owned</span><b>{capA} → {capB}</b>
              <span>Trades in between</span><b>{between.filter((e) => e.kind === 'trade' && e.legs.some((l) => l.from === t.rosterId || l.to === t.rosterId)).length}</b>
            </div>
            <p className="small"><b>Added:</b> {add.map((p) => playerName(players, p)).join(', ') || 'none'}</p>
            <p className="small"><b>Gone:</b> {drop.map((p) => playerName(players, p)).join(', ') || 'none'}</p></div>
          </details>); })}</div>
      <p className="small muted">Rosters at each point are recorded or rebuilt from moves (see About the data). Standings and points count only games finished by each point.</p>
    </>
  );
}

function How() {
  return (
    <div className="card sc-how">
      <h3>Only what was known then</h3>
      <p>At the point you pick, games after it, moves after it, and players acquired later are hidden. Rankings use only games played by then. Today’s player values are never shown as past values, and each season’s own scoring and rulebook apply. Turn on spoilers to see what happened next.</p>
      <h3>Labels</h3>
      <ul>
        <li><Badge s="verified" /> As Sleeper recorded it: scores, weekly lineups, transactions, owners and daily roster snapshots (saved from Dec 2026 on).</li>
        <li><Badge s="reconstructed" /> Worked out from recorded games and moves: standings at a week, rosters between recorded weeks, draft pick ownership, the free-agent pool, power rankings.</li>
        <li><Badge s="estimated" /> A model’s guess. The Time Machine doesn’t use any; simulations live on their own pages.</li>
        <li><Badge s="unavailable" /> Not in the data: player values before Dec 20, 2026; IR and taxi before daily snapshots began.</li>
      </ul>
      <h3>Getting better every season</h3>
      <p>Daily snapshots of rosters (with IR and taxi), traded picks and league settings are saved starting with UPDATE-7, so later dates will show more verified data.</p>
      <p className="small muted">Read-only. Nothing in the Time Machine changes current league information.</p>
    </div>
  );
}
