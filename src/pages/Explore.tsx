import { BIG_PLAYS_FROM, SeasonBigPlays } from './SeasonBigPlays';
import { formerOk, useShowFormer } from '../lib/former';
import { FormerSwitch } from '../components/FormerSwitch';
import { SeasonAgain } from '../components/SeasonAgain';
import { TeamGm } from '../components/TeamGm';
import { TeamNemesis } from '../components/Nemesis';
import { DidYouKnow } from '../components/DidYouKnow';
import { mKey } from '../lib/gmData';
import { liveParams } from '../lib/query';
import { Related, usePageTab, PLink, Embedded } from '../components/nav';
import { margin, vsScore, whole, plural, num, ordinal, scorePair } from '../lib/format';
import { AwardIcon, Trophy as TrophyArt } from '../components/art';
import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { Storylines, useStoryCtx } from '../components/Storylines';
import { forSeason, forTeam, franchiseReport, personStories } from '../lib/stories';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { type AllData } from '../lib/allData';
import { allTime, formatOf, headToHead, pct, recordBook, peopleSorted, noGameScores } from '../lib/history';
import { useAll, useMoves, usePlayers, useRows } from './exploreData';
import { playerName } from '../lib/allData';
import type { SPlayer } from '../lib/sleeper';
import { AwardsPanel } from './Insights';
import { HISTORY, type HistSeason } from '../data/history';
import { personById, type PersonId } from '../data/league';
import { personName, shortPerson, teamPeopleLabel, type Game, shortLabel } from '../lib/model';
import { DataStatus, MatchCard, People, Person, Trophy, realError, h2hLink } from '../components/ui';
import { gameHref, gameTag, gameWhen, isSeries, weekly } from '../lib/games';
const Estimate2021 = lazy(() => import('./Season2021').then((m) => ({ default: m.Estimate2021 })));
import { DataTable, More, Skeleton, TeamBadge, Fold } from '../components/kit';
import { rivalries } from '../lib/rivalries';
import { useMyTeam } from '../lib/myTeam';
import { BestPicks } from './DraftHindsight';
import { SeasonReview, WeeklyGrid } from './SeasonReview';
import { StandingsTables } from './League';
import { RivalrySummary, meetings } from './RivalryParts';
import { pickName } from '../lib/moves';
import { ManagerShelf } from '../components/Badges';

const fmtRec = (w: number, l: number, t = 0) => `${w}–${l}${t ? `–${t}` : ''}`;
const coverageNote = (all?: AllData, err?: Error) => err && !all ? <div className="notice" style={{ margin: '10px 0' }}>Sleeper game logs are unavailable, so head-to-head and records are limited to the documented season summaries. <Link to="/status">Connection check</Link></div> : null;

const RivalryWeek = lazy(() => import('./RivalryWeek'));
const H2HLeague = lazy(() => import('./H2HLeague'));

export function ExploreHub() {
  const all = useAll();
  const rows = useRows(all.data);
  const lines = allTime(rows, all.data?.games ?? []);
  const titles = HISTORY.flatMap((h) => h.champions.map((c) => ({ season: h.season, ...c })));
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow">Since 2021</div><h1>Champions &amp; seasons</h1></div><DataStatus states={[all]} /></div>
      {coverageNote(all.data, realError(all))}
      <section>
        <div className="sechead"><h2>Trophy room</h2></div>
        <div className="trophy-shelf">
          {titles.map((t, i) => (
            <Link key={i} to={`/explore/season/${t.season}`} className={`card pad trophy-card ${i === 0 ? 'tr-1' : i < 3 ? 'tr-2' : 'tr-3'}`}>
              <TrophyArt size={i === 0 ? 56 : i < 3 ? 36 : 24} />
              <span className="eyebrow">{t.season} · {t.label ?? 'Champion'}</span>
              <b><People ids={t.people} plain /></b>
              {t.points != null && <span className="mono small">{num(t.points)}</span>}
            </Link>
          ))}
        </div>
        <CoChampions2022 />
      </section>
      <div className="grid g2">
        <div>
          <div className="sechead"><h2>Seasons</h2><span className="eyebrow">2021–{HISTORY[0].season}</span></div>
          <div className="chips">{HISTORY.map((h) => <Link key={h.season} className="chip" to={`/explore/season/${h.season}`}>{h.season}{h.coverage === 'partial' ? ' · partial' : ''}</Link>)}</div>
          <Rivalries games={all.data?.games} />
        </div>
        <aside>
          <div className="sechead"><h3>Most titles</h3></div>
          <MostTitles lines={lines} />
        </aside>
      </div>
    </>
  );
}

/** Everyone with a title, most first. Tied leaders all get the crown. Former managers are left off until the
 *  site-wide switch is on, and the wording follows: with them hidden it names the leader among current managers. */
export function MostTitles({ lines }: { lines: { person: PersonId; titles: string[] }[] }) {
  const [showFormer] = useShowFormer();
  const every = lines.filter((l) => l.titles.length), hidden = every.filter((l) => personById(l.person)?.former).length;
  const withTitles = every.filter((l) => showFormer || !personById(l.person)?.former).sort((a, b) => b.titles.length - a.titles.length || personName(a.person).localeCompare(personName(b.person)));
  const top = withTitles[0]?.titles.length ?? 0;
  const leaders = withTitles.filter((l) => l.titles.length === top);
  const among = !showFormer && hidden > 0 ? ' among current managers' : '';
  return (
    <div className="card pad">
      {leaders.length > 1 ? <p className="muted" style={{ fontSize: 12.5, marginTop: 0 }}>{leaders.length}-way tie for the most titles{among} ({top} each).</p>
        : leaders.length === 1 && among ? <p className="muted" style={{ fontSize: 12.5, marginTop: 0 }}>{personName(leaders[0].person)} leads current managers with {top} title{top === 1 ? '' : 's'}.</p> : null}
      {withTitles.map((l) => (
        <div className="ev" key={l.person}>
          <div className="what"><Person id={l.person} />{l.titles.length === top && <span className="tag gold" style={{ marginLeft: 6 }}>{leaders.length > 1 ? 'Tied leader' : 'Leader'}</span>}</div>
          <div className="mono">{l.titles.length} · {[...l.titles].sort().join(', ')}</div>
        </div>
      ))}
      <p className="muted" style={{ fontSize: 12, marginBottom: 0 }}>The 2022 co-championship counts as a title for both managers.</p>
      {hidden > 0 && <div className="chips" style={{ marginTop: 10 }}><FormerSwitch /></div>}
    </div>
  );
}

/** Why 2022 has two champions. League-specific facts only come from the league's own records. */
export function CoChampions2022() {
  return (
    <details className="cochamp" style={{ marginTop: 8 }}>
      <summary style={{ fontSize: 13, cursor: 'pointer' }}>Why does 2022 have two champions?</summary>
      <div style={{ fontSize: 12.5, lineHeight: 1.5 }}>
        <p>On January 2, 2023 (NFL Week 17, during the GLDL championship), Bills safety Damar Hamlin went into cardiac arrest on the field during Bills–Bengals on Monday Night Football. The game was suspended that night and the NFL later cancelled it, so players from both teams never finished the week.</p>
        <p>Sleeper scored the GLDL final 310.36–309.02 for Ryan Gaunder. The league’s history document marks the season with a Damar Hamlin designation and names both Ryan Gaunder and Kyle Krager as 2022 champions. The 2024 rulebook’s winner list shows Kyle Krager as champion and Ryan Gaunder as runner-up.</p>
        <p>The site follows the history document and shows both titles. The records don’t say how the decision was made, so the site doesn’t guess. Head-to-head counts the game by Sleeper’s score. Officials can correct this.</p>
      </div>
    </details>
  );
}

/** The season's best storylines across every team. */
function SeasonStories({ season }: { season: string }) {
  const { C, loadingMore } = useStoryCtx();
  const items = useMemo(() => (C ? forSeason(C, season) : null), [C, season]);
  return <Storylines items={items} max={6} title={`${season} storylines`} loading={loadingMore} />;
}

export function SeasonPage() {
  const { season = '' } = useParams();
  const all = useAll();
  const rows = useRows(all.data);
  const h = rows.find((x) => x.season === season);
  const [tab, tabBar] = usePageTab([{ key: 'overview', label: 'Overview' }, { key: 'standings', label: 'Standings' }, { key: 'playoffs', label: 'Playoffs' }, { key: 'weeks', label: season === '2021' ? 'Estimated scoring' : 'Week by week' }, ...(Number(season) >= BIG_PLAYS_FROM ? [{ key: 'plays', label: 'Biggest plays' }] : [])]);
  if (!h) return <div className="empty">No season {season}.</div>;
  const games = (all.data?.games ?? []).filter((g) => g.season === season);
  const post = games.filter((g) => g.type !== 'regular');
  const weeks = [...new Set(games.filter((g) => g.type === 'regular').map((g) => g.weeks[0]))].sort((a, b) => a - b);
  const sd = all.data?.seasons.find((s) => s.season === season);
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow">Season</div><h1>League history</h1></div><span className="yr">{season}</span></div>
      {tabBar}
      {tab === 'overview' && <><SeasonSummary h={h} />
        {season === '2021' && <p className="notice small" style={{ marginTop: 12 }}>2021 was played before the league moved to Sleeper, so its games and scores were never saved. <Link to="?tab=weeks"><b>See the estimate of what each roster scored ›</b></Link></p>}
      <SeasonStories season={season} />
      <SeasonAgain season={season} />
      <SeasonReview season={season} /></>}
      {tab === 'standings' && <><div className="sechead"><h2>Regular season</h2><span className="eyebrow">{h.teams} teams</span></div>
      <div className="tbl-wrap card">
        <table className="tbl">
          <thead><tr><th>{h.standings[0]?.division ? 'Seed' : 'Rank'}</th><th>Manager</th><th>Team</th><th className="num">Record</th><th className="num">Points for</th></tr></thead>
          <tbody>{h.standings.map((r, i) => {
            const st = sd?.teams.find((t) => t.people.join() === r.people.join());
            const team = r.team ?? st?.teamName;
            return <tr key={i}><td className="rk">{r.rank ?? '—'}{r.division ? <span className="sub">Div {r.division}</span> : null}</td><td className="mgr"><People ids={r.people} badge /></td><td>{team ? (st ? <Link to={`/team/${season}/${st.rosterId}`}>{team}</Link> : team) : <span className="muted">—</span>}</td><td className="num">{r.wins != null ? fmtRec(r.wins, r.losses ?? 0) : 'Unknown'}</td><td className="num">{r.pf != null ? num(r.pf) : 'Unknown'}</td></tr>;
          })}</tbody>
        </table>
      </div>
      <p className="muted" style={{ fontSize: 12.5 }}>Final ranks as the league recorded them. Source: {h.source}. {h.notes?.join(' ')}</p>
      {sd && weeks.length > 0 && (
        <details className="card pad" style={{ marginTop: 10 }}>
          <summary style={{ cursor: 'pointer', fontWeight: 700 }}>Full standings from Sleeper: PA, Max PF, Max PA, efficiency, division record…</summary>
          <StandingsTables cur={sd} games={games.filter((g) => g.type === 'regular')} raw={all.data?.raw[season]?.raw} />
        </details>
      )}
      </>}
      {tab === 'playoffs' && (post.length ? null : <div className="card empty">No postseason games in the data for {season}.</div>)}
      {tab === 'playoffs' && post.length > 0 && (<><div className="sechead"><h2>Postseason</h2><Link to={`/league?tab=bracket&season=${season}`} className="eyebrow">Bracket view ›</Link></div><div className="mlist">{post.map((g) => <GameCard key={g.id} g={g} />)}</div></>)}
      {tab === 'plays' && <SeasonBigPlays season={season} />}
      {tab === 'weeks' && (weeks.length > 0 ? (
        <>
          {sd && <WeeklyGrid sd={sd} games={games} raw={all.data?.raw[season]?.raw} />}
          <Link to={`/scores?season=${season}`} className="eyebrow">Week-by-week scoreboards, awards and standings ›</Link>
        </>
      ) : season === '2021' ? <><div className="notice" style={{ marginTop: 14 }}>2021 was played outside Sleeper, so its games, records and weekly scores were never saved. What is above is what the league has on record. Below is an estimate of what each roster scored, clearly marked.</div><Suspense fallback={<Skeleton rows={4} h={70} />}><Estimate2021 /></Suspense></> : !all.data && <div className="empty">Weekly results load from Sleeper.</div>)}
      <Related items={[
        { to: `/league?tab=bracket&season=${season}`, title: `${season} brackets`, sub: 'Playoffs and Toilet Bowl' },
        { to: `/scores?season=${season}`, title: `${season} scoreboards`, sub: 'Every week’s matchups' },
        { to: `/draft?tab=history&part=classes&season=${season}`, title: `${season} draft`, sub: 'Every pick and how it turned out' },
        { to: `/explore/trades?season=${season}`, title: `${season} trades`, sub: 'Every deal that season' },
        { to: '/hall', title: 'All seasons', sub: 'Trophy room and history' },
      ]} />
    </>
  );
}

function SeasonSummary({ h }: { h: HistSeason }) {
  return (
    <div className="grid g2e">
      {h.champions.length ? (
        <div className="champ-hero" style={{ alignItems: 'start' }}>
          <Trophy />
          <div>
            {h.champions.map((c, i) => <div key={i} style={{ marginBottom: 6 }}><div className="eyebrow">{c.label ?? 'Champion'} · Weeks {h.championshipWeeks}</div><h2><People ids={c.people} plain /></h2><div className="mono">{c.points != null ? num(c.points) : 'Score unknown'}</div></div>)}
            {h.runnerUp && <div style={{ opacity: 0.8 }}><div className="eyebrow">Runner-up</div><b><People ids={h.runnerUp.people} plain /></b> <span className="mono">{h.runnerUp.points != null ? num(h.runnerUp.points) : 'Unknown'}</span></div>}
            {h.season === '2022' && <CoChampions2022 />}
          </div>
        </div>
      ) : <div className="notice info">Champion not yet decided. See the <Link to={`/league?tab=bracket&season=${h.season}`}>bracket</Link>.</div>}
      <div className="card pad" style={{ borderLeft: '4px solid var(--s5)', background: 'var(--warn-bg)' }}>
        <div className="eyebrow" style={{ color: 'var(--red-ink)' }}><AwardIcon name="Toilet Bowl" size={26} /> {h.bottom?.label ?? 'Toilet Bowl loser'}</div>
        <h3>{h.bottom ? <People ids={h.bottom.people} /> : 'To be determined'}</h3>
        <div className="eyebrow" style={{ color: 'var(--red-ink)', marginTop: 10 }}><AwardIcon name="Punishment" size={26} /> Punishment</div>
        <h3>{h.punishment ?? 'None'}</h3>
      </div>
    </div>
  );
}

function GameCard({ g }: { g: Game }) {
  return <MatchCard head={`${g.season} · ${gameWhen(g)}${isSeries(g) ? ' (two-week total)' : ''}`} status={g.final ? 'final' : 'live'} a={g.a} b={g.b} winner={g.winner} to={gameHref(g)} />;
}

export function AllTime() {
  const all = useAll();
  const rows = useRows(all.data);
  const [sp, setSp] = useSearchParams();
  const [showFormer] = useShowFormer();
  const who = (sp.get('who') ?? (showFormer ? 'all' : 'current')) as 'current' | 'former' | 'all';
  const isFormer = (id: PersonId) => !!personById(id)?.former;
  const lines = allTime(rows, all.data?.games ?? []).sort((a, b) => pct(b) - pct(a))
    .filter((l) => who === 'all' || (who === 'former' ? isFormer(l.person) : !isFormer(l.person)));
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow">All-time</div><h1>All-time standings</h1></div><DataStatus states={[all]} /></div>
      <div className="chips" role="tablist" aria-label="Which managers">
        {([['current', 'Current owners'], ['former', 'Former owners'], ['all', 'Everyone']] as const).map(([k, label]) => (
          <button key={k} role="tab" aria-selected={who === k} className={`chip ${who === k ? 'on' : ''}`} onClick={() => setSp(k === 'current' ? {} : { who: k }, { replace: true })}>{label}</button>
        ))}
      </div>
      <DataTable rows={lines} rowKey={(l) => l.person} cols={[
        { key: 'rk', label: '#', render: (_l, i) => <span className="rk">{i + 1}</span> },
        { key: 'mgr', label: 'Manager', value: (l) => personById(l.person)?.name ?? l.person, render: (l) => <span className={`mgr ${personById(l.person)?.former ? 'former' : ''}`}><Person id={l.person} />{l.jointSeasons.length > 0 && <span className="sub">Joint team: {l.jointSeasons.join(', ')}</span>}</span> },
        { key: 'titles', label: 'Titles', num: true, value: (l) => l.titles.length, render: (l) => l.titles.length || '—', info: 'Championships, including both 2022 champions.' },
        { key: 'seasons', label: 'Seasons', num: true, value: (l) => l.seasons.length, hideMobile: true, info: 'Seasons in the league, 2021 included.' },
        { key: 'rec', label: 'Reg. season', num: true, value: (l) => l.wins, render: (l) => fmtRec(l.wins, l.losses, l.ties), info: 'Regular-season record, 2022 onward (2021 records are unknown).' },
        { key: 'pct', label: 'Win %', num: true, value: (l) => pct(l), render: (l) => pct(l).toFixed(3).replace(/^0/, ''), info: 'Regular-season wins divided by games, ties counting half.' },
        { key: 'pf', label: 'Points for', stat: 'pf', num: true, value: (l) => l.pf, render: (l) => num(l.pf), hideMobile: true, info: 'Total regular-season points in seasons with known scores.' },
        { key: 'ppg', label: 'PPG', num: true, value: (l) => { const g = l.wins + l.losses + l.ties; return g ? l.pf / g : null; }, render: (l) => { const g = l.wins + l.losses + l.ties; return g ? num((l.pf / g)) : '—'; }, info: 'Points per regular-season game. Fairer than total points across different numbers of seasons.' },
        { key: 'po', label: 'Playoffs', num: true, value: (l) => l.playoffW, render: (l) => (l.playoffW + l.playoffL ? fmtRec(l.playoffW, l.playoffL) : '—'), hideMobile: true, info: 'Championship-bracket record in Sleeper, 2022 onward.' },
        { key: 'ru', label: '2nd', num: true, value: (l) => l.runnerUps.length, render: (l) => l.runnerUps.length || '—', hideMobile: true, info: 'Runner-up finishes.' },
        { key: 'last', label: 'Last', num: true, value: (l) => l.bottoms.length, render: (l) => l.bottoms.length || '—', hideMobile: true, info: 'Last-place finishes (and punishments owed).' },
      ]} />
      <p className="muted" style={{ fontSize: 12.5 }}>Records follow the manager, never the roster slot. 2021 records are unknown and excluded from totals but counted in seasons played. Joint-team results are credited to each co-manager and labeled; league totals count each game once. Playoff records use championship-bracket games from Sleeper (2022 onward){all.data ? '' : ' and appear once game logs load'}.</p>
    </>
  );
}

export function Managers() {
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow">League · since 2021</div><h1>Managers</h1></div></div>
      {/* the all-time table (Dec 2026): every manager's record, on the same page as the managers */}
      <section id="alltime" className="jump-target">
        <p className="small muted" style={{ margin: '0 0 8px' }}>Tap a manager for every season, title and record.</p>
        <Embedded name="at" tabs><AllTime /></Embedded>
      </section>
    </>
  );
}

/** The questions members ask about their own franchise, each answered from league data. */
export function FranchiseReport({ id }: { id: string }) {
  const { C, loadingMore } = useStoryCtx();
  const rows = useMemo(() => (C ? franchiseReport(C, id) : null), [C, id]);
  if (!rows) return <Skeleton rows={6} />;
  return (
    <section className="fr">
      <p className="muted small">Answered from Sleeper results, lineups and transactions{loadingMore ? ' (lineups and trades still loading)' : ''}. “What if” answers use hindsight; they aren’t official results.</p>
      <ol className="fr-list">{rows.map((r) => <li key={r.q} className={r.pending ? 'pending' : ''}>
        <h3>{r.q}</h3>
        <p>{r.a}{r.basis === 'hypothetical' && <i className="sl-basis hypothetical">What if</i>}{r.basis === 'estimate' && <i className="sl-basis">Estimate</i>}</p>
        {r.to && <Link to={r.to}>{r.toLabel ?? 'More'} ›</Link>}
      </li>)}</ol>
    </section>
  );
}

/** A manager's storylines: their whole GLDL history, or one season's team. */
function ManagerStories({ id, season }: { id: string; season: string }) {
  const { C, loadingMore } = useStoryCtx();
  const items = useMemo(() => {
    if (!C) return null;
    if (season === 'all') return personStories(C, id);
    const t = C.all.seasons.find((x) => x.season === season)?.teams.find((x) => x.people.includes(id as PersonId));
    return t ? forTeam(C, season, t.rosterId) : [];
  }, [C, id, season]);
  return <Storylines items={items} max={3} title={season === 'all' ? 'Franchise storylines' : `${season} storylines`} loading={loadingMore} />;
}

/** The career numbers a team page's History tab opens with (4.2): the same six the manager page showed, his
 *  franchise storylines and wins by season. One page per team: a manager's career now lives on his team page. */
export function ManagerCareerTop({ id }: { id: string }) {
  const all = useAll(), rows = useRows(all.data);
  const line = allTime(rows, all.data?.games ?? []).find((l) => l.person === id);
  if (!line) return null;
  return (<>
    <div className="stat">
      <div><b>{line.seasons.length}</b><span>Seasons</span></div>
      <div><b>{fmtRec(line.wins, line.losses)}</b><span>Regular season</span></div>
      <div><b>{line.playoffW + line.playoffL ? fmtRec(line.playoffW, line.playoffL) : '—'}</b><span>Playoffs</span></div>
      <div><b>{line.titles.length}</b><span>Titles {line.titles.join(', ')}</span></div>
      <div><b>{line.runnerUps.length}</b><span>Runner-up</span></div>
      <div><b>{line.bottoms.length}</b><span>Last / Toilet Bowl</span></div>
    </div>
    <ManagerStories id={id} season="all" />
    <SeasonWinsChart id={id} rows={rows} titles={line.titles} />
  </>);
}
/** His record against every other manager, all-time: the table from the manager page, shown under Rivals. */
export function ManagerVersus({ id }: { id: string }) {
  const all = useAll(), games = all.data?.games ?? [], others = peopleSorted().filter((o) => o.id !== id && formerOk(o));
  if (!all.data) return null;
  return (
    <div className="tbl-wrap card" style={{ marginTop: 10 }}><table className="tbl">
      <thead><tr><th>Opponent</th><th className="num">All</th><th className="num">Regular</th><th className="num">Playoffs</th></tr></thead>
      <tbody>{others.map((o) => { const h = headToHead(id, o.id, games); if (!h.games.length) return null; return <tr key={o.id}><td className={`mgr ${o.former ? 'former' : ''}`}><Link to={`/explore/h2h?a=${id}&b=${o.id}`} style={{ color: 'inherit' }}>{o.name}</Link></td><td className="num"><b>{fmtRec(...h.all)}</b></td><td className="num">{fmtRec(...h.reg)}</td><td className="num">{h.playoff[0] + h.playoff[1] + h.playoff[2] ? fmtRec(...h.playoff) : '—'}</td></tr>; })}</tbody>
    </table></div>
  );
}
export function ManagerPage() {
  const { id = '' } = useParams();
  const all = useAll();
  const rows = useRows(all.data);
  const p = personById(id);
  const line = allTime(rows, all.data?.games ?? []).find((l) => l.person === id);
  // the season choice lives in the address, so back/forward and shared links keep it
  const [msp, setMsp] = useSearchParams();
  const season = msp.get('season') ?? 'all';
  const [mtab, mtabBar] = usePageTab([{ key: 'overview', label: 'Overview' }, { key: 'report', label: 'Franchise report' }]);
  const setSeason = (x: string) => setMsp((prev) => { const n = liveParams(prev); if (x === 'all') n.delete('season'); else n.set('season', x); return n; }, { replace: true });
  if (!p) return <div className="empty">No manager by that name. <Link to="/history">Every manager is on the History page ›</Link></div>;
  // one page per team (4.2): a manager who runs a team on his own today has his career on that team's History tab.
  // Former managers and co-managers keep this page; so does a link that asks for one season.
  const now = all.data?.seasons[0], mine = now?.teams.find((t) => t.people.length === 1 && t.people[0] === id);
  if (now && mine && !msp.get('season') && !msp.get('view')) return <Navigate to={`/team/${now.season}/${mine.rosterId}?tab=history`} replace />;
  const others = peopleSorted().filter((o) => o.id !== id && formerOk(o)), career = all.data?.seasons.flatMap((s) => s.teams).find((t) => t.people.includes(id as PersonId)); // his latest team
  const games = (all.data?.games ?? []).filter((g) => season === 'all' || g.season === season);
  const mySeasons = rows.filter((h) => h.standings.some((r) => r.people.includes(id))).map((h) => h.season);
  const oneRow = season === 'all' ? null : rows.find((h) => h.season === season)?.standings.find((r) => r.people.includes(id));
  const oneTeam = season === 'all' ? null : all.data?.seasons.find((x) => x.season === season)?.teams.find((t) => t.people.includes(id));
  const seasonGames = games.filter((g) => g.final && (g.a.people.includes(id) || g.b.people.includes(id)));
  const pa = seasonGames.reduce((t, g) => t + (g.a.people.includes(id) ? g.b.points : g.a.points), 0);
  const best = weekly(seasonGames).reduce((m, g) => Math.max(m, g.a.people.includes(id) ? g.a.points : g.b.points), 0);
  const post = seasonGames.filter((g) => g.type !== 'regular');
  const postW = post.filter((g) => (g.a.people.includes(id) ? g.a.points > g.b.points : g.b.points > g.a.points)).length;
  const teamNames = (all.data?.seasons ?? []).flatMap((s) => s.teams.filter((t) => t.people.includes(id)).map((t) => ({ season: s.season, name: t.teamName, user: t.usernames.join(' · '), joint: t.joint })));
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow"><Link to="/explore/managers">Managers</Link></div><h1 className={p.former ? 'former' : ''}>{p.name}</h1>{p.former && <span className="tag"> former member</span>}{p.note && <div className="muted" style={{ fontSize: 13 }}>{p.note}</div>}</div><DataStatus states={[all]} /></div>
      <p className="purpose">{shortLabel(p.name)} across every GLDL season and franchise: record, titles, trades and rivals. One season’s details are on each team page.</p>
      <ManagerShelf person={id as PersonId} />
      {mtabBar}
      {mtab === 'report' ? <FranchiseReport id={id} /> : <>
      <div className="chips" role="tablist" aria-label="Season" style={{ margin: '0 0 8px' }}>
        <button role="tab" aria-selected={season === 'all'} className={`chip ${season === 'all' ? 'on' : ''}`} onClick={() => setSeason('all')}>All-time</button>
        {[...mySeasons].reverse().map((x) => <button key={x} role="tab" aria-selected={season === x} className={`chip ${season === x ? 'on' : ''}`} onClick={() => setSeason(x)}>{x}</button>)}
      </div>
      {season !== 'all' && (
        <div className="stat">
          <div><b>{oneRow?.wins != null ? fmtRec(oneRow.wins, oneRow.losses ?? 0) : '—'}</b><span>{season} record</span></div>
          <div><b>{oneRow?.rank ? ordinal(oneRow.rank) : '—'}</b><span>Regular-season place{oneRow?.division ? ` · Division ${oneRow.division}` : ''}</span></div>
          <div><b>{oneRow?.pf != null ? num(oneRow.pf) : '—'}</b><span>Points for</span></div>
          <div><b>{seasonGames.length ? num(pa) : '—'}</b><span>Points against</span></div>
          <div><b>{best ? num(best) : '—'}</b><span>Best week</span></div>
          <div><b>{post.length ? `${postW}–${post.length - postW}` : '—'}</b><span>Postseason{line?.titles.includes(season) ? ' · champion' : ''}</span></div>
          {oneTeam && <Link to={`/team/${season}/${oneTeam.rosterId}`} style={{ color: 'inherit' }}><b>›</b><span>Full {season} team page</span></Link>}
        </div>
      )}
      {line && season === 'all' && (
        <div className="stat">
          <div><b>{line.seasons.length}</b><span>Seasons</span></div>
          <div><b>{fmtRec(line.wins, line.losses)}</b><span>Regular season</span></div>
          <div><b>{line.playoffW + line.playoffL ? fmtRec(line.playoffW, line.playoffL) : '—'}</b><span>Playoffs</span></div>
          <div><b>{line.titles.length}</b><span>Titles {line.titles.join(', ')}</span></div>
          <div><b>{line.runnerUps.length}</b><span>Runner-up</span></div>
          <div><b>{line.bottoms.length}</b><span>Last / Toilet Bowl</span></div>
        </div>
      )}
      <ManagerStories id={id} season={season} />
      {season === 'all' && career && <><div className="sechead"><h2>As a manager</h2></div><TeamGm people={career.people} brief /><TeamNemesis m={mKey(career.people)} /><DidYouKnow who={id} /></>}
      {season === 'all' && <SeasonWinsChart id={id} rows={rows} titles={line?.titles ?? []} />}
      <ManagerDepth id={id as PersonId} season={season} all={all.data} />
      <div className="grid g2e">
        <section>
          <div className="sechead"><h2>Season by season</h2></div>
          <div className="tbl-wrap card"><table className="tbl">
            <thead><tr><th>Season</th><th>Team</th><th className="num">Record</th><th className="num">PF</th><th className="num">Rank</th></tr></thead>
            <tbody>{rows.filter((h) => season === 'all' || h.season === season).flatMap((h) => h.standings.filter((r) => r.people.includes(id)).map((r) => {
              const tn = r.team ?? teamNames.find((t) => t.season === h.season)?.name;
              const tm = all.data?.seasons.find((x) => x.season === h.season)?.teams.find((t) => t.people.includes(id as PersonId));
              return <tr key={h.season}><td className="mono"><Link to={`/explore/season/${h.season}`}>{h.season}</Link></td><td>{tn ? (tm ? <Link to={`/team/${h.season}/${tm.rosterId}`}>{tn}</Link> : tn) : '—'}{r.people.length > 1 && <span className="tag joint"> joint</span>}{teamNames.find((t) => t.season === h.season)?.user && <span className="sub">@{teamNames.find((t) => t.season === h.season)!.user}</span>}</td><td className="num">{r.wins != null ? fmtRec(r.wins, r.losses ?? 0) : '—'}</td><td className="num">{r.pf != null ? num(r.pf) : '—'}</td><td className="num">{r.rank ?? '—'}{r.division ? ` · D${r.division}` : ''}</td></tr>;
            }))}</tbody>
          </table></div>
        </section>
        <section>
          <div className="sechead"><h2>Versus everyone</h2><span className="eyebrow">{season === 'all' ? 'Sleeper era' : season}</span></div>
          <div className="tbl-wrap card"><table className="tbl">
            <thead><tr><th>Opponent</th><th className="num">All</th><th className="num">Regular</th><th className="num">Playoffs</th><th className="num">Consol.</th></tr></thead>
            <tbody>{others.map((o) => { const h = headToHead(id, o.id, games); if (!h.games.length) return null; return <tr key={o.id}><td className={`mgr ${o.former ? 'former' : ''}`}><Link to={`/explore/h2h?a=${id}&b=${o.id}`} style={{ color: 'inherit' }}>{o.name}</Link></td><td className="num"><b>{fmtRec(...h.all)}</b></td><td className="num">{fmtRec(...h.reg)}</td><td className="num">{h.playoff[0] + h.playoff[1] + h.playoff[2] ? fmtRec(...h.playoff) : '—'}</td><td className="num">{h.cons[0] + h.cons[1] + h.cons[2] ? fmtRec(...h.cons) : '—'}</td></tr>; })}</tbody>
          </table></div>
          {!all.data && <div className="empty">Loads from Sleeper game logs.</div>}
        </section>
      </div>
      </>}
      <Related items={[
        oneTeam ? { to: `/team/${season}/${oneTeam.rosterId}`, title: `${season} team page`, sub: oneTeam.teamName } : (() => { const ls = all.data?.seasons[0]; const t = ls?.teams.find((x) => x.people.includes(id)); return t && ls ? { to: `/team/${ls.season}/${t.rosterId}`, title: 'Current team', sub: t.teamName } : null; })(),
        { to: `/explore/h2h?a=${id}`, title: 'Head-to-head', sub: 'Pick any opponent' },
        { to: `/explore/trades?owner=${id}`, title: 'Trades', sub: 'Every trade he made' },
        { to: '/explore/managers', title: 'All managers', sub: 'Compare careers' },
        { to: '/hall', title: 'Trophy room', sub: 'Every champion' },
      ]} />
    </>
  );
}

/** Every meeting as a bar: above the line when the first manager won, below when the second did. Tap a bar for the game. */
function MeetingsChart({ a, b, games }: { a: PersonId; b: PersonId; games: Game[] }) {
  const fin = games.filter((g) => g.final);
  if (fin.length < 2) return null;
  const m = fin.map((g) => { const A = g.a.people.includes(a) ? g.a : g.b, B = A === g.a ? g.b : g.a; return { g, d: A.points - B.points, A: A.points, B: B.points }; });
  const max = Math.max(10, ...m.map((x) => Math.abs(x.d)));
  let streak = 0; const lastW = m[m.length - 1].d > 0; for (let i = m.length - 1; i >= 0 && (m[i].d > 0) === lastW && m[i].d !== 0; i--) streak++;
  const w1 = weekly(fin), avg = (p: PersonId) => w1.reduce((t, g) => t + (g.a.people.includes(p) ? g.a : g.b).points, 0) / w1.length, avgA = avg(a), avgB = avg(b);
  return (
    <section className="card pad" style={{ margin: '12px 0' }}>
      <div className="sechead" style={{ marginTop: 0 }}><h3>Every meeting</h3><span className="eyebrow">{streak > 1 ? `${personName(lastW ? a : b)} has won ${streak} straight` : 'Margin each game'}</span></div>
      <div className="mt-bars">
        {m.map((x) => (
          <Link key={x.g.id} to={gameHref(x.g)} className="mt-col" title={`${x.g.season} ${gameTag(x.g)}: ${x.A.toFixed(2)}–${x.B.toFixed(2)}${isSeries(x.g) ? ' (two-week total)' : ''}`}>
            <span className="mt-up">{x.d > 0 && <i style={{ height: `${(x.d / max) * 100}%` }} />}</span>
            <span className="mt-dn">{x.d < 0 && <i style={{ height: `${(-x.d / max) * 100}%` }} />}</span>
            <em>{String(x.g.season).slice(2)}{x.g.type !== 'regular' ? '★' : ''}</em>
          </Link>
        ))}
      </div>
      <div className="small muted">Above the line: {personName(a)} won. Below: {personName(b)} won. ★ = postseason{fin.some(isSeries) ? ' (2022–2025 rounds are two-week totals)' : ''}. Average week against each other: {personName(a)} {num(avgA)}, {personName(b)} {num(avgB)}.</div>
    </section>
  );
}

/** A manager's moves, drafts, biggest games and rivals, for one season or all of them. */
export function ManagerDepth({ id, season, all }: { id: PersonId; season: string; all?: AllData }) {
  const moves = useMoves(all); const players = usePlayers();
  if (!all) return null;
  const mineR = (s: string, r: number | null) => r != null && !!all.seasons.find((x) => x.season === s)?.teams.find((t) => t.rosterId === r)?.people.includes(id);
  const inS = (s: string) => season === 'all' || s === season;
  const ev = (moves.data?.events ?? []).filter((e) => inS(e.season));
  const trades = ev.filter((e) => e.kind === 'trade' && e.legs.some((l) => mineR(e.season, l.from) || mineR(e.season, l.to)));
  const partners = new Map<string, number>();
  for (const e of trades) for (const l of e.legs) { const other = [l.from, l.to].find((r) => r != null && !mineR(e.season, r)); if (other == null) continue; const t = all.seasons.find((x) => x.season === e.season)?.teams.find((x) => x.rosterId === other); if (t) { const k = t.people[0]; partners.set(k, (partners.get(k) ?? 0) + 1 / Math.max(1, e.legs.length)); } }
  const topPartner = [...partners].sort((a, b) => b[1] - a[1])[0];
  const adds = ev.filter((e) => (e.kind === 'waiver' || e.kind === 'free_agent') && e.legs.some((l) => l.from == null && mineR(e.season, l.to))).length;
  const picks = ev.filter((e) => e.kind === 'draft' && e.draft && mineR(e.season, e.legs[0].to));
  const games = all.games.filter((g) => g.final && inS(g.season) && (g.a.people.includes(id) || g.b.people.includes(id)));
  const me = (g: Game) => (g.a.people.includes(id) ? g.a : g.b), op = (g: Game) => (g.a.people.includes(id) ? g.b : g.a);
  // best week: any single week, playoffs included; biggest win and worst loss: games one week decided
  const best = weekly(games).sort((x, y) => me(y).points - me(x).points)[0], oneWeek = games.filter((g) => !isSeries(g));
  const bigWin = oneWeek.filter((g) => me(g).points > op(g).points).sort((x, y) => (me(y).points - op(y).points) - (me(x).points - op(x).points))[0];
  const worstLoss = oneWeek.filter((g) => me(g).points < op(g).points).sort((x, y) => (op(y).points - me(y).points) - (op(x).points - me(x).points))[0];
  const h2h = peopleSorted().filter((o) => o.id !== id).map((o) => ({ o, h: headToHead(id, o.id, games) })).filter((x) => x.h.games.length);
  const nemesis = [...h2h].sort((a, b) => (b.h.reg[1] - b.h.reg[0]) - (a.h.reg[1] - a.h.reg[0]))[0];
  const victim = [...h2h].sort((a, b) => (b.h.reg[0] - b.h.reg[1]) - (a.h.reg[0] - a.h.reg[1]))[0];
  const gl = (g: Game) => gameHref(g);
  // Moves only count once Sleeper's transactions have loaded; until then show a dash, never 0.
  const n = (x: number) => (moves.data ? x : '—');
  const cards: [string, React.ReactNode, string?][] = [
    ['Trades', <><b>{n(trades.length)}</b>{topPartner ? <span className="small muted"> · most with {personName(topPartner[0] as PersonId)}</span> : null}</>, `/explore/trades?owner=${id}`],
    ['Waiver & free-agent adds', <b>{n(adds)}</b>, `/explore/trades?tab=moves`],
    ['Draft picks made', <><b>{n(picks.length)}</b>{picks[0] && <span className="small muted"> · latest: <PLink pid={picks[picks.length - 1].legs[0].asset.slice(7)} players={players.data} /></span>}</>, '/draft?tab=history&part=classes'],
    ...(best ? [['Best week', <><b>{num(me(best).points)}</b><span className="small muted"> · {best.season} {gameTag(best)}</span></>, gl(best)] as [string, React.ReactNode, string]] : []),
    ...(bigWin ? [['Biggest win', <><b>+{num((me(bigWin).points - op(bigWin).points))}</b><span className="small muted"> vs {teamPeopleLabel(op(bigWin).people)}, {bigWin.season}</span></>, gl(bigWin)] as [string, React.ReactNode, string]] : []),
    ...(worstLoss ? [['Worst loss', <><b>−{num((op(worstLoss).points - me(worstLoss).points))}</b><span className="small muted"> vs {teamPeopleLabel(op(worstLoss).people)}, {worstLoss.season}</span></>, gl(worstLoss)] as [string, React.ReactNode, string]] : []),
    ...(nemesis && nemesis.h.reg[1] > nemesis.h.reg[0] ? [['Toughest opponent', <><b>{nemesis.o.name}</b><span className="small muted"> · {nemesis.h.reg[0]}–{nemesis.h.reg[1]}</span></>, h2hLink([id], [nemesis.o.id])] as [string, React.ReactNode, string]] : []),
    ...(victim && victim.h.reg[0] > victim.h.reg[1] ? [['Favorite opponent', <><b>{victim.o.name}</b><span className="small muted"> · {victim.h.reg[0]}–{victim.h.reg[1]}</span></>, h2hLink([id], [victim.o.id])] as [string, React.ReactNode, string]] : []),
  ];
  return (
    <section style={{ marginBottom: 12 }}>
      <div className="sechead"><h2>{season === 'all' ? 'Career' : season} at a glance</h2></div>
      <div className="mgr-cards">{cards.map(([k, v, to]) => to ? <Link key={k} to={to} className="card pad mgr-card"><span className="eyebrow">{k}</span><span>{v}</span></Link> : <div key={k} className="card pad mgr-card"><span className="eyebrow">{k}</span><span>{v}</span></div>)}</div>
    </section>
  );
}

/** Regular-season wins by season as bars, with title years marked. */
function SeasonWinsChart({ id, rows, titles }: { id: string; rows: ReturnType<typeof useRows>; titles: string[] }) {
  const pts = rows.map((h) => ({ season: h.season, r: h.standings.find((x) => x.people.includes(id as PersonId)) })).filter((x) => x.r && x.r.wins != null).sort((a, b) => a.season.localeCompare(b.season));
  if (pts.length < 2) return null;
  const max = Math.max(...pts.map((x) => (x.r!.wins ?? 0) + (x.r!.losses ?? 0)), 1);
  return (
    <section className="card pad" style={{ marginBottom: 12 }}>
      <div className="sechead" style={{ marginTop: 0 }}><h3>Wins by season</h3><span className="eyebrow">Regular season</span></div>
      <div className="wins-bars" role="img" aria-label="Regular-season wins by season">
        {pts.map((x) => (
          <Link key={x.season} to={`/explore/season/${x.season}`} className={titles.includes(x.season) ? 'title' : ''}>
            <b className="mono">{x.r!.wins}–{x.r!.losses}</b>
            <span className="wb-track"><i style={{ height: `${((x.r!.wins ?? 0) / max) * 100}%` }} /></span>
            <em>{x.season}</em>
          </Link>
        ))}
      </div>
    </section>
  );
}

/** A link to the every-matchup grid further down the Rivalry center: keeps the pair, sets the grid's stat. */
function useGridHref() {
  const [sp] = useSearchParams();
  return (stat?: string) => { const n = new URLSearchParams(sp); if (stat && stat !== 'record') n.set('stat', stat); else n.delete('stat'); return { pathname: '/explore/h2h', search: `?${n.toString()}`, hash: '#grid' }; };
}

export function H2HPage() {
  const [sp, setSp] = useSearchParams();
  const gridHref = useGridHref();
  const nav = useNavigate(); void nav;
  const [showAll, setShowAll] = useState(false);
  const a = (sp.get('a') ?? 'kyle-gaunder') as PersonId, b = (sp.get('b') ?? 'ryan-gaunder') as PersonId;
  const all = useAll();
  const rows = useRows(all.data);
  const [tab, tabBar] = usePageTab([{ key: 'h2h', label: 'Head-to-head' }, { key: 'games', label: 'Games' }, { key: 'records', label: 'Records' }]);
  // a pair picked from the grid further down opens at the top, where the head-to-head is
  const pair = `${a}|${b}`; const lastPair = useRef(pair);
  useEffect(() => { if (lastPair.current !== pair) { lastPair.current = pair; if (window.scrollY > 300) window.scrollTo({ top: 0 }); } }, [pair]);
  const fSeason = sp.get('season') ?? '', fType = sp.get('type') ?? '';
  const pool = (all.data?.games ?? []).filter((g) => (!fSeason || g.season === fSeason) && (!fType || g.type === fType));
  const h = headToHead(a, b, pool);
  const hAll = headToHead(a, b, all.data?.games ?? []);
  const seasonsMet = [...new Set(hAll.games.map((g) => g.season))].sort().reverse();
  const setF = (k: string, v: string) => setSp((prev) => { const n = liveParams(prev); if (v) n.set(k, v); else n.delete(k); return n; }, { replace: true });
  const lines = allTime(rows, all.data?.games ?? []);
  const la = lines.find((l) => l.person === a), lb = lines.find((l) => l.person === b);
  const pick = (k: 'a' | 'b', v: string) => setSp((prev) => { const n = liveParams(prev); n.set(k, v); return n; }, { replace: true });
  const sel = (k: 'a' | 'b', v: string) => (
    <select aria-label={k === 'a' ? 'First manager' : 'Second manager'} value={v} onChange={(e) => pick(k, e.target.value)}>
      {peopleSorted().filter((p) => formerOk(p, v)).map((p) => <option key={p.id} value={p.id}>{p.name}{p.former ? ' (former)' : ''}</option>)}
    </select>
  );
  const jointNote = [a, b].some((x) => x === 'curtis-elliot' || x === 'josiah-goff');
  const rowsCmp: [string, string, string][] = la && lb ? [
    ['Seasons', String(la.seasons.length), String(lb.seasons.length)],
    ['Regular season', fmtRec(la.wins, la.losses), fmtRec(lb.wins, lb.losses)],
    ['Win %', pct(la).toFixed(3), pct(lb).toFixed(3)],
    ['Playoffs', fmtRec(la.playoffW, la.playoffL), fmtRec(lb.playoffW, lb.playoffL)],
    ['Titles', String(la.titles.length), String(lb.titles.length)],
  ] : [];
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow">League history</div><h1>Rivalry center</h1></div><div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><Link className="btn ghost" to={gridHref()}>Every matchup ›</Link><DataStatus states={[all]} /></div></div>
      <div className="chips" style={{ alignItems: 'center' }}>{sel('a', a)} <span className="mono">vs</span> {sel('b', b)}<button className="chip" onClick={() => { const n = liveParams(sp); n.set('a', b); n.set('b', a); setSp(n, { replace: true }); }}>Swap</button></div>
      <div className="pp-sel">
        <select aria-label="Seasons" value={fSeason} onChange={(e) => setF('season', e.target.value)}><option value="">All years</option>{seasonsMet.map((x) => <option key={x} value={x}>{x}</option>)}</select>
        <select aria-label="Games" value={fType} onChange={(e) => setF('type', e.target.value)}><option value="">All games</option><option value="regular">Regular season</option><option value="playoff">Playoffs</option><option value="consolation">Consolation &amp; Toilet Bowl</option></select>
      </div>
      {tabBar}
      {coverageNote(all.data, realError(all))}
      {a === b ? <div className="notice">Pick two different managers.</div> : tab === 'h2h' ? (all.data ? <RivalrySummary a={a} b={b} ms={meetings(a, h.games)} onSeason={(x) => { const n = liveParams(sp); n.set('season', x); n.set('tab', 'games'); setSp(n, { replace: true }); }} /> : null) : null}
      {tab === 'h2h' && <PairTrades a={a} b={b} />}
      {tab === 'records' && a !== b && <H2HHeadline a={a} b={b} reg={h.reg} post={h.post} loaded={!!all.data} />}
      {tab === 'records' && <>
      <div className="stat" style={{ marginTop: 12 }}>
        <div><b>{fmtRec(...h.all)}</b><span>{personName(a)}, every game</span></div>
        <Link to={gridHref()} style={{ color: 'inherit', textDecoration: 'none' }}><b>{fmtRec(...h.reg)}</b><span>Regular season · all teams ›</span></Link>
        <div><b>{h.playoff[0] + h.playoff[1] + h.playoff[2] ? fmtRec(...h.playoff) : '—'}</b><span>Playoffs</span></div>
        <div><b>{h.cons[0] + h.cons[1] + h.cons[2] ? fmtRec(...h.cons) : '—'}</b><span>Consolation &amp; Toilet Bowl</span></div>
        <div><b>{scorePair(h.pfA, h.pfB)}</b><span>Combined points</span></div>
        <div><b>{h.games.length}</b><span>Meetings (2022–)</span></div>
      </div>
      <H2HDepth a={a} b={b} games={h.games} />
      </>}
      {tab === 'games' && <MeetingsChart a={a} b={b} games={h.games} />}
      {jointNote && <p className="muted" style={{ fontSize: 12.5 }}>Curtis Elliot and Josiah Goff manage one team together. Its games count for each of them and are labeled joint.</p>}
      <div className="grid g2">
        {tab === 'games' && <section>
          <div className="sechead"><h2>Game log</h2><span className="eyebrow">2021 not available</span></div>
          <div className="mlist" style={{ gridTemplateColumns: '1fr' }}>
            {h.games.length ? h.games.slice().reverse().slice(0, showAll ? undefined : 5).map((g) => <GameCard key={g.id} g={g} />) : <div className="card empty">{all.data ? 'These two have not met in a recorded game.' : 'Game logs load from Sleeper.'}</div>}
            {h.games.length > 5 && <button className="btn ghost" onClick={() => setShowAll(!showAll)}>{showAll ? 'Show latest 5' : `Show all ${plural(h.games.length, 'game')}`}</button>}
          </div>
        </section>}
        {tab === 'records' && <aside>
          <div className="sechead"><h2>Careers side by side</h2><span className="eyebrow">Against everyone</span></div>
          <div className="tbl-wrap card"><table className="tbl">
            <thead><tr><th></th><th className="num">{personName(a)}</th><th className="num">{personName(b)}</th></tr></thead>
            <tbody>{rowsCmp.map(([k, x, y]) => <tr key={k}><td className="mgr">{k}</td><td className="num">{x}</td><td className="num">{y}</td></tr>)}</tbody>
          </table></div>
        </aside>}
      </div>
      {/* every pair at once (Dec 22, 2026): the head-to-head grid is part of the Rivalry center */}
      <section id="grid" className="jump-target" style={{ marginTop: 18 }}>
        <div className="sechead"><h2>Every matchup</h2><span className="eyebrow">All managers, every pair</span></div>
        <Embedded name="grid" tabs><Suspense fallback={<Skeleton rows={4} />}><H2HLeague /></Suspense></Embedded>
      </section>
      {/* this season's rivals (Dec 2026): Rivalry Week lives in the Rivalry center now */}
      <section id="rivals" className="jump-target" style={{ marginTop: 18 }}>
        <div className="sechead"><h2>This season’s rivals</h2><span className="eyebrow">Rivalry Week</span></div>
        <Embedded name="rw" tabs><Suspense fallback={<Skeleton rows={3} />}><RivalryWeek /></Suspense></Embedded>
      </section>
    </>
  );
}

/** A long extra that draws when it's asked for. */
function Later({ what, children }: { what: string; children: React.ReactNode }) { const [on, setOn] = useState(false); return <details className="emb-how" onToggle={(e) => { if (e.currentTarget.open) setOn(true); }}><summary>{what}</summary>{on && children}</details>; }

const slugOf = (t: string) => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export function Records() {
  const all = useAll();
  const rows = useRows(all.data);
  const [rsp, setRsp] = useSearchParams();
  const fmt = rsp.get('fmt') ?? '';
  const fmts = [...new Set(rows.map((r) => formatOf(r.season)).filter(Boolean))].sort();
  const keep = (season: string) => !fmt || formatOf(season) === fmt;
  // bye-week scores count for the weekly high and low (every team counts, byes too)
  const noGame = useMemo(() => (all.data ? noGameScores(all.data.games, all.data.raw, (s) => all.data!.seasons.find((x) => x.season === s)?.teams ?? []) : []), [all.data]);
  const book = recordBook((all.data?.games ?? []).filter((g) => keep(g.season)), rows.filter((r) => r.coverage !== 'partial' && keep(r.season)), (p) => teamPeopleLabel(p), 10, noGame.filter((x) => keep(x.season)));
  const { me } = useMyTeam(), mine = me ? personName(me) : null;
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow">Records</div><h1>Record book</h1></div><DataStatus states={[all]} /></div>
      {coverageNote(all.data, realError(all))}
      <Fold>From Sleeper, 2022 onward. High, low and combined scores are always one week, playoffs included. The 2022–2025 playoff rounds lasted two weeks, so their totals have a list of their own. Tap a record to open that game. For filters by week, season or range, and upsets and bench mistakes, see <Link to="/explore/records?tab=scores">Score records</Link>.</Fold>
      <div className="chips" role="tablist" aria-label="League format">{['', ...fmts].map((f) => <button key={f || 'all'} role="tab" aria-selected={fmt === f} className={`chip ${fmt === f ? 'on' : ''}`} onClick={() => setRsp((p) => { const n = liveParams(p); if (f) n.set('fmt', f); else n.delete('fmt'); return n; }, { replace: true })}>{f ? `${f} seasons` : 'All formats'}</button>)}</div>
      {/* one line for each record, its top ten when tapped (Dec 23, 2026: this was thirty cards) */}
      <div className="rbk">
        {Object.entries(book).map(([title, list]) => { const r = list[0]; return (
          <details key={title} id={`rec-${slugOf(title)}`} className="jump-target" data-me={r && mine && r.who.includes(mine) ? '' : undefined}>
            <summary><span><small>{title}</small><b>{r?.who ?? (all.data ? 'No data' : 'Loading')}</b></span><em>{r?.value}</em></summary>
            <ol>{list.map((x, i) => <li key={i}><span>{x.game ? <Link to={gameHref(x.game)}>{x.who}</Link> : x.season ? <Link to={`/explore/season/${x.season}`}>{x.who}</Link> : x.who}<small>{x.label.replace(/ · /g, ', ')}{x.detail ? `, ${x.detail}` : ''}{!fmt && x.fmt ? `, ${x.fmt} league` : ''}</small></span><b>{x.value}</b></li>)}</ol>
          </details>); })}
      </div>
      <Later what={`${all.data?.seasons[0]?.season ?? 'This season'}’s award leaders`}><AwardsPanel /></Later>
      <Later what="Best draft picks, all time"><BestPicks /></Later>
    </>
  );
}


function Rivalries({ games }: { games?: Game[] }) {
  if (!games) return null;
  const active = new Set(HISTORY[0].standings.flatMap((r) => r.people));
  const list = rivalries(games, active).slice(0, 5);
  if (!list.length) return null;
  return (
    <>
      <div className="sechead"><h2>Rivalries</h2><span className="eyebrow">Picked from the matchups</span></div>
      <div className="list-links">
        {list.map((r, i) => (
          <Link key={r.a + r.b} className="card rival rise" style={{ ['--i' as string]: i }} to={h2hLink([r.a], [r.b])}>
            <span className="who"><TeamBadge people={[r.a]} size="sm" /><b>{personName(r.a)}</b> <span className="mono">{r.aw}–{r.bw}{r.ties ? `–${r.ties}` : ''}</span> <b>{personName(r.b)}</b><TeamBadge people={[r.b]} size="sm" /></span>
            <span>{plural(r.games, 'game')} · {r.why} ›</span>
          </Link>
        ))}
      </div>
      <p className="muted" style={{ fontSize: 12 }}>Ranked by how often they meet, how even and close the games are, and playoff meetings. Current managers only.</p>
    </>
  );
}

/** Series detail: averages, biggest wins, closest game, streaks and recent form. No commentary. */
function H2HHeadline({ a, b, reg, post, loaded }: { a: PersonId; b: PersonId; reg: [number, number, number]; post: [number, number, number]; loaded: boolean }) {
  if (!loaded) return null;
  const w = reg[0] + post[0], l = reg[1] + post[1], t = reg[2] + post[2];
  if (!w && !l && !t) return null;
  const lead = w > l ? personName(a) : l > w ? personName(b) : null;
  const rec = w >= l ? fmtRec(w, l, t) : fmtRec(l, w, t);
  return (
    <p className="h2h-headline">
      {lead ? <><b>{lead}</b> leads the series <b className="mono">{rec}</b></> : <>The series is tied <b className="mono">{rec}</b></>}
      <span className="muted"> · regular season {fmtRec(...reg)}{post[0] + post[1] + post[2] ? ` · postseason ${fmtRec(...post)}` : ''} (from {personName(a)}’s side)</span>
    </p>
  );
}

function H2HDepth({ a, b, games }: { a: PersonId; b: PersonId; games: Game[] }) {
  const gridHref = useGridHref();
  const fin = games.filter((g) => g.final);
  if (!fin.length) return null;
  const rows = fin.map((g) => { const A = g.a.people.includes(a) ? g.a : g.b, B = A === g.a ? g.b : g.a; return { g, pa: A.points, pb: B.points, d: A.points - B.points }; });
  // averages and the highest combined score go by single weeks; margins only by games one week decided (old playoff
  // rounds were two-week totals)
  const wks = weekly(fin).map((g) => { const A = g.a.people.includes(a) ? g.a : g.b, B = A === g.a ? g.b : g.a; return { g, pa: A.points, pb: B.points, d: A.points - B.points }; });
  const one = rows.some((r) => !isSeries(r.g)) ? rows.filter((r) => !isSeries(r.g)) : rows;
  const avgA = wks.reduce((s, r) => s + r.pa, 0) / wks.length, avgB = wks.reduce((s, r) => s + r.pb, 0) / wks.length;
  const bigA = [...one].sort((x, y) => y.d - x.d)[0], bigB = [...one].sort((x, y) => x.d - y.d)[0];
  const closest = [...one].sort((x, y) => Math.abs(x.d) - Math.abs(y.d))[0];
  const high = [...wks].sort((x, y) => (y.pa + y.pb) - (x.pa + x.pb))[0];
  let best = { who: '', n: 0 }, run = { who: '', n: 0 };
  for (const r of rows) { const w = r.d > 0 ? a : r.d < 0 ? b : ''; run = w && w === run.who ? { who: w, n: run.n + 1 } : { who: w, n: w ? 1 : 0 }; if (run.n > best.n) best = run; }
  const wk = (r: typeof rows[number]) => `${r.g.season} ${gameTag(r.g)}`;
  const link = (r: typeof rows[number]) => gameHref(r.g);
  const cell = ({ label, r, text, stat }: { label: string; r?: typeof rows[number]; text: string; stat: string }) => {
    const l = r && link(r);
    return <div className="h2h-cell"><span className="eyebrow">{label}</span><b className="mono">{l ? <Link to={l} style={{ color: 'inherit' }}>{text}</Link> : text}</b>{r && <span className="muted" style={{ fontSize: 12 }}>{wk(r)}</span>}<Link to={gridHref(stat)} className="h2h-all">All teams ›</Link></div>;
  };
  return (
    <section style={{ marginTop: 12 }}>
      <div className="h2h-grid">
        {cell({ stat: 'avg', label: `${personName(a)} avg`, text: vsScore(avgA, avgB) })}
        {cell({ stat: 'avg', label: `${personName(b)} avg`, text: vsScore(avgB, avgA) })}
        {bigA.d > 0 && cell({ stat: 'big', label: `${personName(a)}’s biggest win`, r: bigA, text: `+${margin(bigA.d)}` })}
        {bigB.d < 0 && cell({ stat: 'big', label: `${personName(b)}’s biggest win`, r: bigB, text: `+${margin(-bigB.d)}` })}
        {cell({ stat: 'close', label: 'Closest game', r: closest, text: `${vsScore(closest.pa, closest.pb)}–${vsScore(closest.pb, closest.pa)}` })}
        {cell({ stat: 'high', label: 'Highest combined', r: high, text: whole(high.pa + high.pb) })}
        {best.n > 1 && cell({ stat: 'streak', label: 'Longest streak', text: `${personName(best.who)} ${best.n}` })}
        <div className="h2h-cell"><span className="eyebrow">Last 5</span><span className="form">{rows.slice(-5).map((r, i) => <i key={i} className={r.d > 0 ? 'W' : r.d < 0 ? 'L' : 'T'}>{r.d > 0 ? 'W' : r.d < 0 ? 'L' : 'T'}</i>)}</span><span className="muted" style={{ fontSize: 12 }}>from {personName(a)}’s side</span><Link to={gridHref('form')} className="h2h-all">All teams ›</Link></div>
      </div>
    </section>
  );
}

/** Every trade these two managers made with each other, with what each received. */
function PairTrades({ a, b }: { a: PersonId; b: PersonId }) {
  const all = useAll(); const moves = useMoves(all.data); const players = usePlayers();
  if (!moves.data || !all.data) return null;
  const who = (season: string, rid: number | null) => (rid == null ? [] : all.data!.seasons.find((s) => s.season === season)?.teams.find((t) => t.rosterId === rid)?.people ?? []);
  const list = moves.data.events.filter((e) => e.kind === 'trade' && e.legs.some((l) => who(e.season, l.from).includes(a) && who(e.season, l.to).includes(b)) && e.legs.some((l) => who(e.season, l.from).includes(b) && who(e.season, l.to).includes(a)));
  const got = (e: typeof list[number], p: PersonId) => e.legs.filter((l) => who(e.season, l.to).includes(p) && l.from != null).map((l) => assetName(l.asset, players.data));
  return (
    <section style={{ marginTop: 12 }}>
      <div className="sechead"><h2>Trades between them</h2><span className="eyebrow">{list.length} deal{list.length === 1 ? '' : 's'}</span></div>
      {!list.length ? <div className="card empty">No trades between these two.</div> : (
        <More first={3} step={20} className="tbt">
          {[...list].reverse().map((e) => (
            <Link key={e.id} to={`/explore/trade/${e.id}`}>
              <small>{e.season}, Week {e.leg}{e.legs.some((l) => { const f = who(e.season, l.from), t = who(e.season, l.to); return (f.length && !f.includes(a) && !f.includes(b)) || (t.length && !t.includes(a) && !t.includes(b)); }) ? ', with another team' : ''}</small>
              <span><b>{shortPerson(a)}</b> got {got(e, a).join(', ') || 'nothing listed'}</span><span><b>{shortPerson(b)}</b> got {got(e, b).join(', ') || 'nothing listed'}</span>
            </Link>
          ))}
        </More>
      )}
    </section>
  );
}

function assetName(asset: string, players?: Record<string, SPlayer>) {
  if (asset.startsWith('player:')) return playerName(players, asset.slice(7));
  return pickName(asset);
}
