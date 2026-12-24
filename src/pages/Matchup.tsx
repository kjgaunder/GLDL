import { useMemo, useState, type ReactNode } from 'react';
import { SharePicture } from '../components/ShareCard';
import { scoreCard } from '../lib/shareCard';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useLeaguePicks } from '../lib/leaguePicks';
import { LeaguePicksCard } from '../components/LeaguePicks';
import { useByes } from '../lib/byes';
import { num, lineDecimals, ordinal, plural, runLine } from '../lib/format';
import { useLeague } from '../lib/context';
import { useAsync } from '../lib/hooks';
import { sleeper, type SMatchup, type SPlayer, type SStatLine } from '../lib/sleeper';
import { useAll, useMoves, usePlayers } from './exploreData';
import { playerName, playerPositions } from '../lib/allData';
import { lineIndex, teamProjection, type LineIndex } from '../lib/weekdata';
import { teamPeopleLabel, shortTeam, type SeasonData, type Team, weekStarted } from '../lib/model';
import { winChance } from '../lib/scoring';
import { liveOdds } from '../lib/matchodds';
import { leftToPlay, starterState, teamStatus, useMyPerson, type NflState } from '../lib/gameday';
import { NeedToWin } from '../components/NeedToWin';
import { Storylines, useStoryCtx } from '../components/Storylines';
import { gameStories, previewStories, statGameStories } from '../lib/stories';
import { NemesisWatch } from '../components/NemesisWatch';
import type { SideStarter } from '../lib/needToWin';
import { isFixtureMode } from '../lib/fixtures';
import { Num, Skeleton, teamColor, TeamLetters, teamInk } from '../components/kit';
import { DataStatus, ProjToggle, h2hLink } from '../components/ui';
import { Related } from '../components/nav';
import { showProj } from '../components/prefs';
import { JSection } from '../components/JumpCards';
import { PageTabs, type PTab } from '../components/PageTabs';
import { NemesisAlerts } from '../components/Nemesis';
import { OtherEndings } from './MatchupEndings';
import { Decisions, WhatIf, Momentum, Performance, SeriesHistory, PositionScoring, ScoringDepth, leadLine, missedSwaps, sides } from './MatchupTabs';
import { BothWeeks, SeriesBar } from './MatchupSeries';
import { AtTheTime } from './MatchupMoment';
import { GameFlow } from './MatchupFlow';
import { clubOf, describe, Lineups, type LineupCtx } from './MatchupLineups';
import { him } from '../lib/pronoun';
import { isSeries, roundLabel, weekly } from '../lib/games';
import { entering, type Entering } from '../lib/moment';
import { seasonEfficiency } from '../lib/standingsExtra';
import { useNfl } from '../lib/nfl';
import { bonusRules } from '../lib/bonus';

/** What a touchdown was worth that season, from the league's own settings. */
const tdPts = (sc: Record<string, number>) => ({ rush: sc.rec_td ?? sc.rush_td ?? 6, pass: sc.pass_td ?? 4, bonus: Math.max(0, ...bonusRules(sc).map((r) => r.value)) });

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
  const rawAll = isCurrent ? games.data?.raw : all.data?.raw[season]?.raw;
  return { sd, raw, rawAll, live, upcoming, all, loading: !sd || !raw, isCurrent, states: [current, games, all] };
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
function GameStory({ season, week, ridA, ridB, id, done, lines }: { season: string; week: number; ridA: number; ridB: number; id: string; done: boolean; lines?: SStatLine[] | null }) {
  const { C, loadingMore } = useStoryCtx();
  const items = useMemo(() => {
    if (!C) return null;
    if (!done) return previewStories(C, season, week, ridA, ridB);
    const st = lines?.length ? new Map([[week, new Map(lines.map((l) => [l.player_id, l.stats ?? {}]))]]) : null;
    return [...gameStories(C, id), ...(st ? statGameStories(C, id, st) : [])].sort((a, b) => b.weight - a.weight);
  }, [C, done, season, week, id, ridA, ridB, lines]);
  return <Storylines items={items} max={6} title={done ? 'Why it ended this way' : 'Storylines going in'} loading={done && loadingMore} />;
}

/** Four tabs: the story, both lineups and the calls behind them, how the points came in, and the season and rivalry around it. */
const matchTabs = (done: boolean, all: boolean): PTab[] => [
  { id: 'story', title: 'Story', parts: [{ id: 'overview', title: 'Story' }] },
  { id: 'lineup', title: 'Lineups', parts: [{ id: 'lineups', title: 'Lineups' }, { id: 'decisions', title: 'Lineup calls' }, { id: 'performance', title: 'By position' }] },
  { id: 'flow', title: done ? 'How it went' : 'Live', parts: [{ id: 'momentum', title: 'Momentum' }, { id: 'whatif', title: 'Change something' }] },
  { id: 'context', title: 'Context', parts: [...(all ? [{ id: 'moment', title: done ? 'At the time' : 'Going in' }] : []), { id: 'history', title: 'Between these two' }] },
];
const M_ALIAS = { calls: 'decisions' };

export default function Matchup() {
  const { season = '', week: w = '1', mid = '' } = useParams();
  const [sp] = useSearchParams();
  const week = Number(w);
  const { sd, raw, live, upcoming, all, states, rawAll } = useSeasonWeek(season, week);
  const byeAll = useByes(season);
  const byeTeams = new Set([...byeAll.entries()].filter(([, ws]) => ws.has(week)).map(([t]) => t));
  const players = usePlayers();
  const moves = useMoves(all.data);
  const wantProj = live || upcoming;
  const lines = useAsync(() => (wantProj ? sleeper.projections(season, week) : sleeper.weekStats(season, week, 6 * 3600_000)).then((r) => r.data), [season, week, wantProj], live ? { visibleMs: 5 * 60_000 } : undefined);
  const idx: LineIndex | undefined = useMemo(() => (sd && lines.data ? lineIndex(lines.data, sd.league.scoring_settings ?? {}) : undefined), [lines.data, sd]);
  // projections for finished weeks too, so points can be compared with what was expected at kickoff
  const projLines = useAsync(() => (wantProj ? Promise.resolve(null) : sleeper.projections(season, week).then((r) => r.data).catch(() => null)), [season, week, wantProj]);
  const projIdx: LineIndex | undefined = useMemo(() => (wantProj ? idx : sd && projLines.data?.length ? lineIndex(projLines.data, sd.league.scoring_settings ?? {}) : undefined), [wantProj, idx, projLines.data, sd]);
  const pair = raw?.filter((m) => String(m.matchup_id) === mid) ?? [];
  const sched = useAsync(() => sleeper.schedule(season).then((r) => r.data), [season], live ? { visibleMs: 5 * 60_000 } : undefined);
  const nfl = useMemo(() => teamStatus(sched.data ?? undefined, week), [sched.data, week]);
  const hist = useNfl(live || upcoming ? null : season);
  const leaguePicks = useLeaguePicks(season, week), [me] = useMyPerson();
  const game = all.data?.games.find((g) => g.season === season && g.legs?.some((l) => l.week === week && String(l.mid) === mid));
  // the season is in but has no such week (a mistyped link, or a week nobody has set yet)
  if (sd ? !raw && !!rawAll : !!all.data && !all.data.seasons.some((s) => s.season === season)) return <><Head season={season} week={week} /><div className="card empty">There’s no matchup here yet. <Link to="/scores">Every week’s games ›</Link></div></>;
  if (!sd || !raw) return <><Head season={season} week={week} /><DataStatus states={states} /><Skeleton rows={6} /></>;
  if (pair.length !== 2) return <><Head season={season} week={week} /><div className="card empty">This matchup isn’t in Sleeper’s data for that week.</div></>;
  const [ma, mb] = pair;
  const ta = sd.teams.find((t) => t.rosterId === ma.roster_id)!, tb = sd.teams.find((t) => t.rosterId === mb.roster_id)!;
  const series = game && isSeries(game) ? game : null;
  // a finished game can be sent as a picture on the league's frame
  const shareLines = () => { const A = game!.a.rosterId === ta.rosterId ? game!.a : game!.b, B = A === game!.a ? game!.b : game!.a; return scoreCard({ title: `${season} · ${game!.weeks.length > 1 ? `Weeks ${game!.weeks.join(' and ')}` : `Week ${week}`} · Final`, a: { name: shortTeam(ta.people), score: num(A.points), won: A.points > B.points }, b: { name: shortTeam(tb.people), score: num(B.points), won: B.points > A.points }, note: game!.type === 'regular' ? undefined : game!.label ?? undefined }); };
  const related = (<>
    {game?.final && <SharePicture name={`GLDL-${season}-week-${week}-${shortTeam(ta.people)}-${shortTeam(tb.people)}`.replace(/[^A-Za-z0-9-]+/g, '-')} lines={shareLines} label="Share the score as a picture" />}
    <Related items={[
      { to: `/team/${season}/${ta.rosterId}`, title: teamPeopleLabel(ta.people), sub: `${season} team page` },
      { to: `/team/${season}/${tb.rosterId}`, title: teamPeopleLabel(tb.people), sub: `${season} team page` },
      { to: h2hLink(ta.people, tb.people), title: 'Head-to-head', sub: 'Every game between these managers' },
      { to: `/scores?season=${season}&week=${week}`, title: `Week ${week} scores`, sub: 'The rest of the week' },
      !live && !upcoming ? { to: `/league/around?tab=recap&season=${season}&recap-week=${week}`, title: `Week ${week} recap`, sub: 'League Wrap for the week' } : null,
    ]} /></>);
  // both weeks of a two-week playoff game together (2022–2025); the total decides it
  if (series && sp.get('view') === 'both') return (
    <>
      <BothWeeks g={series} sd={sd} raw={rawAll} players={players.data} />
      <GameStory season={season} week={week} ridA={ta.rosterId} ridB={tb.rosterId} id={series.id} done={series.final} />
      {related}
    </>
  );
  const gs = starterState(players.data, nfl), pa = teamProjection(ma, idx, live, upcoming, gs), pb = teamProjection(mb, idx, live, upcoming, gs);
  const done = !live && !upcoming;
  // win chance only while there's something left to play, and only when both sides have a projection
  const wa: number | null = done || pa.projected == null || pb.projected == null ? null : upcoming ? winChance(pa.projected, pb.projected) : liveOdds(pa.actual, pa.projected, pb.actual, pb.projected).pctA;
  const slots = sd.league.roster_positions.filter((p) => p !== 'BN');
  // each starter's GLDL average before this week, to show whether this week was above or below his norm
  const avg = new Map<string, number>();
  if (moves.data) for (const pid of [...(ma.starters ?? []), ...(mb.starters ?? [])]) { if (!pid || pid === '0') continue; const xs = moves.data.wr.filter((w) => w.season === season && w.week < week && w.players.includes(pid)).map((w) => w.pp[pid] ?? 0).filter((x) => x > 0); if (xs.length) avg.set(pid, xs.reduce((a, b) => a + b, 0) / xs.length); }
  const [A, B] = sides(ta, tb, ma, mb);
  const has = A.starters.length > 0 || B.starters.length > 0;
  const starterProj = (ids: string[]) => { const xs = ids.map((p) => projIdx?.get(p)?.pts); return xs.filter((x) => x != null).length >= Math.max(6, ids.length - 2) ? xs.reduce<number>((t, x) => t + (x ?? 0), 0) : 0; };
  const proj: [number, number] | null = has && projIdx ? [starterProj(A.starters), starterProj(B.starters)] : null;
  const effs = all.data ? seasonEfficiency(sd, rawAll, all.data.games, players.data) : undefined;
  const lx: LineupCtx = { ta, tb, ma, mb, slots, allSlots: sd.league.roster_positions, players: players.data, idx, proj: projIdx, week, upcoming, done, nfl, byeTeams, hist, avg, irFor: (rid) => (live || upcoming ? sd.rosters.find((r) => r.roster_id === rid)?.reserve ?? [] : null) };
  const label = game && game.type !== 'regular' ? roundLabel(game) : null, leg = series ? weekly([series]).find((x) => x.weeks[0] === week)?.leg : undefined;
  const lead = leadLine(A, B, pa, pb, done, upcoming, series);
  return (
    <>
      <section className="mx" data-crumb={`Wk ${week}: ${shortTeam(ta.people)} vs ${shortTeam(tb.people)}`}>
        <h1 className="sr-only">{teamPeopleLabel(ta.people)} against {teamPeopleLabel(tb.people)}, {season} Week {week}</h1>
        <p className="mx-k"><Link to={`/scores?season=${season}&week=${week}`}>{season}, Week {week}</Link><b>{label ? `${label}${leg ? `, week ${leg.n} of ${leg.of}` : ''}` : ''}</b><span className={live ? 'live' : ''}>{live ? 'Live' : upcoming ? 'Preview' : 'Final'}</span></p>
        {series && <SeriesBar g={series} view={week} />}
        <div className="mx-g">
          {(() => {
            // both big scores with the same decimals, enough that they and the margin under them agree (audit, Dec 2026)
            const dec = upcoming ? undefined : live ? runLine(pa.actual, pb.actual).d : lineDecimals(pa.actual, pb.actual), up = upcoming ? 0 : Math.sign(pa.actual - pb.actual);
            // each side's last five results and record going into this week
            const form = (t: Team) => (all.data?.games ?? []).filter((g) => g.season === season && g.final && g.weeks[g.weeks.length - 1] < week && (g.a.rosterId === t.rosterId || g.b.rosterId === t.rosterId)).sort((x, y) => x.weeks[0] - y.weeks[0]).slice(-5)
              .map((g) => { const me = g.a.rosterId === t.rosterId ? g.a : g.b, op = me === g.a ? g.b : g.a; return { r: me.points > op.points ? 'W' : me.points < op.points ? 'L' : 'T', w: g.weeks[0], vs: teamPeopleLabel(op.people) }; });
            const e = (t: Team) => (all.data ? entering(sd, all.data.games, t.rosterId, week) : null);
            return <>
              <TeamHead t={ta} pts={pa} live={live} upcoming={upcoming} dec={dec} form={form(ta)} e={e(ta)} week={week} behind={up < 0} />
              <TeamHead t={tb} pts={pb} live={live} upcoming={upcoming} dec={dec} form={form(tb)} e={e(tb)} week={week} behind={up > 0} right />
            </>;
          })()}
        </div>
        {wa != null && showProj() && <div className="mx-w" role="img" aria-label={`${teamPeopleLabel(ta.people)} ${Math.round(wa * 100)}% to win, ${teamPeopleLabel(tb.people)} ${Math.round((1 - wa) * 100)}%`}><i style={{ width: `${Math.min(85, Math.max(15, wa * 100))}%`, background: teamColor(ta.people), color: teamInk(ta.people) }}>{Math.round(wa * 100)}%</i><i style={{ width: `${100 - Math.min(85, Math.max(15, wa * 100))}%`, background: teamColor(tb.people), color: teamInk(tb.people) }}>{Math.round((1 - wa) * 100)}%</i></div>}
        {lead ? <p className="mx-l">{lead}</p> : null}
        {live && (() => { const la = leftToPlay(ma, players.data, nfl), lb = leftToPlay(mb, players.data, nfl); return la && lb ? (
          <div className="ltp">{[la, lb].map((x, i) => <span key={i} className={i ? 'r' : ''}><b>{x.left}</b> yet to play{x.live ? <> · <b>{x.live}</b> playing</> : null}<span className="ltp-pos">{Object.entries(x.byPos).map(([p, n]) => <span key={p} className={`pos ${p}`}>{n > 1 ? `${n} ` : ''}{p}</span>)}</span></span>)}</div>
        ) : null; })()}
        {!done && <p className="small muted wg-n" style={{ margin: 0 }}><span>{showProj() ? 'Projections from RotoWire through Sleeper, in GLDL scoring. A win chance narrows as players finish.' : 'Projections are hidden.'}</span><ProjToggle /></p>}
      </section>

      <PageTabs label="Parts of this matchup" tabs={matchTabs(done, !!all.data)} alias={M_ALIAS}>
      <JSection id="overview" title={done ? 'Why it ended this way' : 'Storylines going in'} eager>
        <div className="m-pane">
          {!done && has ? <NemesisAlerts a={{ m: ta.people.join('+'), pids: ma.starters ?? [] }} b={{ m: tb.people.join('+'), pids: mb.starters ?? [] }} players={players.data} mine={[ta, tb].find((t) => me && t.people.includes(me as never))?.people.join('+')} /> : null}
          <LeaguePicksCard picks={leaguePicks} a={ta} b={tb} week={week} winner={done ? (pa.actual > pb.actual ? ta : pb.actual > pa.actual ? tb : null) : null} />
          <GameStory season={season} week={week} ridA={ta.rosterId} ridB={tb.rosterId} id={game?.id ?? `${season}-w${week}-${mid}`} done={done} lines={done && !series ? lines.data : null} />
          {!done && has && idx ? <NeedFor ma={ma} mb={mb} ta={ta} tb={tb} idx={idx} players={players.data} nfl={nfl} live={live} scoring={sd.league.scoring_settings ?? {}} /> : null}
          {done && has ? <OtherEndings A={A} B={B} actual={[pa.actual, pb.actual]} proj={proj} players={players.data} allSlots={sd.league.roster_positions} season={season} week={week} decides={!series} /> : null}
          {has ? <KeyMoments ta={ta} tb={tb} ma={ma} mb={mb} players={players.data} idx={idx} slots={slots} done={done} /> : <div className="card empty">Sleeper didn’t send lineups for this week{isFixtureMode() ? ' (the offline preview only has team totals)' : ''}, so there’s no breakdown by player.</div>}
        </div>
      </JSection>
      <JSection id="lineups" cap={1100} capWhat="Show both full lineups" title="Lineups"><section className="m-pane">
        {has ? <Lineups c={lx} totals={[pa.actual, pb.actual]} /> : <div className="card empty">Sleeper didn’t send lineups for this week{isFixtureMode() ? ' (the offline preview only has team totals)' : ''}.</div>}
      </section></JSection>
      <JSection id="decisions" cap={900} title="Lineup calls"><div className="m-pane"><Decisions A={A} B={B} players={players.data} slots={slots} allSlots={sd.league.roster_positions} upcoming={upcoming} done={done} proj={projIdx} hist={hist} week={week} season={season} effs={effs} decides={!series} /></div></JSection>
      <JSection id="performance" cap={800} title="By position"><div className="m-pane">
        {has ? <div className="grid g2"><PositionScoring A={A} B={B} players={players.data} proj={projIdx} upcoming={upcoming} /><div>{!upcoming && <ScoringDepth A={A} B={B} proj={projIdx} />}<Notes c={lx} /></div></div> : null}
        <Performance A={A} B={B} players={players.data} proj={projIdx} upcoming={upcoming} /></div></JSection>
      <JSection id="momentum" title="Momentum"><div className="m-pane">{has ? <GameFlow A={A} B={B} players={players.data} season={season} week={week} done={done} fallback={<Momentum A={A} B={B} players={players.data} idx={idx} games={sched.data} week={week} upcoming={upcoming} loading={sched.loading} />} /> : <div className="card empty">Sleeper didn’t send lineups for this week, so there’s no play-by-play.</div>}</div></JSection>
      <JSection id="whatif" cap={900} title="Change something"><div className="m-pane"><WhatIf A={A} B={B} players={players.data} proj={projIdx} slots={slots} allSlots={sd.league.roster_positions} upcoming={upcoming} done={done} td={tdPts(sd.league.scoring_settings ?? {})} /></div></JSection>
      {all.data && <JSection id="moment" title={done ? 'At the time' : 'Going in'}><div className="m-pane"><AtTheTime sd={sd} all={all.data} g={game} week={week} ta={ta} tb={tb} done={done} proj={showProj() ? proj : null} events={moves.data?.events} players={players.data} starters={[A.starters, B.starters]} /></div></JSection>}
      <JSection id="history" cap={700} capWhat="Show the full history" title="Between these two"><div className="m-pane">
        <SeriesHistory A={A} B={B} games={all.data?.games} season={season} week={week} loading={!all.data} />
        {has && all.data ? <NemesisWatch games={all.data.games} raw={all.data.raw} a={{ people: ta.people, starters: ma.starters ?? [] }} b={{ people: tb.people, starters: mb.starters ?? [] }} before={{ season: sd.season, week }} players={players.data} scored={done ? new Map([...Object.entries(ma.players_points ?? {}), ...Object.entries(mb.players_points ?? {})]) : undefined} /> : null}
        <Trades ta={ta} tb={tb} ma={ma} mb={mb} week={week} done={done} sd={sd} events={moves.data?.events} players={players.data} seasons={all.data?.seasons ?? [sd]} />
      </div></JSection>
      </PageTabs>
      {/* related: both teams, the whole rivalry, the rest of the week */}
      {related}
    </>
  );
}

function Head({ season, week }: { season: string; week: number }) {
  return <div className="pagehead"><div><div className="eyebrow keep"><Link to={`/scores?season=${season}&week=${week}`}>{season} · Week {week} scores</Link></div><h1>Matchup</h1></div></div>;
}

function TeamHead({ t, pts, live, upcoming, right, behind, dec, form, e, week }: { t: Team; pts: { actual: number; projected: number | null }; live: boolean; upcoming: boolean; right?: boolean; /** trailing, or beaten */ behind?: boolean; dec?: number; form?: { r: string; w: number; vs: string }[]; /** where he stood going into the week */ e: Entering | null; week: number }) {
  return (
    <Link to={`/team/${t.season}/${t.rosterId}`} className={`mx-h ${right ? 'r' : ''} ${behind ? 'behind' : ''}`} style={{ ['--tc' as string]: teamColor(t.people) }}>
      <span className="mx-c"><TeamLetters people={t.people} /><em className={dec ? 'long' : undefined}>{upcoming && (!showProj() || pts.projected == null) ? '' : <Num value={upcoming ? pts.projected! : pts.actual} decimals={dec} />}</em></span>
      <span className="mx-n"><b>{shortTeam(t.people)}</b><small>{t.teamName}</small>
        {(live || upcoming) && showProj() && pts.projected != null && <small>{upcoming ? 'projected' : `heading for ${num(pts.projected)}`}</small>}
        <small title={`Going into Week ${week}`}>{e ? `${e.w}–${e.l}${e.t ? `–${e.t}` : ''}, ${ordinal(e.rank)} going in` : week === 1 ? '0–0 going in' : ''}</small></span>
      {form && form.length > 0 && <span className={`mini-form ${right ? 'r' : ''}`} aria-label={`Last ${form.length}: ${form.map((f) => f.r).join(' ')}`}>{form.map((f) => <i key={f.w} className={f.r} title={`Week ${f.w}: ${f.r === 'W' ? 'beat' : f.r === 'L' ? 'lost to' : 'tied'} ${f.vs}`}>{f.r}</i>)}</span>}
    </Link>
  );
}

/** Shared NFL teams and games, stacks and lineup problems, with each player's NFL team as it was that week. */
function Notes({ c }: { c: LineupCtx }) {
  const { ta, tb, ma, mb, players, idx, done } = c;
  const notes: ReactNode[] = [];
  const team = (pid: string) => clubOf(c, pid), opp = (pid: string) => idx?.get(pid)?.line.opponent, pos = (pid: string) => playerPositions(players, pid)[0];
  const L = (pid: string) => <Link to={`/explore/player/${pid}`}>{playerName(players, pid)}</Link>;
  const sa = (ma.starters ?? []).filter((p) => p && p !== '0'), sb = (mb.starters ?? []).filter((p) => p && p !== '0');
  const side = [[ta, ma, sa], [tb, mb, sb]] as const;
  for (const [t, m, st] of side) {
    // lineup problems first: empty slots, players on bye, players ruled out
    const empty = (m.starters ?? []).filter((p) => !p || p === '0').length;
    if (empty) notes.push(<>{teamPeopleLabel(t.people)} {done ? 'left' : 'has'} {empty} starting spot{empty > 1 ? 's' : ''} empty.</>);
    for (const p of st) {
      const d = describe(c, p, m.players_points?.[p]);
      if (d.flag === 'BYE') notes.push(<>{L(p)} {done ? 'started' : 'is starting'} for {teamPeopleLabel(t.people)} on a bye week.</>);
      else if (done && d.away) notes.push(<>{L(p)} started for {teamPeopleLabel(t.people)} but didn’t play: {d.away.toLowerCase()}.</>);
      if (!done) { const inj = players?.[p]?.injury_status; if (inj && ['Out', 'IR', 'Doubtful', 'Suspended'].includes(inj)) notes.push(<>{L(p)} is listed {inj} and starting for {teamPeopleLabel(t.people)}.</>); }
    }
    // stacks: a QB with his own receivers in the same GLDL lineup
    for (const q of st.filter((p) => pos(p) === 'QB')) { const mates = st.filter((p) => p !== q && ['WR', 'TE', 'RB'].includes(pos(p) ?? '') && team(p) && team(p) === team(q)); if (mates.length) notes.push(<>{teamPeopleLabel(t.people)} {done ? 'stacked' : 'is stacking'} {L(q)} with {mates.map((p, i) => <span key={p}>{i > 0 && ', '}{L(p)}</span>)} ({team(q)}).</>); }
  }
  // players on the same NFL team or in the same NFL game, across the two lineups
  for (const x of sa) for (const y of sb) {
    if (team(x) && team(x) === team(y)) notes.push(<>{L(x)} and {L(y)} both {done ? 'played' : 'play'} for {team(x)}: one offense, two GLDL teams.</>);
    else if (opp(x) && opp(x) === team(y)) notes.push(<>{L(x)} ({team(x)}) and {L(y)} ({team(y)}) {done ? 'were' : 'are'} in the same NFL game{pos(x) === 'DEF' || pos(y) === 'DEF' ? ', and one is a defense facing the other' : ''}.</>);
  }
  return (
    <section className="card pad">
      <h3>Matchup notes</h3>
      {notes.length ? notes.slice(0, 8).map((n, i) => <div key={i} className="ev" style={{ fontSize: 14 }}><div>{n}</div></div>) : <div className="muted" style={{ fontSize: 14, marginTop: 6 }}>{idx ? 'No shared NFL teams, stacks or lineup problems this week.' : 'Opponent details load from Sleeper’s weekly stats.'}</div>}
    </section>
  );
}

/** Who carried each side, and the bench call that cost the most. */
function KeyMoments({ ta, tb, ma, mb, players, idx, slots, done }: { ta: Team; tb: Team; ma: SMatchup; mb: SMatchup; players?: Record<string, SPlayer>; idx?: LineIndex; slots: string[]; done: boolean }) {
  const pts = (m: SMatchup, p: string) => (done ? m.players_points?.[p] ?? 0 : idx?.get(p)?.pts ?? 0);
  const L = (pid: string) => <Link to={`/explore/player/${pid}`}>{playerName(players, pid)}</Link>;
  const list = sides(ta, tb, ma, mb).map((x) => ({ ...x, top: [...x.starters].sort((a, b) => pts(x.m, b) - pts(x.m, a)), swap: done && players ? missedSwaps(x, slots, players)[0] : undefined }));
  return (
    <section style={{ marginTop: 14 }}>
      <div className="sechead"><h2>{done ? 'Who carried it' : 'What to watch'}</h2></div>
      <dl className="kvs">
        {list.map((x) => x.top[0] && <div key={x.t.key}><dt>{shortTeam(x.t.people)}{done ? '' : ', projected'}</dt><dd>{L(x.top[0])} <b>{num(pts(x.m, x.top[0]))}</b>{x.top[1] && <>, then {L(x.top[1])} {num(pts(x.m, x.top[1]))}</>}</dd></div>)}
        {/* the difference maker and 'should have won' are told once, in Why it ended this way */}
        {list.map((x) => x.swap && <div key={'s' + x.t.key}><dt>{shortTeam(x.t.people)}’s bench</dt><dd>{L(x.swap.in)} over {L(x.swap.out)} was worth {num(x.swap.gain)} more</dd></div>)}
      </dl>
    </section>
  );
}

function Trades({ ta, tb, ma, mb, sd, week, done, events, players, seasons }: { ta: Team; tb: Team; ma: SMatchup; mb: SMatchup; sd: SeasonData; week: number; done: boolean; events?: import('../lib/moves').MoveEvent[]; players?: Record<string, SPlayer>; seasons: SeasonData[] }) {
  if (!events) return null;
  // roster slots can change hands between seasons, so match by the managers who held them at the time; nothing after this week counts
  const isMgr = (season: string, rid: number | null, t: Team) => rid != null && !!seasons.find((s) => s.season === season)?.teams.find((x) => x.rosterId === rid)?.people.some((p) => t.people.includes(p));
  const past = events.filter((e) => e.season < sd.season || (e.season === sd.season && e.leg <= week));
  const between = past.filter((e) => e.kind === 'trade' && e.legs.some((l) => isMgr(e.season, l.from, ta) && isMgr(e.season, l.to, tb)) && e.legs.some((l) => isMgr(e.season, l.from, tb) && isMgr(e.season, l.to, ta)));
  const former = (to: Team, from: Team) => past.flatMap((e) => e.legs.filter((l) => l.asset.startsWith('player:') && isMgr(e.season, l.from, from) && isMgr(e.season, l.to, to)).map((l) => l.asset.slice(7)));
  const met = (now: Team, was: Team, m: SMatchup) => [...new Set(former(now, was))].filter((p) => (m.players ?? []).includes(p)).map((p) => ({ p, now, was, pts: m.players_points?.[p] ?? 0, started: (m.starters ?? []).includes(p) }));
  const old = [...met(ta, tb, ma), ...met(tb, ta, mb)].sort((x, y) => Number(y.started) - Number(x.started) || y.pts - x.pts);
  if (!between.length && !old.length) return null;
  return (
    <section className="card pad">
      <h3>Trade ties</h3>
      <div className="status" style={{ margin: '6px 0' }}>{plural(between.length, 'trade')} between these two{done ? ' by then' : ''}</div>
      {between.slice(-3).reverse().map((e) => <div key={e.id} className="ev" style={{ fontSize: 13.5 }}><span>Trade, {e.season} {e.leg ? `Week ${e.leg}` : 'offseason'}</span><Link to={`/explore/trade/${e.id}`}>See it ›</Link></div>)}
      {old.slice(0, 6).map((x) => (
        <div key={x.p + x.now.key} className="ev" style={{ fontSize: 13.5 }}><span><Link to={`/explore/player/${x.p}`}>{playerName(players, x.p)}</Link>, {shortTeam(x.was.people)}’s in an earlier deal, {done ? (x.started ? `scored ${num(x.pts)} against him for ${shortTeam(x.now.people)}`.replace('him', him(x.was.people)) : `sat on ${shortTeam(x.now.people)}’s bench (${num(x.pts)})`) : `faces ${him(x.was.people)} now`}.</span></div>
      ))}
    </section>
  );
}
