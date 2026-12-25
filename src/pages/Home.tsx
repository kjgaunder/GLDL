import { Fold, Skeleton } from '../components/kit';
import { useMyTeam } from '../lib/myTeam';
import { Suspense, lazy, useMemo, useState, type ReactNode } from 'react';
import { ClinchTracker } from '../components/ClinchTracker';
import { ForYou } from '../components/ForYou';
import { Link } from 'react-router-dom';
import { useLeague } from '../lib/context';
import { useAuth } from '../lib/auth';
import { divisionalBracket, standings, DIVISIONAL_FROM, teamPeopleLabel, type Game, type SeasonData, type SeasonGames } from '../lib/model';
import { upcoming, type Resolved } from '../lib/calendar';
import { useNow } from '../lib/hooks';
import { HISTORY } from '../data/history';
import { MatchRows, DataStatus, SignInLink, realError } from '../components/ui';
import { backendReady } from '../lib/backend';
import { HomeDates, HomeGames, HomeHurt, LeadBand, LiveLine, OffBand } from './HomeHQ';
import { useHomeWeek } from './homeWeek';
import { titleChance } from '../lib/titleChance';
import { DidYouKnow } from '../components/DidYouKnow';
import { HomeBulletin, HomeTiles, RecentViewed } from './HomeTiles';
import { HomeMoves } from './HomeMoves';
import { ThisWeekHistory } from '../components/ThisWeekHistory';
import { AwardSnapshot } from '../components/AwardRace';
import { useAll, useMoves, usePlayers } from './exploreData';
import { BracketTree, BMini } from '../components/BracketTree';
// below the fold and heavy (news pulls in the player-value model; standings pull in the odds simulator), so they
// load after the first screen instead of with it
const NewsTicker = lazy(() => import('../components/NewsTicker').then((m) => ({ default: m.NewsTicker })));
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
  const off = phase === 'offseason', events = upcoming(now, 6, off ? (e) => !!e.focus && e.focus !== 'game' : undefined);
  const auth = useAuth();
  const [showScores, setShowScores] = useState(() => { try { return localStorage.getItem('gldl.homeScores') !== '0'; } catch { return true; } });
  const [mePerson] = useMyPerson(), [wide] = useState(() => typeof matchMedia !== 'undefined' && matchMedia('(min-width: 1000px)').matches);
  const myKey = cur?.teams.find((t) => mePerson && t.people.includes(mePerson))?.key;

  if (err && !cur) return <><Band title="Great Lakes Dynasty League" sub="Est. 2021" /><ErrorPanel error={err} /></>;
  const playing = cur && sg && inSeason && week >= 1 && week <= 17, flip = (on: boolean) => { setShowScores(on); try { localStorage.setItem('gldl.homeScores', on ? '1' : '0'); } catch { /* storage blocked */ } };
  // On a phone everything is one list in the order given; on a wide screen the second group sits in its own column.
  const main = <>
    <At n={5}><Suspense fallback={null}><NewsTicker /></Suspense></At>
    {cur && sg && phase === 'playoffs' && <At n={8}>
      <details className="emb-how" open={wide}><summary>Championship bracket</summary><label className="small hb-l"><input type="checkbox" checked={showScores} onChange={(e) => flip(e.target.checked)} />Show scores</label><PlayoffBrackets cur={cur} sg={sg} week={week} noScores={!showScores} fold /></details>
      {Number(cur.season) >= DIVISIONAL_FROM && <details className="emb-how"><summary>Final regular-season standings</summary><ExpandableStandings cur={cur} sg={sg} /></details>}
    </At>}
    {cur && sg && phase === 'regular' && <At n={8}><section><div className="sechead"><h2>Division standings</h2><Link to="/league" className="eyebrow">Full standings</Link></div><ExpandableStandings cur={cur} sg={sg} /></section></At>}
    {cur && phase === 'offseason' && <At n={8}><OffseasonHome cur={cur} /></At>}
    {inSeason && <At n={11}><Suspense fallback={null}><HomeAround /></Suspense></At>}
    {/* the league's latest trades, claims and cuts close the page (4.4.10) */}
    {cur && <At n={13}><HomeMoves cur={cur} /></At>}
  </>;
  const side = <>
    <At n={6}><HomeBulletin inSeason={inSeason} week={week} /></At>
    <At n={7}><HomeDates events={events} max={off ? 6 : 3} /></At>
    {inSeason && <At n={9}><HomeAwards /></At>}
    {inSeason && cur && <At n={10}><ThisWeekHistory season={cur.season} week={Math.min(week, 17)} /></At>}
    <At n={12}><HomeTiles cur={cur} off={off} /><RecentViewed /></At>
  </>;
  return (
    <>
      {playing ? <InSeason cur={cur} sg={sg} week={week} me={mePerson} myKey={myKey} phase={phase} main={main} side={side} /> : cur && !sg && inSeason ? <Skeleton rows={6} /> : <>
        <Lead title={cur ? bandTitle(phase, week, cur) : 'Great Lakes Dynasty League'} sub={cur ? `${cur.season} season${phase === 'offseason' ? ' · complete' : ` · Week ${Math.min(week, 17)}`}` : 'Est. 2021'} name={auth.member?.display_name} signIn={backendReady && auth.ready && !auth.member} off={cur && phase === 'offseason' ? { cur, sg, events } : undefined} />
        <div className="hg"><div className="hg-m">{cur && sg && mePerson && myKey && <At n={1}><ForYou cur={cur} sg={sg} week={0} me={mePerson} /></At>}<At n={3}><DidYouKnow /></At>{main}</div><div className="hg-s">{side}</div></div>
      </>}
      <footer className="home-foot">
        <DataStatus states={[current, games, nfl]} live={live} onRefresh={() => { current.refresh(true); games.refresh(true); }} />
        <span className="muted">From Sleeper{live ? ', refreshing every minute during games' : ''}.</span>
      </footer>
    </>
  );
}

const At = ({ n, children }: { n: number; children: ReactNode }) => <div className="hg-i" style={{ order: n }}>{children}</div>;
/** The season's Home: the lead story, live, your team, the games, a discovery and who's hurt, then the rest. */
function InSeason({ cur, sg, week, me, myKey, phase, main, side }: { cur: SeasonData; sg: SeasonGames; week: number; me: string | null; myKey?: string; phase: string; main: ReactNode; side: ReactNode }) {
  const H = useHomeWeek(cur, sg, week), title = useMemo(() => titleChance(cur, H.games, me), [cur, H.games, me]);
  return (
    <>
      <LeadBand cur={cur} sg={sg} week={week} games={H.games} wait={<Band title="Great Lakes Dynasty League" sub="Est. 2021" />} />
      <LiveLine season={cur.season} week={week} />
      <div className="hg">
        <div className="hg-m">
          {me && myKey && <At n={1}><ForYou cur={cur} sg={sg} week={week} me={me} title={title} />{phase === 'regular' && <ClinchTracker sd={cur} games={sg.games} teamKey={myKey} title="Your playoff race" bare />}</At>}
          <At n={2}><HomeGames cur={cur} sg={sg} week={week} games={H.games} byes={H.byes} awaiting={H.awaiting} /></At>
          <At n={3}><DidYouKnow /></At>
          {main}
        </div>
        <div className="hg-s"><At n={4}><HomeHurt sg={sg} week={week} games={H.games} /></At>{side}</div>
      </div>
    </>
  );
}
function Lead({ off, ...p }: Parameters<typeof Band>[0] & { off?: { cur: SeasonData; sg?: SeasonGames; events: Resolved[] } }) { return off ? <OffBand {...off} fallback={<Band {...p} />} /> : <Band {...p} />; }
function Band({ title, sub, name, signIn }: { title: string; sub: string; name?: string | null; signIn?: boolean }) {
  return <section className="hq"><p className="hq-k"><span>{greeting(useNow(), name)}</span></p><h1>{title}</h1><p className="hq-t">{sub}</p>{signIn && <p className="hq-s">Manager? <SignInLink>Sign in here</SignInLink></p>}</section>;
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

export function PlayoffBrackets({ cur, sg, week, noScores, fold }: { cur: SeasonData; sg: SeasonGames; week: number; noScores?: boolean; /** Home: the title race open, the placement games and Toilet Bowl one tap away */ fold?: boolean }) {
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
  const pay = payouts(cur.season), rest = (body: ReactNode) => (fold ? <details className="emb-how"><summary>Placement games and the Toilet Bowl</summary>{body}</details> : body);
  return (
    <>
      <section>
        {!fold && <div className="sechead"><h2>Championship bracket</h2><span className="eyebrow">Weeks {start}–{start + 2}</span></div>}
        <BracketTree teams={cur.teams} raw={sg.raw} season={cur.season} noScores={noScores} rounds={[
          { title: `Wk ${start} · Wild Card`, games: [G.wc1, G.wc2] },
          { title: `Wk ${start + 1} · Semifinals`, games: [G.sf1, G.sf2] },
          { title: `Wk ${start + 2} · Championship`, games: [G.ch], notes: [`🏆 ${pay.champion} · runner-up ${pay.runnerUp}`] },
        ]} />
        {!fold && <div className="bt-extra">
          <BMini g={G.p3} teams={cur.teams} raw={sg.raw} season={cur.season} noScores={noScores} title={`Wk ${start + 2} · 3rd place`} note={`${pay.third}`} />
          <BMini g={G.p5} teams={cur.teams} raw={sg.raw} season={cur.season} noScores={noScores} title={`Wk ${start + 1} · 5th place`} />
        </div>}
        <Fold>
          First-round byes: {byes.map((t, i) => t && <span key={i}>{i > 0 && ' and '}<b>{teamPeopleLabel(t.people)}</b></span>)}.{' '}
          {rulesForSeason(cur.season).book === '2026'
            ? <>Shown as Sleeper is pairing the games, by division seed. The 2026–27 edition’s <Link to={ruleHref('D1', '2026')}>D1</Link> describes an overall reseeded bracket instead; officials have been asked to confirm. Postseason ties go to the better seed (<Link to={ruleHref('F7', '2026')}>F7</Link>).</>
            : <>Teams stay in their division until Week {start + 2}. The fifth-place game (Week {start + 1}) does not change draft order. Ties go to the higher seed (<Link to="/rules/F3">F3</Link>).</>}
        </Fold>
      </section>
      {rest(<section>
        {fold && <div className="bt-extra"><BMini g={G.p3} teams={cur.teams} raw={sg.raw} season={cur.season} noScores={noScores} title={`Wk ${start + 2} · 3rd place`} note={`${pay.third}`} /><BMini g={G.p5} teams={cur.teams} raw={sg.raw} season={cur.season} noScores={noScores} title={`Wk ${start + 1} · 5th place`} /></div>}
        <div className="sechead"><h2>Toilet Bowl</h2><span className="eyebrow">Weeks {start}–{start + 1}</span></div>
        <BracketTree teams={cur.teams} raw={sg.raw} season={cur.season} noScores={noScores} rounds={[
          { title: `Wk ${start} · Opening round`, games: [G.lb1, G.lb2] },
          { title: `Wk ${start + 1} · Toilet Bowl Final`, games: [G.tb], notes: ['Loser finishes 10th'] },
        ]} />
        <div className="bt-extra"><BMini g={G.p7} teams={cur.teams} raw={sg.raw} season={cur.season} noScores={noScores} title={`Wk ${start + 1} · 7th place`} /></div>
        {(() => { const p = HISTORY.find((h) => h.season === cur.season)?.punishment; return p && <div className="notice" style={{ marginTop: 10 }}><b>On the line:</b> the Toilet Bowl Final loser finishes tenth and must {p.charAt(0).toLowerCase() + p.slice(1)} by June 30 (<Link to={rulesForSeason(cur.season).book === '2026' ? ruleHref('F10', '2026') : '/rules/B3'}>{rulesForSeason(cur.season).book === '2026' ? 'F10' : 'B3'}</Link>). The winner finishes ninth and walks away with dignity, mostly.</div>; })()}
      </section>)}
    </>
  );
}

/** Once the season is over, the four things an owner reaches for come first on Home (4.2): his Season Wrapped, the
 *  trophy room, the lottery and his keepers. A visitor gets the league's versions of the same four. */
function SeasonOverGo({ cur, season }: { cur: SeasonData; season: string }) {
  const { team } = useMyTeam(), rid = (team ?? cur.teams[0])?.rosterId;
  return (
    <nav className="wk-go" aria-label="After the season">
      {rid != null && cur.season === season && <Link to={`/wrapped/${season}/${rid}`}>{team ? 'Your Season Wrapped' : 'Season Wrapped'}<small>{team ? 'your season in cards' : 'every team’s season in cards'}</small></Link>}
      <Link to="/hall">Trophy room<small>the champion, awards, the punishment</small></Link>
      <Link to="/draft?tab=lottery">Draft lottery<small>odds, the simulator, the draw</small></Link>
      <Link to="/draft?tab=keepers">Keepers<small>{team ? 'plan yours' : 'every team’s'}</small></Link>
    </nav>
  );
}
function OffseasonHome({ cur }: { cur: SeasonData }) {
  // a new league that hasn't drafted yet still looks back on the season before it
  const season = cur.league.status === 'complete' ? cur.season : String(Number(cur.season) - 1);
  return <><SeasonOverGo cur={cur} season={season} /><Suspense fallback={<Skeleton rows={3} h={60} />}><SeasonReview season={season} /></Suspense><Suspense fallback={null}><OffseasonStories season={season} /></Suspense></>;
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
