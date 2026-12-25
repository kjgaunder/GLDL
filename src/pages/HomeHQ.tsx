// The top of Home: the lead story, this week's games, who's hurt and the next dates. Everything is about the viewer's team
// first when the site knows it, and about the week's biggest game when it doesn't.
import { useMemo, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useAll, usePlayers } from './exploreData';
import { leadGame, type HGame, type HSide } from './homeWeek';
import { leadStory } from '../lib/leadStory';
import { offLead } from '../lib/offLead';
import { useMyTeam } from '../lib/myTeam';
import { useAuth } from '../lib/auth';
import { backendReady } from '../lib/backend';
import { HISTORY } from '../data/history';
import { shortTeam, teamPeopleLabel, type SeasonData, type SeasonGames, type Team } from '../lib/model';
import { useLeaguePicks } from '../lib/leaguePicks';
import { PicksLine } from '../components/LeaguePicks';
import { initials, teamColor, TeamBadge, teamPaint } from '../components/kit';
import { MatchCard, ProjToggle, SignInLink } from '../components/ui';
import { severity } from '../lib/newsImpact';
import { playerName, playerPositions } from '../lib/allData';
import { gameNames, kickLabel, until, useNflWeek } from '../lib/nflNow';
import { arrived, useNow } from '../lib/hooks';
import { pairDecimals, runLine, scoreLine } from '../lib/format';
import type { Resolved } from '../lib/calendar';

const paint = (t: Team) => teamPaint(t.people);
const fix = (x: number, d: number) => x.toFixed(d);
const word = (g: HGame) => (g.status === 'live' ? 'Live' : g.status === 'final' ? 'Final' : g.status === 'awaiting' ? 'Anticipated' : 'Upcoming');

/** The two teams' chances as one bar in their own colors; scores in place of names once it's live. */
function Split({ a, b, big }: { a: HSide; b: HSide; big?: boolean }) {
  const p = a.pct == null ? 50 : Math.round(a.pct * 100), w = Math.min(84, Math.max(16, p));
  return <span className={`spl ${big ? 'big' : ''}`} role="img" aria-label={a.pct == null ? `${shortTeam(a.t.people)} against ${shortTeam(b.t.people)}` : `${shortTeam(a.t.people)} ${p}%, ${shortTeam(b.t.people)} ${100 - p}%`}><i style={{ ...paint(a.t), width: `${w}%` }}>{big && w >= 34 && <b>{initials(a.t.people)}</b>}{a.pct != null && <em>{p}%</em>}</i><i style={{ ...paint(b.t), width: `${100 - w}%` }}>{b.pct != null && <em>{100 - p}%</em>}{big && 100 - w >= 34 && <b>{initials(b.t.people)}</b>}</i></span>;
}

/** The week's lead story and the game it is about. Home shows that game once, in the lead, and leaves it out of the list below. */
export function useLead(cur: SeasonData, sg: SeasonGames, week: number, games: HGame[]) {
  const { me } = useMyTeam(), all = useAll(), task = HISTORY.find((h) => h.season === cur.season)?.punishment;
  const L = useMemo(() => leadStory({ cur, games: sg.games, every: all.data?.games ?? [], week, me, next: games.map(leadGame), task: task ? task.charAt(0).toLowerCase() + task.slice(1) : null }), [cur, sg, all.data, week, me, games, task]);
  const ready = arrived(all), G = ready && L ? games.find((g) => g.a.t.rosterId === L.g.a && g.b.t.rosterId === L.g.b) : undefined;
  return { L, G, ready };
}
export function LeadBand({ cur, sg, week, games, wait }: { cur: SeasonData; sg: SeasonGames; week: number; games: HGame[]; /** shown until the league's history is in, so the headline doesn't change under you */ wait: ReactNode }) {
  const { team } = useMyTeam(), auth = useAuth(), nfl = useNflWeek(cur.season, week).now, t = useNow(60_000).getTime();
  const { L, G, ready } = useLead(cur, sg, week, games);
  if (!ready) return <>{wait}</>;
  if (!L || !G) return null; const first = L.g.a === L.rid ? G.a : G.b, second = first === G.a ? G.b : G.a, live = G.status === 'live' || G.status === 'final', d = live && first.pts != null && second.pts != null ? (G.status === 'live' ? runLine : scoreLine)(first.pts, second.pts).d : 0;
  return (
    <section className="hq" style={paint(first.t)}>
      <p className="hq-k"><span>{L.kicker}</span><span>{G.status === 'live' ? <b className="on">Live</b> : G.status === 'final' ? 'Final' : nfl?.next ? kickLabel(nfl.next, t) : ''}</span></p>
      <h1>{L.head}</h1>
      <p className="hq-t">{L.text}</p>
      <Link to={G.to} className="hq-g"><Split a={first} b={second} big /><span className="hq-n"><span>{first.pct != null && <strong className="hq-p">{Math.round(first.pct * 100)}%</strong>}{teamPeopleLabel(first.t.people)}{live && first.pts != null ? <b>{fix(first.pts, d)}</b> : first.proj != null ? <small>projected {Math.round(first.proj)}</small> : null}</span><span>{second.pct != null && first.pct != null && <strong className="hq-p">{100 - Math.round(first.pct * 100)}%</strong>}{teamPeopleLabel(second.t.people)}{live && second.pts != null ? <b>{fix(second.pts, d)}</b> : second.proj != null ? <small>projected {Math.round(second.proj)}</small> : null}</span></span></Link>
      <dl>{L.stats.map((s) => <div key={s.l}><dt>{s.l}</dt><dd>{s.v}</dd></div>)}</dl>
      {!team && <p className="hq-s"><Link to="/my">Pick your team</Link> and Home opens to it.{backendReady && auth.ready && !auth.member && <> Manager? <SignInLink>Sign in here</SignInLink></>}</p>}
    </section>
  );
}

/** The offseason's lead: the next big date once it's close, otherwise the champion. */
export function OffBand({ cur, sg, events, fallback }: { cur: SeasonData; sg?: SeasonGames; events: Resolved[]; fallback: ReactNode }) {
  const all = useAll(), { team } = useMyTeam(), auth = useAuth(), now = useNow(60_000).getTime(), over = cur.league.status === 'complete', season = over ? cur.season : String(Number(cur.season) - 1), games = useMemo(() => [...(all.data?.games ?? []), ...(sg?.games ?? [])], [all.data, sg]);
  const champ = HISTORY.find((h) => h.season === season)?.champions[0]?.people ?? null, titles = champ ? HISTORY.filter((h) => Number(h.season) < Number(season) && h.champions.some((c) => c.people.join() === champ.join())).length : 0;
  const L = offLead({ season, games, cur, champion: champ, titles, events, now, day: (ms) => Date.parse(new Date(ms).toLocaleDateString('en-CA', { timeZone: 'America/Detroit' })) }); if (!L) return <>{fallback}</>;
  return (
    <section className="hq" style={L.people ? { ['--tc' as string]: teamColor(L.people) } : undefined}>
      <p className="hq-k"><span>{L.kicker}</span><span>{L.right}</span></p>
      <h1>{L.head}</h1><p className="hq-t">{L.text}</p>
      {L.stats.length > 0 && <dl>{L.stats.map((s) => <div key={s.l}><dt>{s.l}</dt><dd>{s.v}</dd></div>)}</dl>}
      <p className="hq-s"><Link to={L.to}>{L.go}</Link>{!team && <> <Link to="/my">Pick your team</Link> and Home opens to it.</>}{backendReady && auth.ready && !auth.member && <> Manager? <SignInLink>Sign in here</SignInLink></>}</p>
    </section>
  );
}

/** GLDL LIVE in one line: on while NFL games are being played, otherwise when the next one starts. */
export function LiveLine({ season, week }: { season: string; week: number }) {
  const { now } = useNflWeek(season, week), t = useNow(60_000).getTime(); if (!now) return null; const n = now.next, replay = now.started ? week : week - 1;
  if (now.on.length) return <Link to="/live" className="ll on"><b>GLDL LIVE</b><span>{now.on.length === 1 ? `${gameNames(now.on)} is on` : `${now.on.length} NFL games are on`}</span><em>Watch</em></Link>;
  if (!n && replay < 1) return null;
  return <Link to="/live" className="ll"><b>GLDL LIVE</b><span>{n ? `${now.started ? 'Next' : 'Starts'} ${kickLabel(n, t).replace(/^(Today|Tomorrow)/, (x) => x.toLowerCase())}${n.kick != null ? `, ${until(n.kick, t)}` : ''}` : 'This week’s games are over'}</span>{replay >= 1 && <em>{now.started ? 'Scores' : 'Last week’s replay'}</em>}</Link>;
}

const seed = (t: Team) => `${t.wins}–${t.losses}${t.ties ? `–${t.ties}` : ''}`;
function Poster({ g, week, picks }: { g: HGame; week: number; picks: ReturnType<typeof useLeaguePicks> }) {
  const side = (x: HSide) => ({ people: x.t.people, teamName: x.t.teamName, rosterId: x.t.rosterId, points: x.pts ?? undefined, proj: x.proj ?? undefined, rec: seed(x.t) }), won = g.status === 'final' && g.a.pts != null && g.b.pts != null ? (g.a.pts > g.b.pts ? 'a' : g.b.pts > g.a.pts ? 'b' : 'tie') : null, toPlay = g.status === 'live' && g.a.left != null && g.b.left != null;
  return <MatchCard head={(g.label ?? `Week ${week}`).replace(' · ', ', ')} status={g.status} a={side(g.a)} b={side(g.b)} winner={won} to={g.to} mine={g.mine} foot={<>{toPlay && <span className="gcd-l"><span>{g.a.left} to play</span><span>{g.b.left} to play</span></span>}<PicksLine picks={picks} a={g.a.t as never} b={g.b.t as never} /></>} />;
}
function Row({ g }: { g: HGame }) {
  const live = g.status === 'live' || g.status === 'final', d = live && g.a.pts != null && g.b.pts != null ? pairDecimals(g.a.pts, g.b.pts) : 0, pd = g.a.proj != null && g.b.proj != null ? pairDecimals(g.a.proj, g.b.proj) : 0, val = (s: HSide) => (live && s.pts != null ? fix(s.pts, d) : s.proj != null ? fix(s.proj, pd) : '');
  return <Link to={g.to} className={`hr ${g.mine ? 'mine' : ''}`}><span className="hr-l">{g.label ? g.label.replace(' · ', ', ') : 'This week'}{live && <em className={g.status}>{word(g)}</em>}</span><span className="hr-g"><TeamBadge people={g.a.t.people} size="sm" /><b>{shortTeam(g.a.t.people)}</b><span className="hr-v">{val(g.a)}</span><span className="hr-v r">{val(g.b)}</span><b className="r">{shortTeam(g.b.t.people)}</b><TeamBadge people={g.b.t.people} size="sm" /></span><Split a={g.a} b={g.b} /></Link>;
}
/** Playoff games (and your own) as posters, the rest as one line each. */
export function HomeGames({ cur, sg, week, games: every, byes, awaiting }: { cur: SeasonData; sg: SeasonGames; week: number; games: HGame[]; byes: Team[]; awaiting: boolean }) {
  // the lead story's game is at the top of Home already: it isn't repeated here (4.0)
  const lead = useLead(cur, sg, week, every).G, games = lead ? every.filter((g) => g.id !== lead.id) : every;
  const picks = useLeaguePicks(week <= 17 ? cur.season : undefined, week), post = week > sg.regularWeeks, order = [/^Championship/, /^Semifinal/, /^Wild Card/, /^Third/, /^Fifth/, /^Seventh/, /Toilet Bowl Final/, /./], rank = (g: HGame) => order.findIndex((r) => r.test(g.label ?? 'x')), sorted = [...games].sort((x, y) => Number(y.mine) - Number(x.mine) || rank(x) - rank(y)), top = sorted.filter((g) => g.mine || (post && g.type === 'playoff' && /^(Championship|Semifinal|Wild Card)/.test(g.label ?? ''))), rest = sorted.filter((g) => !top.includes(g));
  if (!games.length) return null;
  const beside = top.length % 2 === 1 ? rest.slice(0, 3) : [], below = rest.slice(beside.length);
  return (
    <section>
      <div className="sechead"><h2>{lead ? (post ? 'The other games' : `The rest of Week ${week}`) : post ? 'The games' : `Week ${week}`}</h2><span className="sechead-tools"><ProjToggle /><Link to="/scores" className="eyebrow">All weeks</Link></span></div>
      {/* on a wide screen the posters sit two across: an odd one out would leave half the row empty, so the first few
          one-line games stack beside it (Kyle, Dec 24, 2026). On a phone everything is one column, in the same order. */}
      <div className="pss">{top.map((g) => <Poster key={g.id} g={g} week={week} picks={picks} />)}{beside.length > 0 && <div className="hrs side">{beside.map((g) => <Row key={g.id} g={g} />)}</div>}</div>
      {below.length > 0 && <div className="hrs">{below.map((g) => <Row key={g.id} g={g} />)}</div>}
      <p className="small muted" style={{ margin: '6px 0 0' }}>{every.some((g) => g.a.proj != null) ? 'Projections from Sleeper; the bars are each team’s chance to win.' : ''}{awaiting ? ' Last week’s results set these games, and Sleeper hasn’t posted them yet.' : ''}{byes.length ? ` On a bye: ${byes.map((t) => shortTeam(t.people)).join(', ')}.` : ''}</p>
    </section>
  );
}

/** Starters with an injury tag, for the games being played this week: yours first. */
export function HomeHurt({ sg, week, games }: { sg: SeasonGames; week: number; games: HGame[] }) {
  const P = usePlayers().data, { team } = useMyTeam(); if (!P || !games.length) return null; const SEV = { out: 0, doubtful: 1, questionable: 2 } as Record<string, number>;
  const lineup = (r: number) => { for (const w of [week, week - 1]) { const s = sg.raw[w]?.find((m) => m.roster_id === r)?.starters?.filter((p) => p && p !== '0'); if (s?.length) return s; } return []; };
  const l = games.flatMap((g) => [g.a.t, g.b.t].flatMap((t) => lineup(t.rosterId).flatMap((pid) => { const s = severity(P[pid]); return s in SEV ? [{ pid, t, s, big: g.type === 'playoff' }] : []; }))).sort((a, b) => Number(b.t === team) - Number(a.t === team) || Number(b.big) - Number(a.big) || SEV[a.s] - SEV[b.s]).slice(0, 6);
  if (!l.length) return null;
  return <section><div className="sechead"><h2>Who’s hurt</h2><Link to="/players?tab=news&f=injury" className="eyebrow">All injuries</Link></div><div className="hh">{l.map((x) => { const st = P[x.pid]?.injury_status, part = P[x.pid]?.injury_body_part; return <Link key={x.pid} to={`/explore/player/${x.pid}`} className={x.s} style={paint(x.t)}><span className={`pos ${playerPositions(P, x.pid)[0] ?? ''}`}>{playerPositions(P, x.pid)[0] ?? ''}</span><span><b>{playerName(P, x.pid)}</b> <small>{st?.toLowerCase() === 'ir' ? 'IR' : st?.toLowerCase()}{part ? `, ${part.toLowerCase()}` : ''}</small></span><em>{shortTeam(x.t.people)}</em></Link>; })}</div><p className="small muted">From this week’s lineups, or last week’s until they’re set.</p></section>;
}

const KIND: Record<string, string> = { deadline: 'Deadline', lottery: 'Lottery', draft: 'Draft', meeting: 'Meeting', game: 'Games' };
/** The next dates, each in the color of what it is. */
export function HomeDates({ events, max = 3 }: { events: Resolved[]; max?: number }) {
  const now = useNow(60_000).getTime(); if (!events.length) return null;
  return <section><div className="sechead"><h2>Coming up</h2><Link to="/s/office#g-calendar" className="eyebrow">Calendar</Link></div><div className="hdates">{events.slice(0, max).map((e) => { const at = e.at, day = (ms: number) => Date.parse(new Date(ms).toLocaleDateString('en-CA', { timeZone: 'America/Detroit' })), days = at ? Math.round((day(at.getTime()) - day(now)) / 864e5) : null, f = (o: Intl.DateTimeFormatOptions) => (at ? at.toLocaleDateString('en-US', { ...o, timeZone: 'America/Detroit' }) : ''); return <Link key={e.id} to={`/s/office?event=${e.id}`} className={`k-${e.focus ?? 'other'}`}><span className="hd-d"><small>{f({ month: 'short' })}</small><b>{f({ day: 'numeric' })}</b></span><span className="hd-t"><b>{e.title}</b><small>{[KIND[e.focus ?? ''] ?? 'Date', e.whenLabel.replace(/^\w+, \w+ \d+, \d+( · )?/, ''), days == null || days < 0 ? '' : days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`].filter(Boolean).join(', ')}</small></span></Link>; })}</div></section>;
}
