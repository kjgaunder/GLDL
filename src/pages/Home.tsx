import { Fold, Skeleton } from '../components/kit';
import { Suspense, lazy, useEffect, useState } from 'react';
import { inLiveWindow } from '../lib/live';
import { ClinchTracker } from '../components/ClinchTracker';
import { ForYou } from '../components/ForYou';
import { Link } from 'react-router-dom';
import { useLeague } from '../lib/context';
import { useAuth } from '../lib/auth';
import { divisionalBracket, pairWeek, standings, weekStarted, DIVISIONAL_FROM, teamPeopleLabel, type Game, type SeasonData, type SeasonGames } from '../lib/model';
import { upcoming } from '../lib/calendar';
import { useNow } from '../lib/hooks';
import { HISTORY } from '../data/history';
import { MatchRows, Countdown, DataStatus, People, Trophy, realError } from '../components/ui';
import { MyTeamPicker, WeekGames } from './HomeParts';
import { HomeBulletin, HomeTiles, RecentViewed } from './HomeTiles';
import { ThisWeekHistory } from '../components/ThisWeekHistory';
import { AwardSnapshot } from '../components/AwardRace';
import { useAll, useMoves, usePlayers } from './exploreData';
import { BracketTree, BMini } from '../components/BracketTree';
// below the fold and heavy (news pulls in the player-value model; standings pull in the odds simulator), so they
// load after the first screen instead of with it
const NewsTicker = lazy(() => import('./News').then((m) => ({ default: m.NewsTicker })));
const SeasonReview = lazy(() => import('./SeasonReview').then((m) => ({ default: m.SeasonReview })));
const StandingsTables = lazy(() => import('./League').then((m) => ({ default: m.StandingsTables })));
import { payouts, rulesForSeason, ruleHref } from '../data/seasonRules';
import { useMyPerson } from '../lib/gameday';
import { awardsHidden, setAwardsHidden } from '../components/prefs';

const roundName = (w: number, start: number) => (w === start ? 'Wild Card & opening round' : w === start + 1 ? 'Semifinals & placement games' : w === start + 2 ? 'Championship week' : '');

const OffseasonStories = lazy(() => import('./HomeStories'));
const HomeAround = lazy(() => import('./AroundLeague').then((m) => ({ default: m.HomeAround })));

export default function Home() {
  const { current, games, phase, week, nfl, resolution } = useLeague();
  const inSeason = !!current.data && (phase === 'regular' || phase === 'playoffs');
  const now = useNow();
  const cur = current.data, sg = games.data;
  const err = realError(resolution) || realError(current);
  const live = (phase === 'regular' || phase === 'playoffs') && week > 0 && week < 99;
  const events = upcoming(now, 5);
  const nextEv = events[0];
  const auth = useAuth();
  const [showScores, setShowScores] = useState(() => { try { return localStorage.getItem('gldl.homeScores') !== '0'; } catch { return true; } });
  const [mePerson] = useMyPerson();
  const myKey = cur?.teams.find((t) => mePerson && t.people.includes(mePerson))?.key;

  return (
    <>
      <section className="band gold home-band">
        <div className="home-band-top">{live && sg && weekStarted(sg.raw[week]) && <span className="livedot" aria-hidden="true" />}{greeting(now, auth.member?.display_name)}</div>
        <h1>{cur ? bandTitle(phase, week, cur) : 'Great Lakes Dynasty League'}</h1>
        <div className="home-band-sub">{cur ? `${cur.season} season${phase === 'offseason' ? ' · complete' : ` · Week ${Math.min(week, 17)}`}` : 'Est. 2021'}</div>
      </section>
      {cur && (phase === 'regular' || phase === 'playoffs') && inLiveWindow() && <Link to="/live" className="lv-promo"><span className="lv-dot" /><b>GLDL LIVE</b><span>Fantasy RedZone is on: every score as it happens</span><em>Open ›</em></Link>}
      {cur && sg && (phase === 'regular' || phase === 'playoffs') && mePerson && myKey && <YourWeek cur={cur} sg={sg} week={week} phase={phase} me={mePerson} myKey={myKey} />}
      {/* Scores first during the season: your matchup sorts to the top */}
      {cur && (phase === 'regular' || phase === 'playoffs') && <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12, margin: '0 0 8px', flexWrap: 'wrap' }}><MyTeamPicker cur={cur} /><Link to="/scores" className="eyebrow">All weeks & scores ›</Link></div>}
      {cur && sg && phase === 'playoffs' && week <= 17 && <WeekGames cur={cur} sg={sg} week={week} sel={week} title={`Week ${week} games`} labels={sg.games} />}
      {cur && sg && phase === 'regular' && <RegularHome cur={cur} sg={sg} week={week} part="games" />}
      <HomeBulletin next={nextEv} inSeason={inSeason} week={week} />
      {/* offseason: the section tiles are the main way in, so they stay near the top */}
      {phase === 'offseason' && <><HomeTiles cur={cur} /><RecentViewed /></>}
      {err && !cur && <ErrorPanel error={err} />}
      {cur && sg && phase === 'playoffs' && <><div style={{ display: 'flex', justifyContent: 'flex-end', margin: '0 0 4px' }}><label className="small" style={{ display: 'flex', gap: 6, alignItems: 'center' }}><input type="checkbox" checked={showScores} onChange={(e) => { setShowScores(e.target.checked); try { localStorage.setItem('gldl.homeScores', e.target.checked ? '1' : '0'); } catch { /* storage off */ } }} />Show scores in brackets</label></div><PlayoffBrackets cur={cur} sg={sg} week={week} noScores={!showScores} /></>}
      <div style={{ marginTop: 14 }}>
        <div>
          {cur && sg && phase === 'playoffs' && Number(cur.season) >= DIVISIONAL_FROM && (
            <section>
              <div className="sechead"><h2>Final regular-season standings</h2><Link to="/league" className="eyebrow">League ›</Link></div>
              <ExpandableStandings cur={cur} sg={sg} />
            </section>
          )}
          {cur && sg && phase === 'regular' && <RegularHome cur={cur} sg={sg} week={week} part="standings" />}
          {cur && phase === 'offseason' && <OffseasonHome cur={cur} sg={sg} />}
          {cur && !sg && games.loading && <div className="card empty">Loading matchups…</div>}
        </div>
      </div>
      {/* in season: the race (games, bracket, standings) comes first, then awards and league chatter, then shortcuts */}
      {inSeason && <HomeAwards />}
      {inSeason && cur && <ThisWeekHistory season={cur.season} week={Math.min(week, 17)} />}
      {inSeason && <Suspense fallback={null}><HomeAround /></Suspense>}
      <Suspense fallback={null}><NewsTicker /></Suspense>
      {inSeason && <><HomeTiles cur={cur} /><RecentViewed /></>}
      <footer className="home-foot">
        <DataStatus states={[current, games, nfl]} live={live} onRefresh={() => { current.refresh(true); games.refresh(true); }} />
        <span className="muted">From Sleeper{live ? ', refreshing every minute during games' : ''}.</span>
      </footer>
    </>
  );
}

function greeting(now: Date, name?: string | null) {
  const h = Number(new Intl.DateTimeFormat('en-US', { hour: 'numeric', hour12: false, timeZone: 'America/Detroit' }).format(now)) % 24;
  const part = h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  const first = name?.split(/\s+/)[0];
  return first ? `${part}, ${first}` : `Welcome to the GLDL`;
}

function bandTitle(phase: string, week: number, cur: SeasonData) {
  const start = cur.league.settings.playoff_week_start || 15;
  if (phase === 'playoffs') return roundName(Math.min(week, 17), start) || 'Playoffs';
  if (phase === 'regular') return `Week ${week}`;
  return 'Offseason';
}

/** Your team at a glance: record and whether you play this week. Hidden until you pick your team. */
/** Your week in one box (Dec 22, 2026): your team and this week's game, what to do this week, and your playoff race
 *  (regular season). The parts with nothing to say leave the box. */
function YourWeek({ cur, sg, week, phase, me, myKey }: { cur: SeasonData; sg: SeasonGames; week: number; phase: string; me: string; myKey: string }) {
  return (
    <section className="yw" aria-label="Your week">
      <YourTeam cur={cur} sg={sg} week={week} phase={phase} />
      <div className="yw-body">
        <ForYou cur={cur} sg={sg} week={week} me={me} bare />
        {phase === 'regular' && <ClinchTracker sd={cur} games={sg.games} raw={sg.raw} teamKey={myKey} title="Your playoff race" bare />}
      </div>
    </section>
  );
}

function YourTeam({ cur, sg, week, phase }: { cur: SeasonData; sg: SeasonGames; week: number; phase: string }) {
  const [me] = useMyPerson();
  const t = cur.teams.find((x) => me && x.people.includes(me as never));
  if (!t) return null;
  const start = cur.league.settings.playoff_week_start || 15;
  const playing = pairWeek(cur, week, sg.raw[week] ?? []).some((p) => p.a.rosterId === t.rosterId || p.b.rosterId === t.rosterId);
  const reg = sg.games.filter((g) => g.type === 'regular');
  const bye = phase === 'playoffs' && week === start && Number(cur.season) >= DIVISIONAL_FROM && standings(cur.teams, reg).divs.some((d) => d[0]?.team.rosterId === t.rosterId);
  const rec = `${t.wins}–${t.losses}${t.ties ? `–${t.ties}` : ''}`;
  return (
    <Link to={`/team/${cur.season}/${t.rosterId}`} className="your-team">
      <span className="yt-main">
        <span className="yt-lab">Your team · {rec}</span>
        <span className="yt-name">{t.teamName}</span>
        <span className="yt-sub">{playing ? 'Your game is first in the list below' : bye ? 'First-round bye as division winner' : 'No game this week'}</span>
      </span>
      <span className={`yt-badge ${playing ? 'on' : ''}`}>{playing ? `Wk ${week}` : bye ? 'BYE' : 'Off'}</span>
    </Link>
  );
}



export function PlayoffBrackets({ cur, sg, week, noScores }: { cur: SeasonData; sg: SeasonGames; week: number; noScores?: boolean }) {
  const start = cur.league.settings.playoff_week_start || 15;
  const reg = sg.games.filter((g) => g.type === 'regular');
  if (Number(cur.season) < DIVISIONAL_FROM) {
    const post = sg.games.filter((g) => g.type !== 'regular');
    return <PastBrackets games={post} season={cur.season} />;
  }
  const b = divisionalBracket(cur, reg, week, sg.raw);
  const G = Object.fromEntries(b.games.map((g) => [g.id, g]));
  const st = standings(cur.teams, reg);
  const byes = st.divs.map((d) => d[0]?.team);
  const pay = payouts(cur.season);
  return (
    <>
      <section>
        <div className="sechead"><h2>Championship bracket</h2><span className="eyebrow">Weeks {start}–{start + 2}</span></div>
        <BracketTree teams={cur.teams} raw={sg.raw} season={cur.season} noScores={noScores} rounds={[
          { title: `Wk ${start} · Wild Card`, games: [G.wc1, G.wc2] },
          { title: `Wk ${start + 1} · Semifinals`, games: [G.sf1, G.sf2] },
          { title: `Wk ${start + 2} · Championship`, games: [G.ch], notes: [`🏆 ${pay.champion} · runner-up ${pay.runnerUp}`] },
        ]} />
        <div className="bt-extra">
          <BMini g={G.p3} teams={cur.teams} raw={sg.raw} season={cur.season} noScores={noScores} title={`Wk ${start + 2} · 3rd place`} note={`${pay.third}`} />
          <BMini g={G.p5} teams={cur.teams} raw={sg.raw} season={cur.season} noScores={noScores} title={`Wk ${start + 1} · 5th place`} />
        </div>
        <Fold>
          First-round byes: {byes.map((t, i) => t && <span key={i}>{i > 0 && ' and '}<b>{teamPeopleLabel(t.people)}</b></span>)}.{' '}
          {rulesForSeason(cur.season).book === '2026'
            ? <>Shown as Sleeper is pairing the games, by division seed. The 2026–27 edition’s <Link to={ruleHref('D1', '2026')}>D1</Link> describes an overall reseeded bracket instead; officials have been asked to confirm. Postseason ties go to the better seed (<Link to={ruleHref('F7', '2026')}>F7</Link>).</>
            : <>Teams stay in their division until Week {start + 2}. The fifth-place game (Week {start + 1}) does not change draft order. Ties go to the higher seed (<Link to="/rules/F3">F3</Link>).</>}
        </Fold>
      </section>
      <section>
        <div className="sechead"><h2>Toilet Bowl</h2><span className="eyebrow">Weeks {start}–{start + 1}</span></div>
        <BracketTree teams={cur.teams} raw={sg.raw} season={cur.season} noScores={noScores} rounds={[
          { title: `Wk ${start} · Opening round`, games: [G.lb1, G.lb2] },
          { title: `Wk ${start + 1} · Toilet Bowl Final`, games: [G.tb], notes: ['Loser finishes 10th'] },
        ]} />
        <div className="bt-extra"><BMini g={G.p7} teams={cur.teams} raw={sg.raw} season={cur.season} noScores={noScores} title={`Wk ${start + 1} · 7th place`} /></div>
        {(() => { const p = HISTORY.find((h) => h.season === cur.season)?.punishment; return p && <div className="notice" style={{ marginTop: 10 }}><b>On the line:</b> the Toilet Bowl Final loser finishes tenth and must {p.charAt(0).toLowerCase() + p.slice(1)} by June 30 (<Link to={rulesForSeason(cur.season).book === '2026' ? ruleHref('F10', '2026') : '/rules/B3'}>{rulesForSeason(cur.season).book === '2026' ? 'F10' : 'B3'}</Link>). The winner finishes ninth and walks away with dignity, mostly.</div>; })()}
      </section>
    </>
  );
}

function RegularHome({ cur, sg, week, part }: { cur: SeasonData; sg: SeasonGames; week: number; part: 'games' | 'standings' }) {
  const [sel, setSel] = useState(week);
  useEffect(() => setSel(week), [week]);
  const reg = sg.regularWeeks;
  if (part === 'standings') return (
    <section>
      <div className="sechead"><h2>Division standings</h2><Link to="/league" className="eyebrow">Full standings ›</Link></div>
      <ExpandableStandings cur={cur} sg={sg} />
    </section>
  );
  return (
    <>
      <div className="weeksel" role="tablist" aria-label="Week">
        {Array.from({ length: reg }, (_, i) => i + 1).filter((w) => w <= Math.max(week + 1, 1)).map((w) => (
          <button key={w} role="tab" aria-selected={w === sel} className={`chip ${w === sel ? 'on' : ''}`} onClick={() => setSel(w)}>Wk {w}</button>
        ))}
      </div>
      <WeekGames cur={cur} sg={sg} week={week} sel={sel} title={sel === 1 ? 'Rivalry Week' : `Week ${sel} games`} />
    </>
  );
}

function OffseasonHome({ cur, sg }: { cur: SeasonData; sg?: SeasonGames }) {
  const complete = cur.league.status === 'complete';
  let champ: { people: string[]; teamName?: string } | undefined;
  if (complete && sg && Number(cur.season) >= DIVISIONAL_FROM) {
    const b = divisionalBracket(cur, sg.games.filter((g) => g.type === 'regular'), 99, sg.raw);
    const t = b.champion && cur.teams.find((x) => x.key === b.champion!.key);
    if (t) champ = { people: t.people, teamName: t.teamName };
  }
  const hist = HISTORY.find((h) => h.season === cur.season)?.champions[0];
  if (!champ && complete && hist) champ = { people: hist.people };
  return (
    <section>
      {champ ? (
        <div className="champ-hero"><Trophy /><div><div className="eyebrow">{cur.season} champion</div><h2><People ids={champ.people} /></h2>{champ.teamName && <div>{champ.teamName}</div>}</div></div>
      ) : (
        <div className="notice info">The {cur.season} champion shows here as soon as Sleeper records the Championship result.</div>
      )}
      <Suspense fallback={null}><OffseasonStories season={cur.season} /></Suspense>
      <div className="sechead"><h2>Offseason road map</h2><Link to="/s/office#g-calendar" className="eyebrow">Calendar ›</Link></div>
      <div className="review">
        {upcoming(new Date(), 6, (e) => !!e.focus && e.focus !== 'game').map((e, i) => (
          <Link key={e.id} to={e.focus === 'lottery' || e.focus === 'draft' ? '/draft' : e.focus === 'meeting' ? '/meeting' : '/s/office#g-calendar'} className="rv rise" style={{ ['--i' as string]: i }}>
            <div className="eyebrow">{FOCUS_LABEL[e.focus ?? ''] ?? e.focus}{e.rule ? ` · ${e.rule.includes(',') ? 'Rules' : 'Rule'} ${e.rule}` : ''}</div>
            <div className="rv-big" style={{ fontSize: 20 }}>{e.title}</div>
            <div className="mono" style={{ fontSize: 12 }}>{e.whenLabel}</div>
            {e.at && e.exact && <div className="mono muted" style={{ fontSize: 12 }}><Countdown to={e.at} /></div>}
          </Link>
        ))}
      </div>
      <div className="tiles">
        <Link to="/draft" className="tile"><b>Draft Center</b><span>Lottery odds, simulator, pick order</span></Link>
        <Link to="/trade-center?tab=calc&lab-tab=values" className="tile"><b>Pick capital</b><span>Who owns what, and what it’s worth</span></Link>
        <Link to="/teams?tab=rosters&ros-tab=ir" className="tile"><b>Keeper prep</b><span>Roster counts and IR before cuts</span></Link>
        <Link to="/meeting?tab=proposals" className="tile"><b>Proposals</b><span>Rule and punishment ideas</span></Link>
      </div>
      <Suspense fallback={<Skeleton rows={3} h={60} />}><SeasonReview season={cur.season} /></Suspense>
    </section>
  );
}

export function ErrorPanel({ error }: { error: Error }) {
  return (
    <div className="notice" role="alert">
      <b>Sleeper data is not loading.</b> {error.message} The rulebook, calendar and documented history still work. <Link to="/status">Open the connection check</Link>.
    </div>
  );
}


/** Seasons before divisions: Sleeper's own winners and losers brackets, grouped by round. */
export function PastBrackets({ games, season }: { games: Game[]; season: string }) {
  const pay = payouts(season);
  const champ = games.filter((g) => g.type === 'playoff'), cons = games.filter((g) => g.type === 'consolation');
  const cols = (list: Game[]) => [...new Set(list.map((g) => g.weeks.join('–')))].map((w) => ({ w, games: list.filter((g) => g.weeks.join('–') === w) }));
  const card = (g: Game) => {
    const what = g.label === 'Championship' ? 'Decides 1st and 2nd.' : g.label === 'Third place' ? 'Decides 3rd and 4th.' : g.label === 'Fifth place' ? 'Decides 5th and 6th.' : g.label === 'Semifinal' ? 'Winner reaches the Championship; loser plays for third.' : g.type === 'consolation' ? 'Losers bracket. Results set the next draft lottery order.' : '';
    const payout = g.label === 'Championship' ? `Champion ${pay.champion} · Runner-up ${pay.runnerUp}` : g.label === 'Third place' ? `Third place ${pay.third}` : undefined;
    return (
      <div key={g.id} className={`card bgame ${g.label === 'Championship' ? 'champ' : ''}`}>
        <div className="mhead"><span>{g.label}{g.weeks.length > 1 ? ' · two-week total' : ''}</span><span className="tag final"> {g.final ? 'Final' : 'In progress'}</span></div>
        <div className="mrows"><MatchRows a={g.a} b={g.b} done={g.final} winner={g.winner} /></div>
        {what && <div className="muted" style={{ fontSize: 11.5, marginTop: 4 }}>{what}</div>}
        {payout && <div className="payout">{payout}</div>}
      </div>
    );
  };
  return (
    <>
      <section>
        <div className="sechead"><h2>Championship bracket</h2><span className="eyebrow">{season} · four-team playoff</span></div>
        <div className="bracket">{cols(champ).map((c) => <div key={c.w} className="bcol"><h4>Weeks {c.w}</h4>{c.games.map(card)}</div>)}</div>
      </section>
      {cons.length > 0 && <section>
        <div className="sechead"><h2>Losers bracket</h2></div>
        <div className="bracket">{cols(cons).map((c) => <div key={c.w} className="bcol"><h4>Weeks {c.w}</h4>{c.games.map(card)}</div>)}</div>
      </section>}
    </>
  );
}

/** Compact standings with a button that opens every column (Max PF, efficiency, division record…). */
export function ExpandableStandings({ cur, sg }: { cur: SeasonData; sg: SeasonGames }) {
  const [full, setFull] = useState(false);
  const reg = sg.games.filter((g) => g.type === 'regular');
  return (
    <>
      <Suspense fallback={<Skeleton rows={4} h={36} />}><StandingsTables cur={cur} games={reg} compact={!full} raw={full ? sg.raw : undefined} /></Suspense>
      <button className="btn ghost" style={{ marginTop: 6 }} aria-expanded={full} onClick={() => setFull(!full)}>{full ? 'Show fewer columns' : 'Show all standings columns'}</button>
    </>
  );
}

const FOCUS_LABEL: Record<string, string> = { deadline: 'Deadline', lottery: 'Lottery', draft: 'Draft', meeting: 'Meeting', game: 'Games' };

/** Projected awards on Home during the season: MVP, Manager of the Year and Unluckiest Team, with pace. */
function HomeAwards() {
  const { current, games } = useLeague();
  const all = useAll(); const moves = useMoves(all.data); const players = usePlayers();
  const [hidden, setHidden] = useState(awardsHidden());
  const sd = current.data; const sg = games.data;
  if (!sd || !sg) return null;
  const lastWk = Math.max(0, ...sg.games.filter((g) => g.final && g.type === 'regular').map((g) => g.weeks[0]));
  return (
    <section>
      <div className="sechead"><h2>{lastWk < sg.regularWeeks ? 'Projected awards' : 'Award leaders'}</h2><span className="sechead-tools">{!hidden && <Link className="eyebrow" to="/league/around">All 8 awards ›</Link>}<button className="chip" aria-expanded={!hidden} onClick={() => { setAwardsHidden(!hidden); setHidden(!hidden); }}>{hidden ? 'Show' : 'Hide'}</button></span></div>
      {!hidden && <AwardSnapshot sd={sd} games={sg.games} wr={moves.data?.wr ?? []} regW={sg.regularWeeks} lastWk={lastWk} players={players.data as never} />}
    </section>
  );
}
