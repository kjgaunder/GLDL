import type { ReactNode } from 'react';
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
  // each starter's GLDL average before this week, to show whether this week was above or below his norm
  const avg = new Map<string, number>();
  if (moves.data) for (const pid of [...(ma.starters ?? []), ...(mb.starters ?? [])]) { if (!pid || pid === '0') continue; const xs = moves.data.wr.filter((w) => w.season === season && w.week < week && w.players.includes(pid)).map((w) => w.pp[pid] ?? 0).filter((x) => x > 0); if (xs.length) avg.set(pid, xs.reduce((a, b) => a + b, 0) / xs.length); }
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

      {(ma.starters?.length || mb.starters?.length) ? <KeyMoments ta={ta} tb={tb} ma={ma} mb={mb} players={players.data} idx={idx} slots={slots} all={sd.league.roster_positions} done={done} /> : null}
      <div className="grid g2" style={{ marginTop: 16 }}>
        <section>
          <div className="sechead"><h2>Starting lineups</h2><span className="eyebrow">{done ? 'Final points' : 'Points · projection'}</span></div>
          {!(ma.starters?.length || mb.starters?.length) ? <div className="card empty">Sleeper didn’t send lineups for this week{isFixtureMode() ? ' (the offline preview only has team totals)' : ''}.</div> : <div className="card" style={{ overflow: 'hidden' }}>
            <div className="lineups">
              {slots.map((slot, i) => (
                <LineRow key={i} slot={slot} a={ma.starters?.[i]} b={mb.starters?.[i]} pa={ma.starters_points?.[i]} pb={mb.starters_points?.[i]} players={players.data} idx={idx} showProj={!done} byeTeams={byeTeams} avg={avg} />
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
          <Notes sd={sd} ta={ta} tb={tb} ma={ma} mb={mb} week={week} players={players.data} idx={idx} byeTeams={byeTeams} done={done} />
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

function PlayerCell({ pid, pts, players, idx, showProj, right, byeTeams, avg }: { pid?: string; pts?: number; players?: Record<string, SPlayer>; idx?: LineIndex; showProj: boolean; right?: boolean; byeTeams?: Set<string>; avg?: number }) {
  if (!pid || pid === '0') return <div className={`lu-row empty ${right ? 'right' : ''}`}>{right && <span className="pp">—</span>}<span className="pn">Empty</span>{!right && <span className="pp">—</span>}</div>;
  const p = players?.[pid];
  const l = idx?.get(pid);
  const pos = playerPositions(players, pid)[0] ?? '';
  const meta = [pos, p?.team ?? l?.line.team, l?.line.opponent ? `vs ${l.line.opponent}` : null, (p as { injury_status?: string } | undefined)?.injury_status, avg != null ? `avg ${avg.toFixed(dp())}` : null].filter(Boolean).join(' · ');
  const name = <Link to={`/explore/player/${pid}`} style={{ color: 'inherit' }}>{playerName(players, pid)}</Link>;
  const onBye = !!p?.team && !!byeTeams?.has(p.team) && !pts;
  const val = onBye ? <span className="pp"><span className="tag">BYE</span></span> : <span className="pp">{(pts ?? 0).toFixed(dp())}{showProj && l && <small>{l.pts.toFixed(dp())} proj</small>}</span>;
  return right
    ? <div className="lu-row right">{val}<span style={{ minWidth: 0 }}><span className="pn" style={{ display: 'block' }}>{name}</span><span className="pm" style={{ display: 'block' }}>{meta}</span></span></div>
    : <div className="lu-row"><span style={{ minWidth: 0 }}><span className="pn" style={{ display: 'block' }}>{name}</span><span className="pm" style={{ display: 'block' }}>{meta}</span></span>{val}</div>;
}

function LineRow({ slot, a, b, pa, pb, players, idx, showProj, byeTeams, avg }: { slot: string; a?: string; b?: string; pa?: number; pb?: number; players?: Record<string, SPlayer>; idx?: LineIndex; showProj: boolean; byeTeams?: Set<string>; avg?: Map<string, number> }) {
  return (
    <>
      <PlayerCell pid={a} pts={pa} players={players} idx={idx} showProj={showProj} byeTeams={byeTeams} avg={a ? avg?.get(a) : undefined} />
      <div className="lu-slot"><span className={`pos ${slot}`}>{SLOT_LABEL[slot] ?? slot}</span></div>
      <PlayerCell pid={b} pts={pb} players={players} idx={idx} showProj={showProj} right byeTeams={byeTeams} avg={b ? avg?.get(b) : undefined} />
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

function Notes({ sd, ta, tb, ma, mb, week, players, idx, byeTeams, done }: { sd: SeasonData; ta: Team; tb: Team; ma: SMatchup; mb: SMatchup; week: number; players?: Record<string, SPlayer>; idx?: LineIndex; byeTeams?: Set<string>; done?: boolean }) {
  const notes: ReactNode[] = [];
  const team = (pid: string) => players?.[pid]?.team ?? idx?.get(pid)?.line.team;
  const opp = (pid: string) => idx?.get(pid)?.line.opponent;
  const pos = (pid: string) => playerPositions(players, pid)[0];
  const L = (pid: string) => <Link to={`/explore/player/${pid}`}>{playerName(players, pid)}</Link>;
  const sa = (ma.starters ?? []).filter((p) => p && p !== '0'), sb = (mb.starters ?? []).filter((p) => p && p !== '0');
  const side = [[ta, ma, sa], [tb, mb, sb]] as const;
  // players on the same NFL team or in the same NFL game, across the two lineups
  for (const x of sa) for (const y of sb) {
    if (team(x) && team(x) === team(y)) notes.push(<>{L(x)} and {L(y)} both play for {team(x)}: one offense, two GLDL teams.</>);
    else if (opp(x) && opp(x) === team(y)) notes.push(<>{L(x)} ({team(x)}) and {L(y)} ({team(y)}) are in the same NFL game{pos(x) === 'DEF' || pos(y) === 'DEF' ? ', and one is a defense facing the other' : ''}.</>);
  }
  for (const [t, m, st] of side) {
    // stacks: a QB with his own receivers on the same GLDL lineup
    for (const q of st.filter((p) => pos(p) === 'QB')) { const mates = st.filter((p) => p !== q && ['WR', 'TE', 'RB'].includes(pos(p) ?? '') && team(p) && team(p) === team(q)); if (mates.length) notes.push(<>{teamPeopleLabel(t.people)} is stacking {L(q)} with {mates.map((p, i) => <span key={p}>{i > 0 && ', '}{L(p)}</span>)} ({team(q)}).</>); }
    // lineup problems: empty slots, players on bye, players ruled out
    const empty = (m.starters ?? []).filter((p) => !p || p === '0').length;
    if (empty) notes.push(<>{teamPeopleLabel(t.people)} has {empty} empty starting spot{empty > 1 ? 's' : ''}.</>);
    for (const p of st) { const tm = team(p); if (tm && byeTeams?.has(tm) && !(m.players_points?.[p])) notes.push(<>{L(p)} is starting for {teamPeopleLabel(t.people)} on a bye week.</>); }
    if (!done) for (const p of st) { const inj = players?.[p]?.injury_status; if (inj && ['Out', 'IR', 'Doubtful', 'Suspended'].includes(inj)) notes.push(<>{L(p)} is listed {inj} and starting for {teamPeopleLabel(t.people)}.</>); }
  }
  void sd; void week;
  return (
    <section className="card pad">
      <h3>Matchup notes</h3>
      {notes.length ? notes.slice(0, 10).map((n, i) => <div key={i} className="ev" style={{ fontSize: 14 }}><div>{n}</div></div>) : <div className="muted" style={{ fontSize: 14, marginTop: 6 }}>{idx ? 'No shared NFL teams, stacks or lineup problems this week.' : 'Opponent details load from Sleeper’s weekly stats.'}</div>}
      <div className="muted" style={{ fontSize: 12.5, marginTop: 6 }}><People ids={ta.people} /> vs <People ids={tb.people} /></div>
    </section>
  );
}

/** The story of the game: who carried each side, the swing player, bench mistakes, and a position-by-position battle. */
function KeyMoments({ ta, tb, ma, mb, players, idx, slots, all, done }: { ta: Team; tb: Team; ma: SMatchup; mb: SMatchup; players?: Record<string, SPlayer>; idx?: LineIndex; slots: string[]; all: string[]; done: boolean }) {
  const pts = (m: SMatchup, p: string) => (done ? m.players_points?.[p] ?? 0 : idx?.get(p)?.pts ?? 0);
  const L = (pid: string) => <Link to={`/explore/player/${pid}`}>{playerName(players, pid)}</Link>;
  const total = (m: SMatchup) => (done ? m.points ?? 0 : (m.starters ?? []).reduce((t, p) => t + (p && p !== '0' ? pts(m, p) : 0), 0));
  const sides = [{ t: ta, m: ma }, { t: tb, m: mb }].map((x) => {
    const st = (x.m.starters ?? []).filter((p) => p && p !== '0');
    const top = [...st].sort((a, b) => pts(x.m, b) - pts(x.m, a));
    const opt = done && players && x.m.players_points ? optimalLineup((x.m.players ?? []).map((id) => ({ id, positions: playerPositions(players, id), points: x.m.players_points![id] ?? 0 })), all).total : null;
    // best single bench swap: a bench player who outscored a starter he could have replaced
    let swap: { in: string; out: string; gain: number } | null = null;
    if (done && players) for (const b of (x.m.players ?? []).filter((p) => !st.includes(p))) for (const [i, s] of (x.m.starters ?? []).entries()) {
      if (!s || s === '0') continue; const slot = slots[i]; const ok = slot === 'FLEX' ? ['RB', 'WR', 'TE'] : slot === 'SUPER_FLEX' ? ['QB', 'RB', 'WR', 'TE'] : [slot];
      if (!playerPositions(players, b).some((q) => ok.includes(q))) continue; const g = pts(x.m, b) - pts(x.m, s); if (g > 0 && (!swap || g > swap.gain)) swap = { in: b, out: s, gain: g };
    }
    return { ...x, st, top, total: total(x.m), opt, swap };
  });
  const [A, B] = sides; const lead = A.total >= B.total ? A : B, trail = lead === A ? B : A; const marginPts = lead.total - trail.total;
  const swing = done && marginPts > 0 ? lead.top.find((p) => pts(lead.m, p) > marginPts) : undefined;
  const flip = done ? sides.find((x) => x !== lead && x.opt != null && x.opt > lead.total) : undefined;
  const groups = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'];
  const byPos = (x: typeof A) => Object.fromEntries(groups.map((g) => [g, x.st.filter((p) => playerPositions(players, p)[0] === g).reduce((t, p) => t + pts(x.m, p), 0)]));
  const pa = byPos(A), pb = byPos(B);
  return (
    <section style={{ marginTop: 14 }}>
      <div className="sechead"><h2>{done ? 'Key moments' : 'What to watch'}</h2></div>
      <div className="km-grid">
        {sides.map((x) => x.top[0] && (
          <div key={x.t.key} className="card pad km"><div className="eyebrow">{done ? 'Carried' : 'Projected leader'} · {teamPeopleLabel(x.t.people)}</div><div><b>{L(x.top[0])}</b> <span className="mono">{pts(x.m, x.top[0]).toFixed(dp())}</span></div>{x.top[1] && <div className="small muted">then {L(x.top[1])} {pts(x.m, x.top[1]).toFixed(dp())}</div>}</div>
        ))}
        {swing && <div className="card pad km"><div className="eyebrow">Difference maker</div><div>{L(swing)} scored {pts(lead.m, swing).toFixed(dp())} for {teamPeopleLabel(lead.t.people)}, more than the {marginPts.toFixed(dp())}-point margin.</div></div>}
        {done && sides.map((x) => x.swap && <div key={'s' + x.t.key} className="card pad km"><div className="eyebrow">Bench call · {teamPeopleLabel(x.t.people)}</div><div>Starting {L(x.swap.in)} over {L(x.swap.out)} was worth +{x.swap.gain.toFixed(dp())}.{x.opt != null && x.opt - x.total > 0.01 ? ` Best possible lineup: ${x.opt.toFixed(dp())}.` : ''}</div></div>)}
        {flip && <div className="card pad km km-alert"><div className="eyebrow">Should have won</div><div>{teamPeopleLabel(flip.t.people)}’s best lineup ({flip.opt!.toFixed(dp())}) beats the {lead.total.toFixed(dp())} that won it.</div></div>}
      </div>
      <div className="card pad" style={{ marginTop: 8 }}>
        <div className="eyebrow" style={{ marginBottom: 6 }}>Position battle{done ? '' : ' (projected)'}</div>
        {groups.filter((g) => pa[g] || pb[g]).map((g) => { const tot = Math.max(1, pa[g] + pb[g]); return (
          <div key={g} className="pb-row"><span className="mono">{pa[g].toFixed(dp())}</span><span className="pb-bar"><i style={{ width: `${(pa[g] / tot) * 100}%` }} className={pa[g] >= pb[g] ? 'w' : ''} /><b className={`pos ${g}`}>{g}</b><i style={{ width: `${(pb[g] / tot) * 100}%` }} className={pb[g] > pa[g] ? 'w' : ''} /></span><span className="mono">{pb[g].toFixed(dp())}</span></div>); })}
        <div className="small muted" style={{ marginTop: 4 }}>Points by position from starters, flex spots counted by each player’s position. Left: {teamPeopleLabel(ta.people)} · right: {teamPeopleLabel(tb.people)}.</div>
      </div>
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
