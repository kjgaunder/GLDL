import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLeague } from '../lib/context';
import { useAuth } from '../lib/auth';
import { divisionalBracket, standings, DIVISIONAL_FROM, teamPeopleLabel, type Game, type SeasonData, type SeasonGames } from '../lib/model';
import { nextDeadline, upcoming } from '../lib/calendar';
import { useAsync, useNow } from '../lib/hooks';
import { sleeper, type SPlayer, type STransaction } from '../lib/sleeper';
import { HISTORY } from '../data/history';
import { MatchRows, BracketGame, Countdown, DataStatus, EventRow, People, RuleLinks, Trophy, realError } from '../components/ui';
import { MyTeamPicker, WeekGames, WeeklyAwards } from './HomeParts';
import { NewsTicker } from './News';
import { SeasonReview } from './SeasonReview';
import { StandingsTables } from './League';
import { fmtDate } from '../lib/time';
import { api, backendReady } from '../lib/backend';
import { payouts, rulesForSeason, ruleHref } from '../data/seasonRules';

const roundName = (w: number, start: number) => (w === start ? 'Wild Card & opening round' : w === start + 1 ? 'Semifinals & placement games' : w === start + 2 ? 'Championship week' : '');

const HomeAround = lazy(() => import('./AroundLeague').then((m) => ({ default: m.HomeAround })));

export default function Home() {
  const { current, games, phase, week, nfl, resolution } = useLeague();
  const now = useNow();
  const cur = current.data, sg = games.data;
  const err = realError(resolution) || realError(current);
  const live = (phase === 'regular' || phase === 'playoffs') && week > 0 && week < 99;
  const deadline = nextDeadline(now);
  const events = upcoming(now, 5);
  const nextEv = events[0];
  const auth = useAuth();
  const [showScores, setShowScores] = useState(() => { try { return localStorage.getItem('gldl.homeScores') !== '0'; } catch { return true; } });

  return (
    <>
      <div className="pagehead home-head">
        <div>
          <div className="eyebrow">{cur ? `${cur.season} season · ${phaseLabel(phase, week, cur)}` : 'Great Lakes Dynasty League'}</div>
          <h1>{greeting(now, auth.member?.display_name)}</h1>
          <p className="muted" style={{ margin: '2px 0 0', fontSize: 14 }}>{phase === 'playoffs' ? 'The playoffs are on. Here’s where every bracket stands.' : phase === 'regular' ? `Week ${week} of the Great Lakes Dynasty League.` : 'The offseason: lottery, keepers, the meeting and the draft.'}</p>
        </div>
        <Link to="/calendar" className="btn ghost">Calendar</Link>
      </div>
      {nextEv && (
        <Link to={`/calendar?event=${nextEv.id}`} className="card next-ev">
          <div><div className="eyebrow">Next up</div><b>{nextEv.title}</b><div className="muted" style={{ fontSize: 13 }}>{nextEv.whenLabel}</div></div>
          <div className="mono next-ev-cd">{nextEv.at && nextEv.exact ? <Countdown to={nextEv.at} /> : nextEv.certainty === 'approximate' ? 'date approx.' : ''}<span className="eyebrow">Open in calendar ›</span></div>
        </Link>
      )}
      <Announcements />
      <NewsTicker />
      {cur && (phase === 'regular' || phase === 'playoffs') && <Suspense fallback={null}><HomeAround /></Suspense>}
      {cur && (phase === 'regular' || phase === 'playoffs') && <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 12, margin: '-4px 0 8px', flexWrap: 'wrap' }}><MyTeamPicker cur={cur} /><Link to="/scores" className="eyebrow">All weeks & scores ›</Link></div>}
      {err && !cur && <ErrorPanel error={err} />}
      {deadline && deadline.id !== nextEv?.id && (
        <div className="deadline mini">
          <div className="eyebrow">Next deadline · <RuleLinks text={deadline.rule ?? ''} book={deadline.book} /></div>
          <h3>{deadline.title}</h3>
          <div className="mono" style={{ fontSize: 12.5 }}>{deadline.whenLabel}{deadline.at && deadline.exact && <> · <Countdown to={deadline.at} /></>}</div>
        </div>
      )}
      {cur && sg && phase === 'playoffs' && week <= 17 && <WeekGames cur={cur} sg={sg} week={week} sel={week} title={`Week ${week} games`} labels={sg.games} />}
      {cur && sg && phase === 'playoffs' && <><div style={{ display: 'flex', justifyContent: 'flex-end', margin: '0 0 4px' }}><label className="small" style={{ display: 'flex', gap: 6, alignItems: 'center' }}><input type="checkbox" checked={showScores} onChange={(e) => { setShowScores(e.target.checked); try { localStorage.setItem('gldl.homeScores', e.target.checked ? '1' : '0'); } catch { /* storage off */ } }} />Show scores in brackets</label></div><PlayoffBrackets cur={cur} sg={sg} week={week} noScores={!showScores} /></>}
      {cur && sg && phase === 'playoffs' && <Link to={`/brackets?season=${cur.season}`} className="eyebrow">Brackets with scores, past seasons ›</Link>}
      <div className="grid g2" style={{ marginTop: 14 }}>
        <div>
          {cur && sg && phase === 'playoffs' && Number(cur.season) >= DIVISIONAL_FROM && (
            <section>
              <div className="sechead"><h2>Final regular-season standings</h2><Link to="/league" className="eyebrow">League ›</Link></div>
              <ExpandableStandings cur={cur} sg={sg} />
            </section>
          )}
          {cur && sg && phase === 'regular' && <RegularHome cur={cur} sg={sg} week={week} />}
          {cur && phase === 'offseason' && <OffseasonHome cur={cur} sg={sg} />}
          {cur && !sg && games.loading && <div className="card empty">Loading matchups…</div>}
        </div>
        <aside className="grid" style={{ alignContent: 'start' }}>
          {cur && sg && (phase === 'regular' || phase === 'playoffs') && week > 1 && <WeeklyAwards cur={cur} sg={sg} week={Math.min(week - 1, 17)} />}
          <section className="card pad">
            <div className="sechead" style={{ margin: '0 0 4px' }}><h3>Key dates</h3><Link to="/calendar" className="eyebrow">Calendar ›</Link></div>
            {events.map((e) => <EventRow key={e.id} e={e} />)}
          </section>
          {cur && <LatestMoves cur={cur} week={week} />}
        </aside>
      </div>
      <footer className="home-foot">
        <DataStatus states={[current, games, nfl]} live={live} onRefresh={() => { current.refresh(true); games.refresh(true); }} />
        <span className="muted">Scores and rosters come from Sleeper{live ? ' and refresh every minute while games are on' : ''}. Tap refresh to pull the latest now.</span>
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

function phaseLabel(phase: string, week: number, cur: SeasonData) {
  const start = cur.league.settings.playoff_week_start || 15;
  if (phase === 'playoffs') return `Week ${Math.min(week, 17)} · ${roundName(Math.min(week, 17), start)}`;
  if (phase === 'regular') return `Regular season · Week ${week} of ${start - 1}`;
  return 'Season complete';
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
        <div className="bracket">
          <div className="bcol"><h4>Week {start} · Wild Card</h4><BracketGame g={G.wc1} teams={cur.teams} raw={sg.raw} season={cur.season} noScores={noScores} /><BracketGame g={G.wc2} teams={cur.teams} raw={sg.raw} season={cur.season} noScores={noScores} /></div>
          <div className="bcol"><h4>Week {start + 1} · Semifinals and 5th place</h4><BracketGame g={G.sf1} teams={cur.teams} raw={sg.raw} season={cur.season} noScores={noScores} /><BracketGame g={G.sf2} teams={cur.teams} raw={sg.raw} season={cur.season} noScores={noScores} /></div>
          <div className="bcol"><h4>Week {start + 2} · Championship and 3rd place</h4><BracketGame g={G.ch} teams={cur.teams} raw={sg.raw} season={cur.season} noScores={noScores} payout={`Champion ${pay.champion} · Runner-up ${pay.runnerUp}`} /><BracketGame g={G.p3} teams={cur.teams} raw={sg.raw} season={cur.season} noScores={noScores} payout={`Third place ${pay.third}`} /><BracketGame g={G.p5} teams={cur.teams} raw={sg.raw} season={cur.season} noScores={noScores} /></div>
        </div>
        <p className="muted" style={{ fontSize: 13, margin: '8px 0 0' }}>
          First-round byes: {byes.map((t, i) => t && <span key={i}>{i > 0 && ' and '}<b>{teamPeopleLabel(t.people)}</b></span>)}.{' '}
          {rulesForSeason(cur.season).book === '2026'
            ? <>Shown as Sleeper is pairing the games, by division seed. The 2026–27 edition’s <Link to={ruleHref('D1', '2026')}>D1</Link> describes an overall reseeded bracket instead; officials have been asked to confirm. Postseason ties go to the better seed (<Link to={ruleHref('F7', '2026')}>F7</Link>).</>
            : <>Teams stay in their division until Week {start + 2}. The fifth-place game (Week {start + 1}) does not change draft order. Ties go to the higher seed (<Link to="/rules/F3">F3</Link>).</>}
        </p>
      </section>
      <section>
        <div className="sechead"><h2>Toilet Bowl</h2><span className="eyebrow">Weeks {start}–{start + 1}</span></div>
        <div className="bracket two">
          <div className="bcol"><h4>Week {start} · Toilet Bowl opening round</h4><BracketGame g={G.lb1} teams={cur.teams} raw={sg.raw} season={cur.season} noScores={noScores} /><BracketGame g={G.lb2} teams={cur.teams} raw={sg.raw} season={cur.season} noScores={noScores} /></div>
          <div className="bcol"><h4>Week {start + 1} · Toilet Bowl Final and 7th place</h4><BracketGame g={G.tb} teams={cur.teams} raw={sg.raw} season={cur.season} noScores={noScores} /><BracketGame g={G.p7} teams={cur.teams} raw={sg.raw} season={cur.season} noScores={noScores} /></div>
        </div>
        {(() => { const p = HISTORY.find((h) => h.season === cur.season)?.punishment; return p && <div className="notice" style={{ marginTop: 10 }}><b>On the line:</b> the Toilet Bowl Final loser finishes tenth and must {p.charAt(0).toLowerCase() + p.slice(1)} by June 30 (<Link to={rulesForSeason(cur.season).book === '2026' ? ruleHref('F10', '2026') : '/rules/B3'}>{rulesForSeason(cur.season).book === '2026' ? 'F10' : 'B3'}</Link>). The winner finishes ninth and walks away with dignity, mostly.</div>; })()}
      </section>
    </>
  );
}

function RegularHome({ cur, sg, week }: { cur: SeasonData; sg: SeasonGames; week: number }) {
  const [sel, setSel] = useState(week);
  useEffect(() => setSel(week), [week]);
  const reg = sg.regularWeeks;
  return (
    <>
      <div className="weeksel" role="tablist" aria-label="Week">
        {Array.from({ length: reg }, (_, i) => i + 1).filter((w) => w <= Math.max(week + 1, 1)).map((w) => (
          <button key={w} role="tab" aria-selected={w === sel} className={`chip ${w === sel ? 'on' : ''}`} onClick={() => setSel(w)}>Wk {w}</button>
        ))}
      </div>
      <WeekGames cur={cur} sg={sg} week={week} sel={sel} title={sel === 1 ? 'Rivalry Week' : `Week ${sel} games`} />
      <section>
        <div className="sechead"><h2>Division standings</h2><Link to="/league" className="eyebrow">Full standings ›</Link></div>
        <ExpandableStandings cur={cur} sg={sg} />
      </section>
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
        <div className="notice info">The {cur.season} champion appears here once Sleeper marks the season complete. No projected winners.</div>
      )}
      <div className="sechead"><h2>Offseason road map</h2><Link to="/calendar" className="eyebrow">Calendar ›</Link></div>
      <div className="review">
        {upcoming(new Date(), 6, (e) => !!e.focus && e.focus !== 'game').map((e, i) => (
          <Link key={e.id} to={e.focus === 'lottery' || e.focus === 'draft' ? '/draft' : e.focus === 'meeting' ? '/meeting' : '/calendar'} className="rv rise" style={{ ['--i' as string]: i }}>
            <div className="eyebrow">{e.focus}{e.rule ? ` · ${e.rule}` : ''}</div>
            <div className="rv-big" style={{ fontSize: 20 }}>{e.title}</div>
            <div className="mono" style={{ fontSize: 12 }}>{e.whenLabel}</div>
            {e.at && e.exact && <div className="mono muted" style={{ fontSize: 12 }}><Countdown to={e.at} /></div>}
          </Link>
        ))}
      </div>
      <div className="tiles">
        <Link to="/draft" className="tile"><b>Draft Center</b><span>Lottery odds, simulator, pick order</span></Link>
        <Link to="/trade-lab?tab=values" className="tile"><b>Pick capital</b><span>Who owns what, and what it’s worth</span></Link>
        <Link to="/rosters?tab=ir" className="tile"><b>Keeper prep</b><span>Roster counts and IR before cuts</span></Link>
        <Link to="/proposals" className="tile"><b>Proposals</b><span>Rule and punishment ideas</span></Link>
      </div>
      <SeasonReview season={cur.season} />
    </section>
  );
}

function LatestMoves({ cur, week }: { cur: SeasonData; week: number }) {
  const w = Math.max(1, Math.min(week, 18));
  const tx = useAsync(async () => {
    const weeks = [w, w - 1].filter((x) => x >= 1);
    const lists = await Promise.all(weeks.map((x) => sleeper.transactions(cur.leagueId, x).then((r) => r.data).catch(() => [] as STransaction[])));
    return lists.flat().filter((t) => t.status === 'complete').sort((a, b) => (b.status_updated ?? b.created) - (a.status_updated ?? a.created)).slice(0, 8);
  }, [cur.leagueId, w]);
  const [players, setPlayers] = useState<Record<string, SPlayer>>();
  useEffect(() => { const t = setTimeout(() => sleeper.players().then((r) => setPlayers(r.data)).catch(() => {}), 1200); return () => clearTimeout(t); }, []);
  const pname = (id: string) => { const p = players?.[id]; return p ? `${p.full_name ?? `${p.first_name} ${p.last_name}`}${p.position ? ` (${p.position})` : ''}` : /^[A-Z]{2,3}$/.test(id) ? `${id} D/ST` : `Player ${id}`; };
  const owner = (rid: number) => { const t = cur.teams.find((x) => x.rosterId === rid); return t ? teamPeopleLabel(t.people) : `Roster ${rid}`; };
  const list = useMemo(() => tx.data ?? [], [tx.data]);
  return (
    <section className="card pad">
      <div className="sechead" style={{ margin: '0 0 4px' }}><h3>Latest moves</h3><span className="eyebrow">Weeks {Math.max(1, w - 1)}–{w}</span></div>
      {tx.loading && !tx.data && <div className="empty">Loading…</div>}
      {realError(tx) && <div className="empty">Transactions unavailable right now.</div>}
      {tx.data && !list.length && <div className="empty">No completed moves in the last two weeks.</div>}
      {list.map((t) => (
        <div className="ev" key={t.transaction_id}>
          <div>
            <div className="what" style={{ fontSize: 14 }}>{t.type === 'trade' ? 'Trade' : t.type === 'waiver' ? 'Waiver claim' : t.type === 'free_agent' ? 'Free agent' : 'Commissioner'} · {t.roster_ids.map(owner).join(' ↔ ')}</div>
            <div className="muted" style={{ fontSize: 13 }}>
              {Object.entries(t.adds ?? {}).map(([p, r]) => <div key={'a' + p}>+ {pname(p)}{t.type === 'trade' ? ` → ${owner(r)}` : ''}</div>)}
              {Object.entries(t.drops ?? {}).filter(([p]) => !t.adds || !(p in t.adds)).map(([p]) => <div key={'d' + p}>− {pname(p)}</div>)}
              {t.draft_picks.map((d, i) => <div key={i}>{d.season} round {d.round} pick ({owner(d.roster_id)}’s) → {owner(d.owner_id)}</div>)}
            </div>
          </div>
          <div className="when">{fmtDate(new Date(t.status_updated ?? t.created), { month: 'short', day: 'numeric' })}</div>
        </div>
      ))}
      <Link to={`/explore/moves?season=${cur.season}`} className="chip" style={{ marginTop: 10, display: 'inline-flex' }}>View all transactions ›</Link>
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

function Announcements() {
  const a = useAsync(() => (backendReady ? api.announcements() : Promise.resolve([])), []);
  const list = (a.data ?? []).filter((x) => new Date(x.publish_at) <= new Date() && (!x.expires_at || new Date(x.expires_at) > new Date()));
  if (!list.length) return null;
  return <div className="grid" style={{ marginBottom: 12 }}>{list.map((x) => <div key={x.id} className="notice info" role="note"><b>From the League Officials:</b> {x.body}</div>)}</div>;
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
        <div className="mhead"><span>{g.label}{g.weeks.length > 1 ? ' · two-week total' : ''}</span><span className="tag final">{g.final ? 'Final' : 'In progress'}</span></div>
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
      <StandingsTables cur={cur} games={reg} compact={!full} raw={full ? sg.raw : undefined} />
      <button className="btn ghost" style={{ marginTop: 6 }} aria-expanded={full} onClick={() => setFull(!full)}>{full ? 'Show fewer columns' : 'Show all standings columns'}</button>
    </>
  );
}
