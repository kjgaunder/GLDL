import { margin, num } from '../lib/format';
import { useLeaguePicks } from '../lib/leaguePicks';
import { PicksLine } from '../components/LeaguePicks';
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { pairWeek, teamPeopleLabel, weekStarted, type Game, type SeasonData, type SeasonGames } from '../lib/model';
import type { SMatchup } from '../lib/sleeper';
import { leftToPlay, teamStatus, useMyPerson, type LeftToPlay } from '../lib/gameday';
import { useAuth } from '../lib/auth';
import { useAsync } from '../lib/hooks';
import { sleeper } from '../lib/sleeper';
import { lineIndex, teamProjection, weeklySuperlatives } from '../lib/weekdata';
import { MatchCard, People, ProjToggle, matchupLink } from '../components/ui';
import { showProj } from '../components/prefs';
import { Skeleton } from '../components/kit';
import { usePlayers } from './exploreData';

/** One week's games as scoreboards: live scores, projected finals, win chance and who's left to play. */
export function WeekGames({ cur, sg, week, sel, title, labels, summary }: { cur: SeasonData; sg: SeasonGames; week: number; sel: number; title: string; labels?: Game[]; summary?: boolean }) {
  // one status for the whole site: final once the week is over, live only after kickoff, scheduled before
  const started = weekStarted(sg.raw[sel]);
  const live = sel === week && started, upcoming = sel >= week && !live;
  const [me] = useMyPerson();
  const players = usePlayers();
  const proj = useAsync(() => (live || upcoming ? sleeper.projections(cur.season, sel).then((r) => r.data) : Promise.resolve(null)), [cur.season, sel, live, upcoming], live ? { visibleMs: 10 * 60_000 } : undefined);
  const sched = useAsync(() => (live ? sleeper.schedule(cur.season).then((r) => r.data) : Promise.resolve(null)), [cur.season, live], live ? { visibleMs: 5 * 60_000 } : undefined);
  const status = useMemo(() => teamStatus(sched.data ?? undefined, sel), [sched.data, sel]);
  const idx = useMemo(() => (proj.data ? lineIndex(proj.data, cur.league.scoring_settings ?? {}) : undefined), [proj.data, cur]);
  const raw = sg.raw[sel] ?? [];
  const pairs = pairWeek(cur, sel, raw);
  const status0 = upcoming ? 'scheduled' : live ? 'live' : 'final';
  // Sleeper posts a playoff round's matchups a day or two after the last one ends; until then show the games last
  // week's results already set, labeled as anticipated
  const anticipated = pairs.length ? [] : (labels ?? sg.games).filter((g) => g.weeks.includes(sel) && g.state !== 'tbd');
  // playoff byes: a team with no game this week whose next game is next week
  const reg = sg.regularWeeks;
  const inGame = new Set([...pairs.flatMap((p) => [p.a.rosterId, p.b.rosterId]), ...anticipated.flatMap((g) => [g.a.rosterId, g.b.rosterId])]);
  const byes = sel > reg ? cur.teams.filter((t) => !inGame.has(t.rosterId) && (labels ?? sg.games).some((g) => g.weeks.includes(sel + 1) && (g.a.rosterId === t.rosterId || g.b.rosterId === t.rosterId))) : [];
  const byRoster = new Map(raw.map((m) => [m.roster_id, m]));
  const lp = useLeaguePicks(sel <= 17 ? cur.season : undefined, sel); // how the league picked, once the week locks
  const isMine = (p: typeof pairs[number]) => !!me && (p.a.people.includes(me as never) || p.b.people.includes(me as never));
  const sorted = [...pairs].sort((x, y) => Number(isMine(y)) - Number(isMine(x)) || (status0 === 'final' ? (y.a.points + y.b.points) - (x.a.points + x.b.points) : 0));
  const label = (p: typeof pairs[number]) => labels?.find((g) => g.weeks.includes(sel) && [g.a.rosterId, g.b.rosterId].includes(p.a.rosterId) && [g.a.rosterId, g.b.rosterId].includes(p.b.rosterId))?.label;
  const ltp = (rid: number) => (live ? leftToPlay(byRoster.get(rid), players.data, status) : null);
  const Foot = ({ a, b }: { a: LeftToPlay | null; b: LeftToPlay | null }) => (!a || !b ? null : (
    <div className="ltp">
      {[a, b].map((x, i) => (
        <span key={i} className={i ? 'r' : ''}>
          <b>{x.left}</b> to play{x.live ? <> · <b>{x.live}</b> live</> : null}
          <span className="ltp-pos">{Object.entries(x.byPos).map(([pos, n]) => <span key={pos} className={`pos ${pos}`}>{n > 1 ? `${n} ` : ''}{pos}</span>)}</span>
        </span>
      ))}
    </div>
  ));
  return (
    <section>
      <div className="sechead"><h2>{title}</h2>{(live || upcoming) ? <span className="sechead-tools">{showProj() && <span className="eyebrow">{proj.loading ? 'Loading projections…' : idx ? 'With projections' : 'Projections unavailable'}</span>}<ProjToggle /></span> : summary ? null : <Link className="eyebrow" to={`/scores?season=${cur.season}&week=${sel}`}>Week details ›</Link>}</div>
      {summary && status0 === 'final' && <WeekSummary pairs={pairs} season={cur.season} week={sel} raw={raw} teams={cur.teams} />}
      <div className="games">
        {sorted.length ? sorted.map((p) => {
          const pa = teamProjection(byRoster.get(p.a.rosterId), idx, live, upcoming), pb = teamProjection(byRoster.get(p.b.rosterId), idx, live, upcoming);
          const withP = idx && (live || upcoming) && showProj();
          const lab = label(p);
          return (
            <MatchCard key={p.matchupId} mine={isMine(p)} head={`${isMine(p) ? 'Your game · ' : ''}${lab ? `${lab} · ` : ''}Week ${sel}`} status={status0}
              a={{ ...p.a, proj: withP ? pa.projected ?? undefined : undefined }} b={{ ...p.b, proj: withP ? pb.projected ?? undefined : undefined }}
              winner={status0 === 'final' ? (p.a.points > p.b.points ? 'a' : p.b.points > p.a.points ? 'b' : 'tie') : null}
              to={matchupLink(cur.season, sel, p.matchupId)} foot={<><Foot a={ltp(p.a.rosterId)} b={ltp(p.b.rosterId)} /><PicksLine picks={lp} a={p.a} b={p.b} winner={status0 === 'final' ? (p.a.points > p.b.points ? p.a : p.b.points > p.a.points ? p.b : null) : null} /></>} />
          );
        }) : anticipated.length ? anticipated.map((g) => {
          const pa = teamProjection(byRoster.get(g.a.rosterId), idx, live, upcoming), pb = teamProjection(byRoster.get(g.b.rosterId), idx, live, upcoming);
          const withP = idx && showProj();
          const mine = !!me && (g.a.people.includes(me as never) || g.b.people.includes(me as never));
          return <MatchCard key={g.id} mine={mine} head={`${mine ? 'Your game · ' : ''}${g.label ? `${g.label} · ` : ''}Week ${sel}`} status={g.state === 'live' ? 'live' : 'awaiting'}
            a={{ ...g.a, points: started ? g.a.points : undefined, proj: withP ? pa.projected ?? undefined : undefined }} b={{ ...g.b, points: started ? g.b.points : undefined, proj: withP ? pb.projected ?? undefined : undefined }} winner={null} />;
        }) : <div className="card empty">{sel > reg ? 'This round’s matchups aren’t set yet.' : 'No matchups posted for this week yet.'}</div>}
      </div>
      {anticipated.length > 0 && <p className="muted small">Anticipated: last week’s results set these games, but Sleeper hasn’t posted them yet. They’ll switch to the official matchups once it does.</p>}
      {byes.length > 0 && <p className="small"><b>On a bye:</b> {byes.map((t) => teamPeopleLabel(t.people)).join(', ')}. {byes.length === 1 ? 'Its roster still scores' : 'Their rosters still score'} and count{byes.length === 1 ? 's' : ''} toward this week’s awards.</p>}
    </section>
  );
}

/** One-line facts for a finished week: high, low, average, closest, biggest blowout. High, low, average and median
 *  count every team that scored that week, byes too (league decision, Dec 2026), the same as the weekly awards. */
export function WeekSummary({ pairs, season, week, raw, teams }: { pairs: ReturnType<typeof pairWeek>; season: string; week: number; raw?: SMatchup[]; teams?: SeasonData['teams'] }) {
  if (!pairs.length) return null;
  const paired = pairs.flatMap((p) => [p.a, p.b]);
  const extra = (raw ?? []).filter((m) => !paired.some((s) => s.rosterId === m.roster_id) && (m.players?.length || (m.custom_points ?? m.points ?? 0) !== 0)).map((m) => {
    const t = teams?.find((x) => x.rosterId === m.roster_id);
    return t ? { rosterId: m.roster_id, key: t.key, people: t.people, teamName: t.teamName, points: m.custom_points ?? m.points ?? 0 } : null;
  }).filter((x): x is NonNullable<typeof x> => !!x);
  const sides = [...paired, ...extra];
  const hi = [...sides].sort((x, y) => y.points - x.points)[0], lo = [...sides].sort((x, y) => x.points - y.points)[0];
  const avg = sides.reduce((s, x) => s + x.points, 0) / sides.length;
  const sortedPts = sides.map((x) => x.points).sort((x, y) => x - y);
  const median = (sortedPts[Math.floor((sortedPts.length - 1) / 2)] + sortedPts[Math.ceil((sortedPts.length - 1) / 2)]) / 2;
  const close = [...pairs].sort((x, y) => Math.abs(x.a.points - x.b.points) - Math.abs(y.a.points - y.b.points))[0];
  const blow = [...pairs].sort((x, y) => Math.abs(y.a.points - y.b.points) - Math.abs(x.a.points - x.b.points))[0];
  const nm = (t: { teamName: string }) => t.teamName;
  const unlucky = pairs.map((p) => (p.a.points < p.b.points ? p.a : p.b.points < p.a.points ? p.b : null)).filter((x): x is typeof sides[number] => !!x).sort((x, y) => y.points - x.points)[0];
  return (
    <div className="h2h-grid" style={{ marginBottom: 12 }}>
      <Link to={`/team/${season}/${hi.rosterId}`} className="h2h-cell"><span className="eyebrow">High score</span><b className="mono">{num(hi.points)}</b><span className="muted" style={{ fontSize: 12 }}>{nm(hi)}</span></Link>
      <Link to={`/team/${season}/${lo.rosterId}`} className="h2h-cell"><span className="eyebrow">Low score</span><b className="mono">{num(lo.points)}</b><span className="muted" style={{ fontSize: 12 }}>{nm(lo)}</span></Link>
      <div className="h2h-cell"><span className="eyebrow">League average</span><b className="mono">{num(avg)}</b><span className="muted" style={{ fontSize: 12 }}>median {num(median)}{extra.length ? ` · all ${sides.length} teams, byes included` : ''}</span></div>
      <Link to={matchupLink(season, week, close.matchupId)} className="h2h-cell"><span className="eyebrow">Closest game</span><b className="mono">{margin(Math.abs(close.a.points - close.b.points))}</b><span className="muted" style={{ fontSize: 12 }}>{nm(close.a)} vs {nm(close.b)}</span></Link>
      <Link to={matchupLink(season, week, blow.matchupId)} className="h2h-cell"><span className="eyebrow">Biggest margin</span><b className="mono">{num(Math.abs(blow.a.points - blow.b.points))}</b><span className="muted" style={{ fontSize: 12 }}>{nm(blow.a.points > blow.b.points ? blow.a : blow.b)} won</span></Link>
      {unlucky && <Link to={`/team/${season}/${unlucky.rosterId}`} className="h2h-cell"><span className="eyebrow">Best losing score</span><b className="mono">{num(unlucky.points)}</b><span className="muted" style={{ fontSize: 12 }}>{nm(unlucky)}{unlucky.points > median ? ', above the median' : ''}</span></Link>}
    </div>
  );
}

export function MyTeamPicker({ cur }: { cur: SeasonData }) {
  const [me, setMe] = useMyPerson();
  const { member } = useAuth();
  if (member) return null;
  return (
    <label className="muted" style={{ fontSize: 12.5, display: 'inline-flex', gap: 6, alignItems: 'center' }}>Your team
      <select value={me ?? ''} onChange={(e) => setMe(e.target.value || null)} aria-label="Your team">
        <option value="">Not set</option>
        {cur.teams.map((t) => <option key={t.key} value={t.people[0]}>{t.teamName} ({teamPeopleLabel(t.people)})</option>)}
      </select>
    </label>
  );
}

/** Where an award card goes: the player it's about (his game log), else the matchup, else the team that week.
 *  Never back to the page it's on. */
export const awardHref = (a: { pid?: string; matchupId?: number | null; rosterId?: number }, season: string, week: number) =>
  a.pid ? `/explore/player/${a.pid}?tab=gamelog&season=${season}&week=${week}` : a.matchupId != null ? matchupLink(season, week, a.matchupId) : a.rosterId != null ? `/team/${season}/${a.rosterId}` : `/league/around?tab=recap&season=${season}&week=${week}`;

/** Weekly superlatives from final player scores. Ours, not Sleeper's. */
export function WeeklyAwards({ cur, sg, week }: { cur: SeasonData; sg: SeasonGames; week: number }) {
  const players = usePlayers();
  const raw = sg.raw[week] ?? [];
  const list = useMemo(() => weeklySuperlatives(cur, raw, players.data), [cur, raw, players.data]);
  if (!raw.length) return null;
  return (
    <section className="card pad">
      <div className="sechead" style={{ margin: '0 0 6px' }}><h3>Week {week} awards</h3><Link to={`/league/around?tab=recap&season=${cur.season}&week=${week}`} className="eyebrow">Recap ›</Link></div>
      {!players.data && players.loading ? <Skeleton rows={3} h={40} /> : list.length ? (
        <div className="awards">
          {list.map((a) => (
            <Link key={a.key} to={awardHref(a, cur.season, week)} className="aw-mini" style={{ color: 'inherit', textDecoration: 'none' }}>
              <div className="eyebrow">{a.title}</div>
              <div className="award-val mono">{a.value}</div>
              <div style={{ fontSize: 13.5 }}><People ids={a.who} plain /></div>
              <div className="muted" style={{ fontSize: 12.5 }}>{a.text}</div>
              {a.runners && <ol className="aw-runners" start={2}>{a.runners.map((r, i) => <li key={i}><span className="rk">{r.rank}</span><span><People ids={r.who} plain />{r.note && <span className="muted"> · {r.note}</span>}</span><span className="mono">{r.value}</span></li>)}</ol>}
              {a.how && <div className="aw-how">{a.how}</div>}
            </Link>
          ))}
        </div>
      ) : <div className="muted">Awards post once the week’s scores are in.</div>}
      <p className="muted" style={{ fontSize: 11.5, margin: '6px 0 0' }}>Worked out from Sleeper’s final player scores. Lineup awards use the best legal lineup from each roster. Unofficial and for fun. Under each winner: 2nd and 3rd place.</p>
    </section>
  );
}
