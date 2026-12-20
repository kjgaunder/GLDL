import { useByes } from '../lib/byes';
import { dp } from '../lib/format';
import { useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useLeague } from '../lib/context';
import { useAsync } from '../lib/hooks';
import { sleeper, type SMatchup, type SPlayer } from '../lib/sleeper';
import { useAll, useMoves, usePlayers } from './exploreData';
import { playerName, playerPositions } from '../lib/allData';
import { lineIndex, teamProjection, type LineIndex } from '../lib/weekdata';
import { optimalLineup } from '../lib/analytics';
import { headToHead } from '../lib/history';
import { teamPeopleLabel, type SeasonData, type Team } from '../lib/model';
import { winChance } from '../lib/scoring';
import { leftToPlay, teamStatus } from '../lib/gameday';
import { isFixtureMode } from '../lib/fixtures';
import { Num, Skeleton, TeamBadge } from '../components/kit';
import { DataStatus, People, h2hLink, matchupLink } from '../components/ui';

const SLOT_LABEL: Record<string, string> = { SUPER_FLEX: 'WRTQ', FLEX: 'WRT', REC_FLEX: 'WT', WRRB_FLEX: 'WR' };

export function useSeasonWeek(season: string, week: number) {
  const { current, games, week: nowWeek } = useLeague();
  const all = useAll();
  const isCurrent = current.data?.season === season;
  const sd: SeasonData | undefined = isCurrent ? current.data : all.data?.seasons.find((s) => s.season === season);
  const raw: SMatchup[] | undefined = isCurrent ? games.data?.raw[week] : all.data?.raw[season]?.raw[week];
  const live = isCurrent && week === nowWeek;
  const upcoming = isCurrent && week > nowWeek;
  return { sd, raw, live, upcoming, all, loading: !sd || !raw, isCurrent, states: [current, games, all] };
}

export default function Matchup() {
  const { season = '', week: w = '1', mid = '' } = useParams();
  const week = Number(w);
  const { sd, raw, live, upcoming, all, states } = useSeasonWeek(season, week);
  const byeAll = useByes(season);
  const byeTeams = new Set([...byeAll.entries()].filter(([, ws]) => ws.has(week)).map(([t]) => t));
  const players = usePlayers();
  const moves = useMoves(all.data);
  const wantProj = live || upcoming;
  const lines = useAsync(() => (wantProj ? sleeper.projections(season, week) : sleeper.weekStats(season, week, 6 * 3600_000)).then((r) => r.data), [season, week, wantProj], live ? { visibleMs: 5 * 60_000 } : undefined);
  const idx: LineIndex | undefined = useMemo(() => (sd && lines.data ? lineIndex(lines.data, sd.league.scoring_settings ?? {}) : undefined), [lines.data, sd]);
  const pair = raw?.filter((m) => String(m.matchup_id) === mid) ?? [];
  const sched = useAsync(() => (live ? sleeper.schedule(season).then((r) => r.data) : Promise.resolve(null)), [season, live], live ? { visibleMs: 5 * 60_000 } : undefined);
  const nfl = useMemo(() => teamStatus(sched.data ?? undefined, week), [sched.data, week]);
  if (!sd || !raw) return <><Head season={season} week={week} /><DataStatus states={states} /><Skeleton rows={6} /></>;
  if (pair.length !== 2) return <><Head season={season} week={week} /><div className="card empty">This matchup isn’t in Sleeper’s data for that week.</div></>;
  const [ma, mb] = pair;
  const ta = sd.teams.find((t) => t.rosterId === ma.roster_id)!, tb = sd.teams.find((t) => t.rosterId === mb.roster_id)!;
  const pa = teamProjection(ma, idx, live, upcoming), pb = teamProjection(mb, idx, live, upcoming);
  const done = !live && !upcoming;
  const wa = done ? (pa.actual > pb.actual ? 1 : pa.actual < pb.actual ? 0 : 0.5) : winChance(pa.projected, pb.projected);
  const slots = sd.league.roster_positions.filter((p) => p !== 'BN');
  return (
    <>
      <Head season={season} week={week} />
      <section className="hero rise">
        <div className="eyebrow">{season} · Week {week} · {live ? 'Live' : upcoming ? 'Preview' : 'Final'}</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) auto minmax(0,1fr)', gap: 12, alignItems: 'center', marginTop: 10 }}>
          <TeamHead t={ta} pts={pa} live={live} upcoming={upcoming} />
          <div className="mono" style={{ opacity: .7 }}>vs</div>
          <TeamHead t={tb} pts={pb} live={live} upcoming={upcoming} right />
        </div>
        <div className="wbar" style={{ height: 8, marginTop: 14 }}><i style={{ width: `${wa * 100}%` }} /><i style={{ width: `${(1 - wa) * 100}%` }} /></div>
        <div className="wlab" style={{ color: '#fffcf1', opacity: .8 }}><span>{done ? (wa === 1 ? 'Won' : wa === 0 ? 'Lost' : 'Tied') : `${Math.round(wa * 100)}% win chance`}</span><span>{done ? (wa === 0 ? 'Won' : wa === 1 ? 'Lost' : 'Tied') : `${Math.round((1 - wa) * 100)}%`}</span></div>
        {live && (() => { const la = leftToPlay(ma, players.data, nfl), lb = leftToPlay(mb, players.data, nfl); return la && lb ? (
          <div className="ltp hero-ltp">{[la, lb].map((x, i) => <span key={i} className={i ? 'r' : ''}><b>{x.left}</b> yet to play{x.live ? <> · <b>{x.live}</b> playing</> : null}<span className="ltp-pos">{Object.entries(x.byPos).map(([p, n]) => <span key={p} className={`pos ${p}`}>{n > 1 ? `${n} ` : ''}{p}</span>)}</span></span>)}</div>
        ) : null; })()}
        {!done && <div className="mono" style={{ fontSize: 11, opacity: .7, marginTop: 6 }}>Projections: RotoWire via Sleeper, scored with GLDL settings. Win chance assumes about a 25-point swing either way.</div>}
      </section>

      <div className="grid g2" style={{ marginTop: 16 }}>
        <section>
          <div className="sechead"><h2>Starting lineups</h2><span className="eyebrow">{done ? 'Final points' : 'Points · projection'}</span></div>
          {!(ma.starters?.length || mb.starters?.length) ? <div className="card empty">Sleeper didn’t send lineups for this week{isFixtureMode() ? ' (the offline preview only has team totals)' : ''}.</div> : <div className="card" style={{ overflow: 'hidden' }}>
            <div className="lineups">
              {slots.map((slot, i) => (
                <LineRow key={i} slot={slot} a={ma.starters?.[i]} b={mb.starters?.[i]} pa={ma.starters_points?.[i]} pb={mb.starters_points?.[i]} players={players.data} idx={idx} showProj={!done} byeTeams={byeTeams} />
              ))}
              <div className="lu-row" style={{ background: 'var(--tint)' }}><span className="pn">Total</span><span className="pp"><Num value={pa.actual} /></span></div>
              <div className="lu-slot" style={{ background: 'var(--tint)' }} />
              <div className="lu-row right" style={{ background: 'var(--tint)' }}><span className="pp"><Num value={pb.actual} /></span><span className="pn">Total</span></div>
            </div>
          </div>}
          <div className="sechead"><h3>Bench</h3>{done && players.data && <span className="eyebrow">Points left on bench</span>}</div>
          <div className="grid g2e">
            <Bench m={ma} t={ta} players={players.data} idx={idx} slots={sd.league.roster_positions} done={done} />
            <Bench m={mb} t={tb} players={players.data} idx={idx} slots={sd.league.roster_positions} done={done} />
          </div>
        </section>
        <aside className="grid" style={{ alignContent: 'start' }}>
          <Notes sd={sd} ta={ta} tb={tb} ma={ma} mb={mb} week={week} players={players.data} idx={idx} />
          <History ta={ta} tb={tb} />
          <Trades ta={ta} tb={tb} sd={sd} events={moves.data?.events} players={players.data} seasons={all.data?.seasons ?? [sd]} />
        </aside>
      </div>
    </>
  );
}

function Head({ season, week }: { season: string; week: number }) {
  return <div className="pagehead"><div><div className="eyebrow"><Link to="/">Home</Link> / <Link to={`/explore/season/${season}`}>{season}</Link> / Week {week}</div><h1>Matchup</h1></div></div>;
}

function TeamHead({ t, pts, live, upcoming, right }: { t: Team; pts: { actual: number; projected: number }; live: boolean; upcoming: boolean; right?: boolean }) {
  return (
    <Link to={`/team/${t.season}/${t.rosterId}`} style={{ color: 'inherit', textAlign: right ? 'right' : 'left', textDecoration: 'none', minWidth: 0 }}>
      <div style={{ display: 'flex', flexDirection: right ? 'row-reverse' : 'row', alignItems: 'center', gap: 10 }}><TeamBadge people={t.people} size="lg" /></div>
      <div style={{ fontFamily: 'var(--head)', fontStyle: 'italic', fontWeight: 700, fontSize: 22, marginTop: 8, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t.teamName}</div>
      <div style={{ fontSize: 13, opacity: .8 }}>{teamPeopleLabel(t.people)} · {t.wins}–{t.losses}{t.ties ? `–${t.ties}` : ''}</div>
      <div className="mono" style={{ fontSize: 'clamp(30px, 7vw, 48px)', lineHeight: 1.1, marginTop: 4 }}><Num value={upcoming ? pts.projected : pts.actual} /></div>
      {(live || upcoming) && <div className="mono" style={{ fontSize: 12, opacity: .75 }}>{upcoming ? 'projected' : `proj. final ${pts.projected.toFixed(dp())}`}</div>}
    </Link>
  );
}

function PlayerCell({ pid, pts, players, idx, showProj, right, byeTeams }: { pid?: string; pts?: number; players?: Record<string, SPlayer>; idx?: LineIndex; showProj: boolean; right?: boolean; byeTeams?: Set<string> }) {
  if (!pid || pid === '0') return <div className={`lu-row empty ${right ? 'right' : ''}`}>{right && <span className="pp">—</span>}<span className="pn">Empty</span>{!right && <span className="pp">—</span>}</div>;
  const p = players?.[pid];
  const l = idx?.get(pid);
  const pos = playerPositions(players, pid)[0] ?? '';
  const meta = [pos, p?.team ?? l?.line.team, l?.line.opponent ? `vs ${l.line.opponent}` : null, (p as { injury_status?: string } | undefined)?.injury_status].filter(Boolean).join(' · ');
  const name = <Link to={`/explore/player/${pid}`} style={{ color: 'inherit' }}>{playerName(players, pid)}</Link>;
  const onBye = !!p?.team && !!byeTeams?.has(p.team) && !pts;
  const val = onBye ? <span className="pp"><span className="tag">BYE</span></span> : <span className="pp">{(pts ?? 0).toFixed(dp())}{showProj && l && <small>{l.pts.toFixed(dp())} proj</small>}</span>;
  return right
    ? <div className="lu-row right">{val}<span style={{ minWidth: 0 }}><span className="pn" style={{ display: 'block' }}>{name}</span><span className="pm" style={{ display: 'block' }}>{meta}</span></span></div>
    : <div className="lu-row"><span style={{ minWidth: 0 }}><span className="pn" style={{ display: 'block' }}>{name}</span><span className="pm" style={{ display: 'block' }}>{meta}</span></span>{val}</div>;
}

function LineRow({ slot, a, b, pa, pb, players, idx, showProj, byeTeams }: { slot: string; a?: string; b?: string; pa?: number; pb?: number; players?: Record<string, SPlayer>; idx?: LineIndex; showProj: boolean; byeTeams?: Set<string> }) {
  return (
    <>
      <PlayerCell pid={a} pts={pa} players={players} idx={idx} showProj={showProj} byeTeams={byeTeams} />
      <div className="lu-slot"><span className={`pos ${slot}`}>{SLOT_LABEL[slot] ?? slot}</span></div>
      <PlayerCell pid={b} pts={pb} players={players} idx={idx} showProj={showProj} right byeTeams={byeTeams} />
    </>
  );
}

function Bench({ m, t, players, idx, slots, done }: { m: SMatchup; t: Team; players?: Record<string, SPlayer>; idx?: LineIndex; slots: string[]; done: boolean }) {
  const bench = (m.players ?? []).filter((p) => !(m.starters ?? []).includes(p));
  const opt = done && players && m.players_points ? optimalLineup((m.players ?? []).map((id) => ({ id, positions: playerPositions(players, id), points: m.players_points![id] ?? 0 })), slots).total : null;
  return (
    <div className="card pad">
      <div className="who" style={{ marginBottom: 6 }}><TeamBadge people={t.people} size="sm" /><b>{t.teamName}</b></div>
      {opt != null && <div className="status" style={{ marginBottom: 6 }}>{opt - (m.points ?? 0) < 0.01 ? 'Perfect lineup' : `Left ${(opt - (m.points ?? 0)).toFixed(dp())} points on the bench`}</div>}
      {bench.length ? bench.sort((x, y) => (m.players_points?.[y] ?? idx?.get(y)?.pts ?? 0) - (m.players_points?.[x] ?? idx?.get(x)?.pts ?? 0)).map((pid) => (
        <div key={pid} className="ev" style={{ padding: '6px 0' }}>
          <div style={{ minWidth: 0 }}><span className={`pos ${playerPositions(players, pid)[0] ?? ''}`}>{playerPositions(players, pid)[0] ?? '?'}</span> <Link to={`/explore/player/${pid}`}>{playerName(players, pid)}</Link></div>
          <div className="mono">{(m.players_points?.[pid] ?? 0).toFixed(dp())}{!done && idx?.get(pid) ? <span className="muted"> / {idx.get(pid)!.pts.toFixed(dp())}</span> : null}</div>
        </div>
      )) : <div className="empty">No bench data.</div>}
    </div>
  );
}

function Notes({ sd, ta, tb, ma, mb, week, players, idx }: { sd: SeasonData; ta: Team; tb: Team; ma: SMatchup; mb: SMatchup; week: number; players?: Record<string, SPlayer>; idx?: LineIndex }) {
  const notes: string[] = [];
  const team = (pid: string) => players?.[pid]?.team ?? idx?.get(pid)?.line.team;
  const opp = (pid: string) => idx?.get(pid)?.line.opponent;
  const sa = (ma.starters ?? []).filter((p) => p && p !== '0'), sb = (mb.starters ?? []).filter((p) => p && p !== '0');
  for (const x of sa) for (const y of sb) {
    if (team(x) && team(x) === team(y)) notes.push(`${playerName(players, x)} and ${playerName(players, y)} both play for ${team(x)}.`);
    else if (opp(x) && opp(x) === team(y)) notes.push(`${playerName(players, x)} (${team(x)}) and ${playerName(players, y)} (${team(y)}) are in the same NFL game.`);
  }
  void sd; void week;
  return (
    <section className="card pad">
      <h3>Matchup notes</h3>
      {notes.length ? notes.slice(0, 8).map((n, i) => <div key={i} className="ev" style={{ fontSize: 14 }}>{n}</div>) : <div className="muted" style={{ fontSize: 14, marginTop: 6 }}>{idx ? 'No starters share an NFL team or game this week.' : 'Opponent details load with Sleeper projections.'}</div>}
      <div className="muted" style={{ fontSize: 12.5, marginTop: 6 }}><People ids={ta.people} plain /> vs <People ids={tb.people} plain /></div>
    </section>
  );
}

function History({ ta, tb }: { ta: Team; tb: Team }) {
  const all = useAll();
  const h = headToHead(ta.people[0], tb.people[0], all.data?.games ?? []);
  const fin = h.games.filter((g) => g.final);
  const last = fin[fin.length - 1];
  const fmt = (x: [number, number, number]) => `${x[0]}–${x[1]}${x[2] ? `–${x[2]}` : ''}`;
  return (
    <section className="card pad">
      <h3>Head-to-head</h3>
      {all.data ? (
        <>
          <div className="stat" style={{ marginTop: 8 }}>
            <div><b>{fmt(h.reg)}</b><span>{teamPeopleLabel(ta.people)} reg. season</span></div>
            <div><b>{h.post[0] + h.post[1] + h.post[2] ? fmt(h.post) : '—'}</b><span>Postseason</span></div>
          </div>
          {last && <div className="ev" style={{ fontSize: 14 }}><div><div className="what">Last meeting</div><div className="when">{last.season} Week {last.weeks.join('–')}: {last.a.points.toFixed(dp())}–{last.b.points.toFixed(dp())} {last.a.points > last.b.points ? teamPeopleLabel(last.a.people) : teamPeopleLabel(last.b.people)} won</div></div>{last.type === 'regular' && <Link className="mono" to={matchupLink(last.season, last.weeks[0], last.id.split('-').pop()!)} style={{ fontSize: 12 }}>›</Link>}</div>}
          <Link to={h2hLink(ta.people, tb.people)} className="eyebrow">Full history ›</Link>
        </>
      ) : <Skeleton rows={2} h={30} />}
    </section>
  );
}

function Trades({ ta, tb, sd, events, players, seasons }: { ta: Team; tb: Team; sd: SeasonData; events?: import('../lib/moves').MoveEvent[]; players?: Record<string, SPlayer>; seasons: SeasonData[] }) {
  if (!events) return null;
  // roster slots can change hands between seasons, so match by the managers who held them at the time
  const isMgr = (season: string, rid: number | null, t: Team) => rid != null && !!seasons.find((s) => s.season === season)?.teams.find((x) => x.rosterId === rid)?.people.some((p) => t.people.includes(p));
  const between = events.filter((e) => e.kind === 'trade' && e.legs.some((l) => isMgr(e.season, l.from, ta) && isMgr(e.season, l.to, tb)) && e.legs.some((l) => isMgr(e.season, l.from, tb) && isMgr(e.season, l.to, ta)));
  const former = (to: Team, from: Team) => events.flatMap((e) => e.legs.filter((l) => l.asset.startsWith('player:') && isMgr(e.season, l.from, from) && isMgr(e.season, l.to, to)).map((l) => l.asset.slice(7)));
  const onA = new Set(sd.rosters.find((r) => r.roster_id === ta.rosterId)?.players ?? []), onB = new Set(sd.rosters.find((r) => r.roster_id === tb.rosterId)?.players ?? []);
  const revengeA = [...new Set(former(ta, tb))].filter((p) => onA.has(p)), revengeB = [...new Set(former(tb, ta))].filter((p) => onB.has(p));
  return (
    <section className="card pad">
      <h3>Trade ties</h3>
      <div className="status" style={{ margin: '6px 0' }}>{between.length} trade{between.length === 1 ? '' : 's'} between these two</div>
      {between.slice(-3).reverse().map((e) => <div key={e.id} className="ev" style={{ fontSize: 13.5 }}><span>Trade · {e.season} Wk {e.leg}</span><Link to={`/explore/trade/${e.id}`}>tree ›</Link></div>)}
      {[...revengeA.map((p) => [p, ta, tb] as const), ...revengeB.map((p) => [p, tb, ta] as const)].map(([p, now, was]) => (
        <div key={p} className="ev" style={{ fontSize: 13.5 }}><span><Link to={`/explore/player/${p}`}>{playerName(players, p)}</Link> faces his old team: now {teamPeopleLabel(now.people)}, came from {teamPeopleLabel(was.people)}.</span></div>
      ))}
    </section>
  );
}
