import { useState, type ReactNode } from 'react';
import { useLeaguePicks } from '../lib/leaguePicks';
import { LeaguePicksCard } from '../components/LeaguePicks';
import { useByes } from '../lib/byes';
import { num, lineDecimals, scoreLine } from '../lib/format';
import { useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useLeague } from '../lib/context';
import { useAsync } from '../lib/hooks';
import { sleeper, type SMatchup, type SPlayer, type SStatLine } from '../lib/sleeper';
import { useAll, useMoves, usePlayers } from './exploreData';
import { playerName, playerPositions } from '../lib/allData';
import { lineIndex, teamProjection, type LineIndex } from '../lib/weekdata';
import { optimalLineup } from '../lib/analytics';
import { teamPeopleLabel, shortTeam, type SeasonData, type Team, weekStarted } from '../lib/model';
import { winChance } from '../lib/scoring';
import { liveOdds } from '../lib/matchodds';
import { leftToPlay, playerState, teamStatus, useMyPerson, type NflState } from '../lib/gameday';
import { NeedToWin } from '../components/NeedToWin';
import { Storylines, useStoryCtx } from '../components/Storylines';
import { gameStories, previewStories, statGameStories } from '../lib/stories';
import { NemesisWatch } from '../components/NemesisWatch';
import type { SideStarter } from '../lib/needToWin';
import { isFixtureMode } from '../lib/fixtures';
import { Num, Skeleton, TeamBadge, teamColor, initials } from '../components/kit';
import { DataStatus, People, ProjToggle, h2hLink } from '../components/ui';
import { Related } from '../components/nav';
import { showProj } from '../components/prefs';
import { JSection, JumpCards } from '../components/JumpCards';
import { Decisions, WhatIf, Momentum, Performance, SeriesHistory, PositionScoring, ScoringDepth, leadLine, sides } from './MatchupTabs';
import { ShareButton } from '../components/ShareButton';

const SLOT_LABEL: Record<string, string> = { SUPER_FLEX: 'WRTQ', FLEX: 'WRT', REC_FLEX: 'WT', WRRB_FLEX: 'WR' };

export function useSeasonWeek(season: string, week: number) {
  const { current, games, week: nowWeek } = useLeague();
  const all = useAll();
  const isCurrent = current.data?.season === season;
  const sd: SeasonData | undefined = isCurrent ? current.data : all.data?.seasons.find((s) => s.season === season);
  const raw: SMatchup[] | undefined = isCurrent ? games.data?.raw[week] : all.data?.raw[season]?.raw[week];
  // live only after kickoff: before then the current week's lineups are all zeros and the game is upcoming
  const started = weekStarted(raw);
  const live = isCurrent && week === nowWeek && started;
  const upcoming = isCurrent && (week > nowWeek || (week === nowWeek && !started));
  return { sd, raw, live, upcoming, all, loading: !sd || !raw, isCurrent, states: [current, games, all] };
}

function NeedFor({ ma, mb, ta, tb, idx, players, nfl, live, scoring }: { ma: SMatchup; mb: SMatchup; ta: Team; tb: Team; idx: LineIndex; players?: Record<string, SPlayer>; nfl: Map<string, NflState>; live: boolean; scoring: Record<string, number> }) {
  const [me] = useMyPerson();
  const [flip, setFlip] = useState<boolean | null>(null);
  const bFirst = flip ?? (!!me && tb.people.includes(me as never) && !ta.people.includes(me as never));
  const side = (m: SMatchup): SideStarter[] => (m.starters ?? []).filter((p) => p && p !== '0').map((pid) => {
    const isDef = /^[A-Z]{2,3}$/.test(pid); const team = isDef ? pid : players?.[pid]?.team ?? '';
    return { pid, pos: isDef ? 'DEF' : playerPositions(players, pid)[0] ?? '', pts: live ? m.players_points?.[pid] ?? 0 : 0, proj: idx.get(pid)?.pts ?? null, done: live && nfl.get(team) === 'done' };
  });
  const [x, y, tx, ty] = bFirst ? [mb, ma, tb, ta] : [ma, mb, ta, tb];
  return (
    <div>
      <NeedToWin mine={side(x)} theirs={side(y)} myName={teamPeopleLabel(tx.people)} theirName={teamPeopleLabel(ty.people)} scoring={scoring} name={(pid) => playerName(players, pid)} />
      <button className="chip" style={{ margin: '0 0 10px' }} onClick={() => setFlip(!bFirst)}>Show it for {teamPeopleLabel(ty.people)}</button>
      <Link className="chip" style={{ margin: '0 0 10px 6px' }} to={`/kickoff?tab=boom&p=${(x.starters ?? []).filter((p) => p && p !== '0').slice(0, 2).join(',')}`}>Boom or bust for starters ›</Link>
    </div>
  );
}

/** The story engine for this game: why it ended the way it did, or the storylines going in. */
function GameStory({ season, week, ridA, ridB, mid, done, lines }: { season: string; week: number; ridA: number; ridB: number; mid: string; done: boolean; lines?: SStatLine[] | null }) {
  const { C, loadingMore } = useStoryCtx();
  const items = useMemo(() => {
    if (!C) return null;
    if (!done) return previewStories(C, season, week, ridA, ridB);
    const id = `${season}-w${week}-${mid}`;
    const st = lines?.length ? new Map([[week, new Map(lines.map((l) => [l.player_id, l.stats ?? {}]))]]) : null;
    return [...gameStories(C, id), ...(st ? statGameStories(C, id, st) : [])].sort((a, b) => b.weight - a.weight);
  }, [C, done, season, week, mid, ridA, ridB, lines]);
  return <Storylines items={items} max={6} title={done ? 'Why it ended this way' : 'Storylines going in'} loading={done && loadingMore} />;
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
  // projections for finished weeks too, so Overview can compare points with what was expected
  const projLines = useAsync(() => (wantProj ? Promise.resolve(null) : sleeper.projections(season, week).then((r) => r.data).catch(() => null)), [season, week, wantProj]);
  const projIdx: LineIndex | undefined = useMemo(() => (wantProj ? idx : sd && projLines.data?.length ? lineIndex(projLines.data, sd.league.scoring_settings ?? {}) : undefined), [wantProj, idx, projLines.data, sd]);
  const pair = raw?.filter((m) => String(m.matchup_id) === mid) ?? [];
  const sched = useAsync(() => sleeper.schedule(season).then((r) => r.data), [season], live ? { visibleMs: 5 * 60_000 } : undefined);
  const nfl = useMemo(() => teamStatus(sched.data ?? undefined, week), [sched.data, week]);
  const leaguePicks = useLeaguePicks(season, week);
  if (!sd || !raw) return <><Head season={season} week={week} /><DataStatus states={states} /><Skeleton rows={6} /></>;
  if (pair.length !== 2) return <><Head season={season} week={week} /><div className="card empty">This matchup isn’t in Sleeper’s data for that week.</div></>;
  const [ma, mb] = pair;
  const ta = sd.teams.find((t) => t.rosterId === ma.roster_id)!, tb = sd.teams.find((t) => t.rosterId === mb.roster_id)!;
  const pa = teamProjection(ma, idx, live, upcoming), pb = teamProjection(mb, idx, live, upcoming);
  const done = !live && !upcoming;
  // win chance only when both sides have a projection; otherwise the bar and percent are hidden
  const wa: number | null = done ? (pa.actual > pb.actual ? 1 : pa.actual < pb.actual ? 0 : 0.5) : pa.projected == null || pb.projected == null ? null : upcoming ? winChance(pa.projected, pb.projected) : liveOdds(pa.actual, pa.projected, pb.actual, pb.projected).pctA;
  const slots = sd.league.roster_positions.filter((p) => p !== 'BN');
  // each starter's GLDL average before this week, to show whether this week was above or below his norm
  const avg = new Map<string, number>();
  if (moves.data) for (const pid of [...(ma.starters ?? []), ...(mb.starters ?? [])]) { if (!pid || pid === '0') continue; const xs = moves.data.wr.filter((w) => w.season === season && w.week < week && w.players.includes(pid)).map((w) => w.pp[pid] ?? 0).filter((x) => x > 0); if (xs.length) avg.set(pid, xs.reduce((a, b) => a + b, 0) / xs.length); }
  return (
    <>
      <Head season={season} week={week} />
      <section className="hero rise" data-crumb={`Wk ${week}: ${teamPeopleLabel(ta.people)} vs ${teamPeopleLabel(tb.people)}`}>
        <div className="eyebrow">{season} · Week {week} · {live ? 'Live' : upcoming ? 'Preview' : 'Final'}</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) auto minmax(0,1fr)', gap: 12, alignItems: 'center', marginTop: 10 }}>
          {(() => {
            // both big scores with the same decimals, enough that they and the margin under them agree (audit, Dec 2026)
            const dec = upcoming ? (pa.projected != null && pb.projected != null ? lineDecimals(pa.projected, pb.projected) : undefined) : lineDecimals(pa.actual, pb.actual);
            // each side's last five results going into this week
            const form = (t: Team) => (all.data?.games ?? []).filter((g) => g.season === season && g.final && g.weeks[0] < week && (g.a.rosterId === t.rosterId || g.b.rosterId === t.rosterId)).sort((x, y) => x.weeks[0] - y.weeks[0]).slice(-5)
              .map((g) => { const me = g.a.rosterId === t.rosterId ? g.a : g.b, op = me === g.a ? g.b : g.a; return { r: me.points > op.points ? 'W' : me.points < op.points ? 'L' : 'T', w: g.weeks[0], vs: teamPeopleLabel(op.people) }; });
            return <>
              <TeamHead t={ta} pts={pa} live={live} upcoming={upcoming} dec={dec} form={form(ta)} />
              <div className="mono" style={{ opacity: .7 }}>vs</div>
              <TeamHead t={tb} pts={pb} live={live} upcoming={upcoming} dec={dec} form={form(tb)} right />
            </>;
          })()}
        </div>
        {(() => { const [A, B] = sides(ta, tb, ma, mb); const l = leadLine(A, B, pa, pb, done, upcoming); return l ? <div className="hero-lead">{l}</div> : null; })()}
        <div className="hero-share"><ShareButton light make={() => {
          const [A, B] = sides(ta, tb, ma, mb); const l = leadLine(A, B, pa, pb, done, upcoming);
          const sl = !upcoming ? scoreLine(pa.actual, pb.actual) : null;
          const side = (t: Team, score: string | undefined, win: boolean) => ({ name: t.teamName, sub: `${teamPeopleLabel(t.people)} · ${t.wins}–${t.losses}${t.ties ? `–${t.ties}` : ''}`, score, win, color: teamColor(t.people), initials: initials(t.people) });
          return { kicker: `${season} · Week ${week} · ${done ? 'Final' : live ? 'Live' : 'Preview'}`, title: l ?? `${shortTeam(ta.people)} vs ${shortTeam(tb.people)}`,
            sides: [side(ta, sl?.a, done && pa.actual > pb.actual), side(tb, sl?.b, done && pb.actual > pa.actual)], file: `GLDL ${season} Week ${week} ${shortTeam(ta.people)} vs ${shortTeam(tb.people)}` };
        }} /></div>
        {wa != null && (done || showProj()) && <><div className="wbar" style={{ height: 8, marginTop: 14 }}><i style={{ width: `${wa * 100}%` }} /><i style={{ width: `${(1 - wa) * 100}%` }} /></div>
        <div className="wlab" style={{ color: '#fffcf1', opacity: .8 }}><span>{done ? (wa === 1 ? 'Won' : wa === 0 ? 'Lost' : 'Tied') : `${Math.round(wa * 100)}% win chance`}</span><span>{done ? (wa === 0 ? 'Won' : wa === 1 ? 'Lost' : 'Tied') : `${Math.round((1 - wa) * 100)}%`}</span></div></>}
        {live && (() => { const la = leftToPlay(ma, players.data, nfl), lb = leftToPlay(mb, players.data, nfl); return la && lb ? (
          <div className="ltp hero-ltp">{[la, lb].map((x, i) => <span key={i} className={i ? 'r' : ''}><b>{x.left}</b> yet to play{x.live ? <> · <b>{x.live}</b> playing</> : null}<span className="ltp-pos">{Object.entries(x.byPos).map(([p, n]) => <span key={p} className={`pos ${p}`}>{n > 1 ? `${n} ` : ''}{p}</span>)}</span></span>)}</div>
        ) : null; })()}
        {!done && <div style={{ marginTop: 8 }}><ProjToggle /></div>}
        {!done && showProj() && <div className="mono" style={{ fontSize: 11, opacity: .7, marginTop: 6 }}>Projections: RotoWire via Sleeper, scored with GLDL settings. Win chance allows about a 25-point swing at kickoff and narrows as players finish.</div>}
      </section>

      <JumpCards label="Parts of this matchup" items={[
        { id: 'overview', title: done ? 'Why it ended this way' : 'Storylines', sub: done ? 'Difference makers, luck, history' : 'Series, form, what to watch' },
        { id: 'lineups', title: 'Lineups', sub: 'Slot by slot, benches' },
        { id: 'performance', title: 'Performance', sub: done ? 'Who beat their projection' : 'Projections by position' },
        { id: 'decisions', title: 'Lineup calls', sub: done ? 'Bench points, best lineup' : 'Start/sit help' },
        { id: 'momentum', title: 'Momentum', sub: 'Who scored when' },
        { id: 'whatif', title: 'What if', sub: 'Swap players, see the result' },
        { id: 'history', title: 'History', sub: 'Every meeting, trades between them' },
      ]} />
      <JSection id="overview" title={done ? 'Why it ended this way' : 'Storylines going in'} eager>{(() => { const [A, B] = sides(ta, tb, ma, mb); const has = A.starters.length || B.starters.length; return (
        <div className="m-pane">
          <LeaguePicksCard picks={leaguePicks} a={ta} b={tb} week={week} winner={done ? (pa.actual > pb.actual ? ta : pb.actual > pa.actual ? tb : null) : null} />
          <GameStory season={season} week={week} ridA={ta.rosterId} ridB={tb.rosterId} mid={mid} done={done} lines={done ? lines.data : null} />
          {!done && has && all.data ? <NemesisWatch games={all.data.games} raw={all.data.raw} a={{ people: ta.people, starters: ma.starters ?? [] }} b={{ people: tb.people, starters: mb.starters ?? [] }} before={{ season: sd.season, week }} players={players.data} /> : null}
          {!done && has && idx ? <NeedFor ma={ma} mb={mb} ta={ta} tb={tb} idx={idx} players={players.data} nfl={nfl} live={live} scoring={sd.league.scoring_settings ?? {}} /> : null}
          {has ? <div className="grid g2">
            <PositionScoring A={A} B={B} players={players.data} proj={projIdx} upcoming={upcoming} />
            <div>
              {!upcoming && <ScoringDepth A={A} B={B} proj={projIdx} />}
              <Notes sd={sd} ta={ta} tb={tb} ma={ma} mb={mb} week={week} players={players.data} idx={idx} byeTeams={byeTeams} done={done} />
            </div>
          </div> : <div className="card empty">Sleeper didn’t send lineups for this week{isFixtureMode() ? ' (the offline preview only has team totals)' : ''}, so there’s no position breakdown.</div>}
          {has ? <KeyMoments ta={ta} tb={tb} ma={ma} mb={mb} players={players.data} idx={idx} slots={slots} all={sd.league.roster_positions} done={done} /> : null}
        </div>
      ); })()}</JSection>
      <JSection id="lineups" cap={900} capWhat="Show both full lineups" title="Lineups"><section className="m-pane">
          {(ma.starters?.length || mb.starters?.length) ? <Formations ta={ta} tb={tb} ma={ma} mb={mb} slots={slots} allSlots={sd.league.roster_positions} players={players.data} idx={idx} upcoming={upcoming} done={done} nfl={nfl} byeTeams={byeTeams} irFor={(rid) => (live || upcoming ? sd.rosters.find((r) => r.roster_id === rid)?.reserve ?? [] : null)} /> : null}
          <div className="sechead"><h2>{(ma.starters?.length || mb.starters?.length) ? 'Slot by slot' : 'Starting lineups'}</h2><span className="eyebrow">{done ? 'Final points' : 'Points · projection'}</span></div>
          {!(ma.starters?.length || mb.starters?.length) ? <div className="card empty">Sleeper didn’t send lineups for this week{isFixtureMode() ? ' (the offline preview only has team totals)' : ''}.</div> : <div className="card" style={{ overflow: 'hidden' }}>
            <div className="lineups">
              {slots.map((slot, i) => (
                <LineRow key={i} slot={slot} a={ma.starters?.[i]} b={mb.starters?.[i]} pa={ma.starters_points?.[i]} pb={mb.starters_points?.[i]} players={players.data} idx={idx} showProj={!done && showProj()} byeTeams={byeTeams} avg={avg} />
              ))}
              <div className="lu-row" style={{ background: 'var(--tint)' }}><span className="pn">Total</span><span className="pp"><Num value={pa.actual} /></span></div>
              <div className="lu-slot" style={{ background: 'var(--tint)' }} />
              <div className="lu-row right" style={{ background: 'var(--tint)' }}><span className="pp"><Num value={pb.actual} /></span><span className="pn">Total</span></div>
            </div>
          </div>}
          {!(ma.starters?.length || mb.starters?.length) && <>
            <div className="sechead"><h3>Bench</h3>{done && players.data && <span className="eyebrow">Points left on bench</span>}</div>
            <div className="grid g2e">
              <Bench m={ma} t={ta} players={players.data} idx={idx} slots={sd.league.roster_positions} done={done} />
              <Bench m={mb} t={tb} players={players.data} idx={idx} slots={sd.league.roster_positions} done={done} />
            </div>
          </>}
      </section></JSection>
      <JSection id="performance" cap={800} title="Performance">{(() => { const [A, B] = sides(ta, tb, ma, mb); return <div className="m-pane"><Performance A={A} B={B} players={players.data} proj={projIdx} upcoming={upcoming} /></div>; })()}</JSection>
      <JSection id="decisions" cap={800} title="Lineup calls">{(() => { const [A, B] = sides(ta, tb, ma, mb); return <div className="m-pane"><Decisions A={A} B={B} players={players.data} slots={slots} allSlots={sd.league.roster_positions} upcoming={upcoming} done={done} /></div>; })()}</JSection>
      <JSection id="momentum" title="Momentum">{(() => { const [A, B] = sides(ta, tb, ma, mb); return <div className="m-pane"><Momentum A={A} B={B} players={players.data} idx={idx} games={sched.data} week={week} upcoming={upcoming} loading={sched.loading} /></div>; })()}</JSection>
      <JSection id="whatif" cap={800} title="What if">{(() => { const [A, B] = sides(ta, tb, ma, mb); return <div className="m-pane"><WhatIf A={A} B={B} players={players.data} proj={projIdx} slots={slots} allSlots={sd.league.roster_positions} upcoming={upcoming} done={done} /></div>; })()}</JSection>
      <JSection id="history" cap={700} capWhat="Show the full history" title="History"><div className="m-pane">
        {(() => { const [A, B] = sides(ta, tb, ma, mb); return <SeriesHistory A={A} B={B} games={all.data?.games} season={season} week={week} loading={!all.data} />; })()}
        <Trades ta={ta} tb={tb} sd={sd} events={moves.data?.events} players={players.data} seasons={all.data?.seasons ?? [sd]} />
      </div></JSection>
      {/* related: both teams, the whole rivalry, the rest of the week */}
      <Related items={[
        { to: `/team/${season}/${ta.rosterId}`, title: teamPeopleLabel(ta.people), sub: `${season} team page` },
        { to: `/team/${season}/${tb.rosterId}`, title: teamPeopleLabel(tb.people), sub: `${season} team page` },
        { to: h2hLink(ta.people, tb.people), title: 'Head-to-head', sub: 'Every game between these managers' },
        { to: `/scores?season=${season}&week=${week}`, title: `Week ${week} scores`, sub: 'The rest of the week' },
        done ? { to: `/league/around?tab=recap&season=${season}&week=${week}`, title: `Week ${week} recap`, sub: 'League Wrap for the week' } : null,
      ]} />
    </>
  );
}

// ---- Lineups as an NFL formation: receivers and tight ends on the line, quarterbacks in the backfield,
// running backs behind them, kicker and defense below. Flex players line up by their real position.
interface FCard { key: string; slot: string; pos: string; pid?: string; name: string; nfl: string; flag: string; pts: number | null; proj: number | null; bye: boolean }

function shortName(players: Record<string, SPlayer> | undefined, pid: string, pos: string) {
  const full = playerName(players, pid);
  if (pos === 'DEF') return full.split(' ').slice(-1)[0];
  const parts = full.split(' ');
  return parts.length > 1 ? `${parts[0][0]}. ${parts.slice(1).join(' ')}` : full;
}

function formationCards(m: SMatchup, slots: string[], players: Record<string, SPlayer> | undefined, idx: LineIndex | undefined, upcoming: boolean, done: boolean, nfl: Map<string, NflState>, byeTeams: Set<string>, irIds: string[]) {
  const make = (pid: string, slot: string, i: number, raw: number | undefined): FCard => {
    const pos = playerPositions(players, pid)[0] ?? slot;
    const l = idx?.get(pid);
    const team = players?.[pid]?.team ?? l?.line.team;
    const bye = !!team && byeTeams.has(team) && !raw;
    const notYet = upcoming || (!done && !raw && playerState(pid, players, nfl) === 'pre');
    const inj = (players?.[pid] as { injury_status?: string } | undefined)?.injury_status;
    return {
      key: `${pid}-${i}`, slot, pos, pid, name: shortName(players, pid, pos),
      nfl: [team, l?.line.opponent ? `vs ${l.line.opponent}` : null].filter(Boolean).join(' '),
      flag: inj ? (inj === 'Questionable' ? 'Q' : inj === 'Doubtful' ? 'D' : inj === 'Out' ? 'OUT' : inj === 'IR' ? 'IR' : '') : '',
      pts: bye || notYet ? null : raw ?? 0, proj: l ? l.pts : null, bye,
    };
  };
  const cards: FCard[] = slots.map((slot, i) => {
    const pid = m.starters?.[i];
    if (!pid || pid === '0') return { key: `e${i}`, slot, pos: slot, name: 'Empty', nfl: '', flag: '', pts: null, proj: null, bye: false };
    return make(pid, slot, i, m.starters_points?.[i]);
  });
  const ir = new Set(irIds);
  const starters = new Set(m.starters ?? []);
  const benchIds = (m.players ?? []).filter((pid) => !starters.has(pid) && !ir.has(pid));
  const rank = (c: FCard) => c.pts ?? c.proj ?? -1;
  const bench = benchIds.map((pid, i) => make(pid, 'BN', 100 + i, m.players_points?.[pid])).sort((x, y) => rank(y) - rank(x));
  const irCards = irIds.map((pid, i) => ({ ...make(pid, 'IR', 200 + i, undefined), pts: null, proj: null }));
  const special = cards.filter((c) => c.slot === 'K' || c.slot === 'DEF' || c.pos === 'K' || c.pos === 'DEF');
  const field = cards.filter((c) => !special.includes(c));
  const qbs = field.filter((c) => c.pos === 'QB');
  const backs = field.filter((c) => c.pos === 'RB');
  const tes = field.filter((c) => c.pos === 'TE');
  const wrs = field.filter((c) => c.pos === 'WR');
  const other = field.filter((c) => !qbs.includes(c) && !backs.includes(c) && !tes.includes(c) && !wrs.includes(c));
  const lineWr = wrs.slice(0, Math.max(0, 4 - tes.length));
  const line = lineWr.length ? [lineWr[0], ...tes, ...lineWr.slice(1)] : [...tes];
  const slotWr = wrs.slice(lineWr.length);
  const left = slotWr.filter((_, i) => i % 2 === 0), right = slotWr.filter((_, i) => i % 2 === 1);
  return { rows: [line, [...left, ...qbs, ...right], [...backs, ...other]].filter((r) => r.length), special, bench, ir: irCards };
}

function FieldCard({ c, showProj: lineProj }: { c: FCard; showProj: boolean }) {
  const projOk = showProj();
  const over = c.pts != null && c.proj != null && c.pts >= c.proj;
  const bar = c.pts == null || c.proj == null ? 0 : Math.min(100, Math.round((c.pts / Math.max(c.pts, c.proj, 0.01)) * 100));
  const body = (
    <>
      <span className={`fc-top pos-bg-${c.pos} ${c.slot === 'IR' ? 'is-ir' : ''}`}><span>{SLOT_LABEL[c.slot] ?? c.slot}</span>{c.pos !== c.slot && c.pid && <span>{c.pos}</span>}</span>
      <span className="fc-body">
        <span className="fc-pts">{c.bye ? 'BYE' : c.slot === 'IR' ? 'IR' : c.pts == null ? '—' : <Num value={c.pts} decimals={0} />}</span>
        <span className="fc-name">{c.name}</span>
        <span className="fc-nfl">{c.nfl}{c.flag && <b className="fc-flag"> {c.flag}</b>}</span>
        {c.proj != null && projOk && <span className="fc-bar"><i style={{ width: `${bar}%` }} className={over ? 'up' : ''} /></span>}
        {c.slot === 'IR' ? <span className="fc-proj">On IR</span>
          : c.bye ? null
          : c.pts == null && c.pid ? <span className="fc-proj">yet to play{projOk && c.proj != null ? ` · proj ${c.proj.toFixed(0)}` : ''}</span>
          : lineProj && projOk && c.proj != null ? <span className="fc-proj">proj {c.proj.toFixed(0)}</span> : null}
      </span>
    </>
  );
  return c.pid ? <Link to={`/explore/player/${c.pid}`} className="fcard">{body}</Link> : <span className="fcard empty">{body}</span>;
}

function Formations({ ta, tb, ma, mb, slots, allSlots, players, idx, upcoming, done, nfl, byeTeams, irFor }: { ta: Team; tb: Team; ma: SMatchup; mb: SMatchup; slots: string[]; allSlots: string[]; players?: Record<string, SPlayer>; idx?: LineIndex; upcoming: boolean; done: boolean; nfl: Map<string, NflState>; byeTeams: Set<string>; irFor: (rosterId: number) => string[] | null }) {
  const [pick, setPick] = useState<0 | 1>(0);
  const sides = [[ta, ma], [tb, mb]] as const;
  return (
    <>
      <div className="sechead"><h2>Lineups</h2><span className="eyebrow">{done ? 'Final' : upcoming ? 'Projected' : 'Live'}</span></div>
      <div className="form-pick" role="tablist" aria-label="Pick a lineup">
        {sides.map(([t], i) => <button key={i} role="tab" aria-selected={pick === i} className={pick === i ? 'on' : ''} onClick={() => setPick(i as 0 | 1)}>{t.teamName}</button>)}
      </div>
      <div className="form-grid">
        {sides.map(([t, m], i) => {
          const irIds = irFor(t.rosterId);
          const f = formationCards(m, slots, players, idx, upcoming, done, nfl, byeTeams, irIds ?? []);
          const opt = done && players && m.players_points ? optimalLineup((m.players ?? []).filter((id) => !(irIds ?? []).includes(id)).map((id) => ({ id, positions: playerPositions(players, id), points: m.players_points![id] ?? 0 })), allSlots).total : null;
          const left = opt != null ? opt - (m.points ?? 0) : null;
          return (
            <section key={i} className={`formation ${pick === i ? 'shown' : ''}`} aria-label={`${t.teamName} lineup`}>
              <div className="form-title"><b>{t.teamName}</b><span>{teamPeopleLabel(t.people)}</span></div>
              <div className="field">
                <div className="field-los">Line of scrimmage</div>
                {f.rows.map((r, j) => <div key={j} className={`field-row ${j === 0 ? 'line' : ''}`}>{r.map((c) => <FieldCard key={c.key} c={c} showProj={!done} />)}</div>)}
              </div>
              {f.special.length > 0 && <div className="field-special"><span>Kicker and defense</span><div className="field-row">{f.special.map((c) => <FieldCard key={c.key} c={c} showProj={!done} />)}</div></div>}
              <div className="sideline">
                <div className="sideline-h"><b>Bench · {f.bench.length}</b>{left != null && <span>{left < 0.01 ? 'Perfect lineup' : <>Left <Num value={left} /> points on the bench</>}</span>}{left == null && !done && <span>Bench points don’t count</span>}</div>
                {f.bench.length ? <div className="sideline-row">{f.bench.map((c) => <FieldCard key={c.key} c={c} showProj={!done} />)}</div> : <div className="muted small">No bench data.</div>}
              </div>
              {irIds && <div className="sideline ir">
                <div className="sideline-h"><b>Injured reserve · {f.ir.length} of 4</b><span>Doesn’t count toward roster limits</span></div>
                {f.ir.length ? <div className="sideline-row">{f.ir.map((c) => <FieldCard key={c.key} c={c} showProj={false} />)}</div> : <div className="muted small">Empty</div>}
              </div>}
            </section>
          );
        })}
      </div>
      <div className="form-key"><span><i className="up" /> beat projection</span><span><i /> under projection</span><span>— yet to play</span><span><b className="fc-flag">Q</b> questionable</span></div>
    </>
  );
}

function Head({ season, week }: { season: string; week: number }) {
  return <div className="pagehead"><div><div className="eyebrow"><Link to={`/scores?season=${season}&week=${week}`}>{season} · Week {week} scores</Link></div><h1>Matchup</h1></div></div>;
}

function TeamHead({ t, pts, live, upcoming, right, dec, form }: { t: Team; pts: { actual: number; projected: number | null }; live: boolean; upcoming: boolean; right?: boolean; dec?: number; form?: { r: string; w: number; vs: string }[] }) {
  return (
    <Link to={`/team/${t.season}/${t.rosterId}`} style={{ color: 'inherit', textAlign: right ? 'right' : 'left', textDecoration: 'none', minWidth: 0 }}>
      <div style={{ display: 'flex', flexDirection: right ? 'row-reverse' : 'row', alignItems: 'center', gap: 10 }}><TeamBadge people={t.people} size="lg" /></div>
      <div className="mh-name">{t.teamName}</div>
      <div style={{ fontSize: 13, opacity: .8 }}>{teamPeopleLabel(t.people)} · {t.wins}–{t.losses}{t.ties ? `–${t.ties}` : ''}</div>
      {form && form.length > 0 && <div className={`mini-form ${right ? 'r' : ''}`} aria-label={`Last ${form.length}: ${form.map((f) => f.r).join(' ')}`}>{form.map((f) => <i key={f.w} className={f.r} title={`Week ${f.w}: ${f.r === 'W' ? 'beat' : f.r === 'L' ? 'lost to' : 'tied'} ${f.vs}`}>{f.r}</i>)}</div>}
      <div className="mono" style={{ fontSize: 'clamp(30px, 7vw, 48px)', lineHeight: 1.1, marginTop: 4 }}>{upcoming && (!showProj() || pts.projected == null) ? '—' : <Num value={upcoming ? pts.projected! : pts.actual} decimals={dec} />}</div>
      {(live || upcoming) && showProj() && pts.projected != null && <div className="mono" style={{ fontSize: 12, opacity: .75 }}>{upcoming ? 'projected' : `proj. final ${num(pts.projected)}`}</div>}
    </Link>
  );
}

function PlayerCell({ pid, pts, players, idx, showProj, right, byeTeams, avg }: { pid?: string; pts?: number; players?: Record<string, SPlayer>; idx?: LineIndex; showProj: boolean; right?: boolean; byeTeams?: Set<string>; avg?: number }) {
  if (!pid || pid === '0') return <div className={`lu-row empty ${right ? 'right' : ''}`}>{right && <span className="pp">—</span>}<span className="pn">Empty</span>{!right && <span className="pp">—</span>}</div>;
  const p = players?.[pid];
  const l = idx?.get(pid);
  const pos = playerPositions(players, pid)[0] ?? '';
  const meta = [pos, p?.team ?? l?.line.team, l?.line.opponent ? `vs ${l.line.opponent}` : null, (p as { injury_status?: string } | undefined)?.injury_status, avg != null ? `avg ${num(avg)}` : null].filter(Boolean).join(' · ');
  const name = <Link to={`/explore/player/${pid}`} style={{ color: 'inherit' }}>{playerName(players, pid)}</Link>;
  const onBye = !!p?.team && !!byeTeams?.has(p.team) && !pts;
  const val = onBye ? <span className="pp"><span className="tag"> BYE</span></span> : <span className="pp">{num((pts ?? 0))}{showProj && l && <small>{num(l.pts)} proj</small>}</span>;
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
      {opt != null && <div className="status" style={{ marginBottom: 6 }}>{opt - (m.points ?? 0) < 0.01 ? 'Perfect lineup' : `Left ${num((opt - (m.points ?? 0)))} points on the bench`}</div>}
      {bench.length ? bench.sort((x, y) => (m.players_points?.[y] ?? idx?.get(y)?.pts ?? 0) - (m.players_points?.[x] ?? idx?.get(x)?.pts ?? 0)).map((pid) => (
        <div key={pid} className="ev" style={{ padding: '6px 0' }}>
          <div style={{ minWidth: 0 }}><span className={`pos ${playerPositions(players, pid)[0] ?? ''}`}>{playerPositions(players, pid)[0] ?? '?'}</span> <Link to={`/explore/player/${pid}`}>{playerName(players, pid)}</Link></div>
          <div className="mono">{num((m.players_points?.[pid] ?? 0))}{!done && idx?.get(pid) ? <span className="muted"> / {num(idx.get(pid)!.pts)}</span> : null}</div>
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
  return (
    <section style={{ marginTop: 14 }}>
      <div className="sechead"><h2>{done ? 'Matchup insights' : 'What to watch'}</h2></div>
      <div className="km-grid">
        {sides.map((x) => x.top[0] && (
          <div key={x.t.key} className="card pad km"><div className="eyebrow">{done ? 'Carried' : 'Projected leader'} · {teamPeopleLabel(x.t.people)}</div><div><b>{L(x.top[0])}</b> <span className="mono">{num(pts(x.m, x.top[0]))}</span></div>{x.top[1] && <div className="small muted">then {L(x.top[1])} {num(pts(x.m, x.top[1]))}</div>}</div>
        ))}
        {/* the difference maker and 'should have won' are told once, in Why it ended this way */}
        {done && sides.map((x) => x.swap && <div key={'s' + x.t.key} className="card pad km"><div className="eyebrow">Bench call · {teamPeopleLabel(x.t.people)}</div><div>Starting {L(x.swap.in)} over {L(x.swap.out)} was worth +{num(x.swap.gain)}.{x.opt != null && x.opt - x.total > 0.01 ? ` Best possible lineup: ${num(x.opt)}.` : ''}</div></div>)}
      </div>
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
