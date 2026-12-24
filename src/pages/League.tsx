import { MySeed } from '../components/MySeed';
import { DivisionArt } from '../components/art';
import { useUniverse } from '../lib/gmData';
import type { Universe } from '../lib/universe';
import { ScheduleNote } from '../components/SeasonAgain';
import { margin, num } from '../lib/format';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { SMatchup } from '../lib/sleeper';
import { useAll, usePlayers, useSeasonParam } from './exploreData';
import { divisionRecord, maxPoints, type TeamMax } from '../lib/standingsExtra';
import { useLeague } from '../lib/context';
import { DIVISIONAL_FROM, standings, standingsAt, type Game, type SeasonData, type Team, shortTeam } from '../lib/model';
import type { Ranked } from '../lib/standings';
import { seasonAnalytics, type TeamAnalytics } from '../lib/analytics';
import { DataTable, type Col, Skeleton } from '../components/kit';
import { DataStatus, People, realError } from '../components/ui';
import { ErrorPanel } from './Home';
import { DIVISIONS } from '../data/league';
import { rulesForSeason, ruleHref } from '../data/seasonRules';
import { Related } from '../components/nav';
import { usePref } from '../lib/hooks';
import { lastWeekDone, oddsAfter, proofsAfter } from '../lib/playoffOdds';
import { TeamBadge } from '../components/kit';
import { teamPeopleLabel } from '../lib/model';

type SRow = Ranked<Team> & { an?: TeamAnalytics; streak: string; last5: string; mx?: TeamMax; div?: { w: number; l: number; t: number } | null; gp: number };

function enrich(cur: SeasonData, rows: Ranked<Team>[], games: Game[], mx?: Map<number, TeamMax>, uni?: Universe | null): SRow[] {
  const done = games.filter((g) => g.final);
  const an = seasonAnalytics(done, cur.teams.map((t) => t.key));
  if (uni?.full && uni.season === cur.season) for (const a of an) { const rid = cur.teams.find((t) => t.key === a.key)?.rosterId, ut = uni.teams.find((t) => t.id === String(rid)); if (ut) a.luck = ut.w - ut.avg; } // the same schedule luck as team pages (4.2)
  return rows.map((r) => {
    const mine = done.filter((g) => g.a.key === r.team.key || g.b.key === r.team.key).sort((x, y) => x.weeks[0] - y.weeks[0])
      .map((g) => { const me = g.a.key === r.team.key ? g.a : g.b, op = g.a.key === r.team.key ? g.b : g.a; return me.points > op.points ? 'W' : me.points < op.points ? 'L' : 'T'; });
    let n = 0; const lastR = mine[mine.length - 1];
    for (let i = mine.length - 1; i >= 0 && mine[i] === lastR; i--) n++;
    return { ...r, an: an.find((x) => x.key === r.team.key), streak: lastR ? `${lastR}${n}` : '—', last5: mine.slice(-5).join(''), mx: mx?.get(r.team.rosterId), div: divisionRecord(r.team, cur.teams, done), gp: mine.length };
  });
}

const f2 = (x: number) => margin(x);
const mxOk = (r: SRow) => !!r.mx && r.mx.weeks > 0;
const rec = (t: Team) => `${t.wins}–${t.losses}${t.ties ? `–${t.ties}` : ''}`;

export interface StandingExtras { status: (key: string) => { label: string; cls: string } | null; gb: (key: string) => number | null; power: (key: string) => number | null }
function standingCols(compact?: boolean, seedLabel = 'Seed', withDiv = false, ex?: StandingExtras): Col<SRow>[] {
  const cols: Col<SRow>[] = [
    { key: 'rank', label: seedLabel, value: (r) => r.rank, desc: false, render: (r) => <span className="rk">{r.rank}</span>, info: 'Position after the tiebreakers. Sort another column and the seeds stay in their own column.' },
    { key: 'mgr', label: 'Manager', value: (r) => r.team.teamName, render: (r) => <span className="mgr"><Link to={`/team/${r.team.season}/${r.team.rosterId}`} style={{ color: 'inherit', textDecoration: 'none' }}><People ids={r.team.people} badge={!compact} plain /><span className="sub">{r.team.teamName}</span></Link>{r.note && <span className="sub" title="Tiebreaker">{r.note}{r.coinFlipNeeded ? ' — officials must record the flip' : ''}</span>}</span> },
    { key: 'wl', label: 'W–L', num: true, value: (r) => r.team.wins + r.team.ties / 2 - r.team.losses / 100, render: (r) => rec(r.team), info: 'Regular-season record.' },
    { key: 'pf', label: 'PF', stat: 'pf', num: true, value: (r) => r.team.pf, render: (r) => num(r.team.pf), info: 'Points for: everything your starters scored.' },
  ];
  if (compact) return cols;
  if (ex) cols.push(
    { key: 'gb', label: 'GB', num: true, value: (r) => ex.gb(r.team.key), render: (r) => { const g = ex.gb(r.team.key); return g == null ? '—' : g === 0 ? '—' : String(g); }, info: 'Games behind the division leader.' },
    { key: 'status', label: 'Status', value: (r) => ex.status(r.team.key)?.label ?? '', render: (r) => { const x = ex.status(r.team.key); return x ? <span className={`tag ${x.cls}`} style={{ marginLeft: 0 }}>{x.label}</span> : '—'; }, info: 'Clinched and Eliminated are proven from the games left. A percentage is the chance of a playoff spot from 2,000 simulations.' },
  );
  cols.push(
    { key: 'pct', label: 'Win %', num: true, value: (r) => (r.gp ? (r.team.wins + r.team.ties / 2) / r.gp : null), render: (r) => (r.gp ? ((r.team.wins + r.team.ties / 2) / r.gp).toFixed(3).replace(/^0/, '') : '—'), info: 'Wins divided by games played; a tie counts as half a win.' },
    { key: 'pa', label: 'PA', stat: 'pa', num: true, value: (r) => r.team.pa, render: (r) => num(r.team.pa), info: 'Points against: what your opponents scored on you.' },
    { key: 'diff', label: 'Diff', num: true, value: (r) => r.team.pf - r.team.pa, render: (r) => { const d = r.team.pf - r.team.pa; return `${d >= 0 ? '+' : ''}${num(d)}`; }, info: 'Points for minus points against.' },
    { key: 'ppg', label: 'PPG', num: true, value: (r) => (r.gp ? r.team.pf / r.gp : null), render: (r) => (r.gp ? num((r.team.pf / r.gp)) : '—'), info: 'Points for per game played.' },
    { key: 'maxpf', label: 'Max PF', stat: 'optimal', num: true, value: (r) => (mxOk(r) ? r.mx!.maxPf : null), render: (r) => (mxOk(r) ? f2(r.mx!.maxPf) : '—'), hideMobile: true, info: 'What your best legal lineup would have scored each week, added up. Uses Sleeper’s points for every rostered player. Shows — until player data loads.' },
    { key: 'maxpa', label: 'Max PA', num: true, value: (r) => (mxOk(r) ? r.mx!.maxPa : null), render: (r) => (mxOk(r) ? f2(r.mx!.maxPa) : '—'), hideMobile: true, info: 'Your opponents’ best legal lineups in the weeks they played you, added up. Not their actual scores.' },
    { key: 'eff', label: 'Eff.', num: true, value: (r) => (mxOk(r) && r.mx!.maxPf ? r.mx!.pf / r.mx!.maxPf : null), render: (r) => (mxOk(r) && r.mx!.maxPf ? `${((r.mx!.pf / r.mx!.maxPf) * 100).toFixed(0)}%` : '—'), hideMobile: true, info: 'Lineup efficiency: points you started divided by your best possible lineup, in the weeks Sleeper has player points for.' },
    { key: 'benchpts', label: 'Bench', num: true, value: (r) => (mxOk(r) ? r.mx!.bench : null), render: (r) => (mxOk(r) ? f2(r.mx!.bench) : '—'), hideMobile: true, info: 'Every point your bench scored. Some is unavoidable depth; Max PF shows what was actually usable.' },
    { key: 'divrec', label: 'Div rec', num: true, value: (r) => (r.div ? r.div.w + r.div.t / 2 : null), render: (r) => (r.div ? `${r.div.w}–${r.div.l}${r.div.t ? `–${r.div.t}` : ''}` : '—'), hideMobile: true, info: 'Record against your own division.' },
    { key: 'med', label: 'Vs median', num: true, value: (r) => r.an?.medianPct ?? null, render: (r) => r.an ? `${r.an.medW}–${r.an.medL}${r.an.medT ? `–${r.an.medT}` : ''}` : '—', hideMobile: true, info: 'Record against the league median: a win every week you outscored the middle score of the week.' },
    { key: 'luck', label: 'Luck', num: true, value: (r) => r.an?.luck ?? null, render: (r) => r.an ? `${r.an.luck >= 0 ? '+' : ''}${r.an.luck.toFixed(1)}` : '—', info: 'Schedule luck: real wins minus the average wins these scores earn across 10,000 possible schedules. Positive: luckier than the scores. The same number as on team pages.' },
    ...(ex ? [{ key: 'power', label: 'Power', num: true, value: (r: SRow) => ex.power(r.team.key), render: (r: SRow) => { const p = ex.power(r.team.key); return p == null ? '—' : `#${p}`; }, info: 'Power ranking: record vs the median, recent form, scoring and consistency. See Power rankings.' } as Col<SRow>] : []),
    { key: 'streak', label: 'Streak', value: (r) => r.streak, hideMobile: true, info: 'Current run of wins (W) or losses (L).' },
    { key: 'last5', label: 'Last 5', value: (r) => (r.last5.match(/W/g) ?? []).length, render: (r) => <span className="form">{r.last5.split('').map((c, i) => <i key={i} className={c}>{c}</i>)}</span>, hideMobile: true, info: 'Results of the last five games, oldest first.' },
  );
  if (withDiv) cols.push({ key: 'div', label: 'Div', value: (r) => r.team.division ?? null, hideMobile: true });
  // Max PF/PA, efficiency and bench need player data; the overall table points to the division tables for them.
  return withDiv ? cols.filter((c) => !['maxpf', 'maxpa', 'eff', 'benchpts'].includes(c.key)) : cols;
}

export function StandingsTables({ cur, games, compact, raw, extras }: { cur: SeasonData; games: Game[]; compact?: boolean; raw?: Record<number, SMatchup[]>; extras?: StandingExtras }) {
  const uni = useUniverse(cur.season).data;
  const st = standings(cur.teams, games);
  const players = usePlayers(!compact && !!raw);
  const mx = useMemo(() => {
    if (compact || !raw || !players.data) return undefined;
    const weeks = [...new Set(games.filter((g) => g.final && g.type === 'regular' && g.weeks.length === 1).map((g) => g.weeks[0]))];
    return maxPoints(raw, weeks, cur.league.roster_positions, players.data);
  }, [compact, raw, players.data, games, cur]);
  const missing = mx ? [...new Set([...mx.values()].flatMap((m) => m.missingWeeks))].sort((a, b) => a - b) : [];
  const hasDivs = cur.teams.some((t) => t.division);
  const table = (rows: Ranked<Team>[], title: string, cut?: number, seedLabel = 'Seed') => (
    <div>
      <div className="sechead" style={{ marginTop: compact ? 10 : 18 }}><h3><DivisionArt name={title} size={30} /> {title}</h3><span className="eyebrow">Weeks 1–{(cur.league.settings.playoff_week_start || 15) - 1}</span></div>
      <DataTable rows={enrich(cur, rows, games, mx, uni)} pool={enrich(cur, cur.teams.map((team) => ({ team, rank: 0 })), games, mx, uni)} rowKey={(r) => r.team.key} cols={standingCols(compact, seedLabel, false, extras)} rowClass={(r, _i, sorted) => (!sorted && cut && r.rank === cut + 1 ? 'cutline' : undefined)} />
    </div>
  );
  const foot = !compact && raw && <p className="muted hide-m" style={{ fontSize: 12 }}>{players.data ? (missing.length ? `Max PF, Max PA and bench skip week${missing.length > 1 ? 's' : ''} ${missing.join(', ')}: Sleeper has no player points for ${missing.length > 1 ? 'them' : 'it'}.` : 'Max PF, Max PA, bench and efficiency use Sleeper’s points for every rostered player.') : 'Loading player data for Max PF, Max PA, bench and efficiency…'}</p>;
  if (!hasDivs) return <>{table(st.overall, 'Standings', Number(cur.season) < DIVISIONAL_FROM ? cur.league.settings.playoff_teams || 4 : undefined, 'Rank')}{foot}</>;
  return (
    <>
      <div className={compact ? 'grid' : ''}>
        {st.divs.map((d, i) => <div key={i}>{table(d, DIVISIONS[i]?.name ?? `Division ${i + 1}`, 3)}</div>)}
      </div>
      {foot}
    </>
  );
}

export default function League() {
  const { current, games } = useLeague();
  // One view at a time (Dec 23, 2026: the divisions, the overall table and the week-by-week ranks were stacked). The
  // divisions open first and the choice is remembered.
  const [saved, setView] = usePref<'table' | 'overall' | 'weeks' | 'cards'>('standings.view', 'table');
  // the season picked on the page (the current one by default): past seasons come from the league's history
  const all = useAll();
  const S = useSeasonParam(all.data);
  const past = !!S.season && !!current.data && S.season !== current.data.season;
  const cur = past ? all.data?.seasons.find((x) => x.season === S.season) : current.data, sg = past ? all.data?.raw[S.season] : games.data;
  const err = realError(current);
  const reg = sg?.games.filter((g) => g.type === 'regular') ?? [], divisional = !!cur?.teams.some((t) => t.division);
  const view = saved === 'overall' && !divisional ? 'table' : saved, views: [typeof saved, string][] = [['table', divisional ? 'Divisions' : 'Table'], ...(divisional ? [['overall', 'Overall'] as [typeof saved, string]] : []), ['weeks', 'Rank by week'], ['cards', 'Team cards']];
  return (
    <>
      <div className="pagehead">
        <div><div className="eyebrow">{cur ? `${cur.season} · ${cur.teams.length} teams` : 'League'}</div><h1>Standings</h1></div>
        <DataStatus states={past ? [all] : [current, games]} onRefresh={() => current.refresh(true)} />
      </div>
      {all.data && all.data.seasons.length > 1 && <div className="pp-sel"><select aria-label="Season" value={S.season} onChange={(e) => S.set('season', e.target.value)}>{all.data.seasons.map((x) => <option key={x.season}>{x.season}</option>)}</select></div>}
      {err && !cur && <ErrorPanel error={err} />}
      {cur && !sg && (past ? all.loading : games.loading) && <Skeleton rows={12} />}
      {/* ties, luck and power all need the games, so nothing is ranked until they're here */}
      {cur && (sg || !(past ? all.loading : games.loading)) && (
        <>
          {!past && view === 'table' && <MySeed cur={cur} games={reg} raw={sg?.raw} />}
          <div className="page-tabs" role="tablist" aria-label="Standings view" style={{ marginTop: 6 }}>
            {views.map(([k, l]) => <button key={k} role="tab" aria-selected={view === k} className={`pt-link ${view === k ? 'on' : ''}`} onClick={() => setView(k)}>{l}</button>)}
          </div>
          {view === 'table' ? <FullStandings cur={cur} games={reg} raw={sg?.raw} /> : view === 'overall' ? <OverallTable cur={cur} games={reg} /> : view === 'weeks' ? <RankGrid cur={cur} games={reg} /> : <TeamCards cur={cur} games={reg} />}
          <LeagueLeaders cur={cur} games={reg} />
          <ScheduleNote season={cur.season} />
          {rulesForSeason(cur.season).book === '2026'
            ? <p className="muted" style={{ fontSize: 13 }}>Dashed line: top three in each division, as Sleeper is pairing the 2026 playoffs (the 2026–27 edition’s <Link to={ruleHref('D1', '2026')}>D1</Link> describes an overall top six; flagged for officials). 2026 ties use <Link to={ruleHref('F7', '2026')}>F7</Link>: Win %, then Points For, Points Against, coin flip. No head-to-head step.</p>
            : Number(cur.season) < DIVISIONAL_FROM ? <p className="muted" style={{ fontSize: 13 }}>The top four made the playoffs. The eight-team seasons ranked by record, then Points For, then Points Against.</p>
            : <p className="muted" style={{ fontSize: 13 }}>Dashed line: top three in each division make the championship bracket (<Link to="/rules/F1">F1</Link>). Ties use <Link to="/rules/C4">C4</Link>: head-to-head among tied teams with restart, then Points For, Points Against, coin flip.{!sg && ' Head-to-head tiebreaks apply once weekly results load.'}</p>}
          <Related items={[
            { to: '/scores', title: 'Scores', sub: 'This week and every past week' },
            { to: '/teams?tab=odds', title: 'Playoff odds', sub: 'Chances for every team' },
            { to: '/teams?tab=power', title: 'Power rankings', sub: 'Who’s actually best' },
            { to: '/brackets', title: 'Brackets', sub: 'Playoffs and Toilet Bowl' },
            { to: '/s/office#g-calendar', title: 'Calendar', sub: 'Deadlines and game days' },
          ]} />
        </>
      )}
    </>
  );
}

function OverallTable({ cur, games }: { cur: SeasonData; games: Game[] }) {
  const uni = useUniverse(cur.season).data;
  if (!cur.teams.some((t) => t.division)) return null; // no divisions: the table above is already the whole league
  const st = standings(cur.teams, games);
  return (
    <section>
      <div className="sechead" style={{ marginTop: 18 }}><h3>All {cur.teams.length} teams</h3><span className="eyebrow">Regardless of division</span></div>
      <DataTable rows={enrich(cur, st.overall, games, undefined, uni)} rowKey={(r) => r.team.key} cols={standingCols(false, 'Rank', true)} />
      <p className="muted" style={{ fontSize: 13 }}>Overall rank sets regular-season lottery entries for the four non-playoff teams ({rulesForSeason(cur.season).book === '2026' ? <Link to={ruleHref('F8', '2026')}>F8</Link> : <Link to="/rules/G1">G1</Link>}).</p>
    </section>
  );
}



/** Everything the cards, leaders and chart need, from the season's regular-season games. */
function useStandingsData(cur: SeasonData, games: Game[]) {
  const uni = useUniverse(cur.season).data;
  return useMemo(() => {
    const done = games.filter((g) => g.final), left = games.filter((g) => !g.final);
    const divisional = cur.teams.some((t) => t.division);
    const an = seasonAnalytics(done, cur.teams.map((t) => t.key), left.map((g) => ({ a: g.a.key, b: g.b.key })));
    // one luck number everywhere (4.2): real wins minus the average across the 10,000 possible schedules, the number team
    // pages show. Until that file is in, or for a season it doesn't cover whole, the week-by-week estimate stands in.
    if (uni?.full) for (const a of an) { const rid = cur.teams.find((t) => t.key === a.key)?.rosterId, ut = uni.teams.find((t) => t.id === String(rid)); if (ut) a.luck = ut.w - ut.avg; }
    const cut = divisional ? 3 : cur.league.settings.playoff_teams || 4, wk = lastWeekDone(cur, games);
    const sims = done.length ? [...oddsAfter(cur, games, wk).values()] : [], proofs = done.length ? proofsAfter(cur, games, wk) : new Map();
    const pfRank = new Map([...cur.teams].sort((a, b) => b.pf - a.pf).map((t, i) => [t.key, i + 1]));
    const thisWeek = left.length ? Math.min(...left.map((g) => g.weeks[0])) : null;
    const opp = new Map<string, Team>();
    if (thisWeek != null) for (const g of left.filter((x) => x.weeks[0] === thisWeek)) { const ta = cur.teams.find((t) => t.key === g.a.key), tb = cur.teams.find((t) => t.key === g.b.key); if (ta && tb) { opp.set(ta.key, tb); opp.set(tb.key, ta); } }
    return { done, left, an, sims, proofs, pfRank, thisWeek, opp, cut };
  }, [cur, games, uni]);
}

/** A strip of league leaders, each linking to the page that explains it. */
function LeagueLeaders({ cur, games }: { cur: SeasonData; games: Game[] }) {
  const uni = useUniverse(cur.season).data;
  const d = useStandingsData(cur, games);
  if (!d.done.length) return null;
  const by = (f: (k: string) => number, dir = -1) => [...cur.teams].sort((a, b) => dir * (f(a.key) - f(b.key)))[0];
  const an = (k: string) => d.an.find((x) => x.key === k)!;
  const rows = enrich(cur, cur.teams.map((t, i) => ({ team: t, rank: i + 1 })) as never, games, undefined, uni);
  const streak = (k: string) => { const r = rows.find((x) => x.team.key === k)!; return r.streak.startsWith('W') ? Number(r.streak.slice(1)) : 0; };
  const items: [string, Team, string, string][] = [
    ['Most points', by((k) => cur.teams.find((t) => t.key === k)!.pf), '', '/explore/records?tab=scores'],
    ['Power rankings No. 1', by((k) => -an(k).powerRank, -1), '', '/teams?tab=power'],
    ['Hottest', by(streak), '', '/scores'],
    ['Worst schedule luck', by((k) => an(k).luck, 1), '', `/teams?tab=luck&season=${cur.season}`],
    ['Best schedule luck', by((k) => an(k).luck), '', `/teams?tab=luck&season=${cur.season}`],
  ];
  items[0][2] = `${num(by((k) => cur.teams.find((t) => t.key === k)!.pf).pf)} PF`;
  items[1][2] = `power ${an(items[1][1].key).power.toFixed(0)}`;
  items[2][2] = streak(items[2][1].key) ? `${streak(items[2][1].key)} straight wins` : '—';
  items[3][2] = `${an(items[3][1].key).luck.toFixed(1)} wins vs expected`;
  items[4][2] = `+${an(items[4][1].key).luck.toFixed(1)} wins vs expected`;
  return (
    <div className="leaders">
      {items.map(([label, t, sub, to]) => (
        <Link key={label} to={to} className="card leader"><span className="eyebrow">{label}</span><span className="who"><TeamBadge people={t.people} size="sm" /><b>{shortTeam(t.people)}</b></span><span className="muted small">{sub}</span></Link>
      ))}
    </div>
  );
}

const PROOF: Record<string, [string, string]> = { 'clinched-bye': ['Clinched bye', 'ok'], clinched: ['Clinched', 'ok'], eliminated: ['Eliminated', 'out'] };

/** Standings as cards: one per team, grouped by division. Tap a card for more. */
function TeamCards({ cur, games }: { cur: SeasonData; games: Game[] }) {
  const d = useStandingsData(cur, games);
  const [open, setOpen] = useState<string | null>(null);
  const st = standings(cur.teams, games);
  const groups: [string, Ranked<Team>[], number | undefined][] = cur.teams.some((t) => t.division) ? st.divs.map((g, i) => [DIVISIONS[i]?.name ?? `Division ${i + 1}`, g, 3]) : [['Standings', st.overall, undefined]];
  const overall = new Map(st.overall.map((r) => [r.team.key, r.rank]));
  const pct = (x: number) => `${Math.round(x * 100)}%`;
  return (
    <>
      {groups.map(([title, rows, cut]) => {
        const leader = rows[0]?.team;
        return (
          <section key={title}>
            <div className="sechead"><h2>{title}</h2></div>
            <div className="tcards">
              {enrich(cur, rows, games).map((r) => {
                const t = r.team, a = r.an, sim = d.sims.find((x) => x.key === t.key), proof = PROOF[d.proofs.get(t.key) ?? ''];
                const gb = leader && leader.key !== t.key ? ((leader.wins - t.wins) + (t.losses - leader.losses)) / 2 : 0;
                const opp = d.opp.get(t.key); const isOpen = open === t.key;
                return (
                  <div key={t.key} className={`card tcard2 ${cut && r.rank <= cut ? 'playoff' : ''} ${isOpen ? 'open' : ''}`}>
                    <button className="tc-head" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : t.key)}>
                      <span className="tc-rank">{r.rank}</span>
                      <TeamBadge people={t.people} size="sm" />
                      <span className="tc-main"><span className="tc-name">{t.teamName}</span><span className="tc-sub">{teamPeopleLabel(t.people)} · {r.streak}{gb > 0 ? ` · ${gb} GB` : ''}</span></span>
                      <span className="tc-rec">{rec(t)}<span>{r.last5 || '—'}</span></span>
                    </button>
                    <div className="tc-tags">
                      {proof ? <span className={`tag tc-${proof[1]}`}> {proof[0]}</span> : sim && d.left.length ? <span className="tag"> Playoffs {pct(sim.playoff)}</span> : null}
                      {sim && d.left.length > 0 && sim.bye > 0 && <span className="tag"> Bye {pct(sim.bye)}</span>}
                      {a && <span className="tag"> Power rank #{a.powerRank}</span>}
                      <span className="tag"> PF #{d.pfRank.get(t.key)} · {num(t.pf)}</span>
                      {opp && <Link className="tag tc-opp" to={`/explore/h2h?a=${t.people[0]}&b=${opp.people[0]}`}>Wk {d.thisWeek} vs {opp.teamName}</Link>}
                    </div>
                    {isOpen && (
                      <div className="tc-more">
                        <div className="tc-stats">
                          <div><b>{overall.get(t.key)}</b><span>Overall rank</span></div>
                          {a && <div><b>{a.expectedWins.toFixed(1)}</b><span>Expected wins</span></div>}
                          {a && <div><b>{a.luck >= 0 ? '+' : ''}{a.luck.toFixed(1)}</b><span>Luck</span></div>}
                          {a && <div><b>{a.medW}–{a.medL}{a.medT ? `–${a.medT}` : ''}</b><span>Vs league median</span></div>}
                          <div><b>{num(t.pa)}</b><span>Points against</span></div>
                          {a && a.remainingSos != null && <div><b>{num(a.remainingSos)}</b><span>Opponents left avg</span></div>}
                          {r.div && <div><b>{r.div.w}–{r.div.l}{r.div.t ? `–${r.div.t}` : ''}</b><span>Division record</span></div>}
                          {sim && d.left.length > 0 && <div><b>{sim.avgWins.toFixed(1)}</b><span>Projected wins</span></div>}
                        </div>
                        <div className="chips">
                          <Link className="chip" to={`/team/${cur.season}/${t.rosterId}`}>Team page ›</Link>
                          <Link className="chip" to={`/team/${cur.season}/${t.rosterId}?tab=roster`}>Roster ›</Link>
                          <Link className="chip" to={`/explore/manager/${t.people[0]}`}>Manager ›</Link>
                          <Link className="chip" to="/teams?tab=odds">Playoff odds ›</Link>
                          <Link className="chip" to={`/wrapped/${cur.season}/${t.rosterId}`}>Wrapped ›</Link>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
      <p className="muted small">Green edge: in a playoff spot right now. Tap a team for more numbers and links. Playoff and bye chances come from 2,000 simulations of the games left; “Clinched” and “Eliminated” are proven, not estimated. GB = games behind the division leader.</p>
    </>
  );
}

/** Division records don't always cover the same number of games: when the schedule gave teams different numbers of
 *  division games, the page says so (4.0). Counted from the games themselves. */
function divNote(cur: SeasonData, games: Game[]): string {
  const div = new Map(cur.teams.map((t) => [t.rosterId, t.division])), n = new Map<number, number>();
  for (const g of games) { if (g.type !== 'regular') continue; const a = div.get(g.a.rosterId), b = div.get(g.b.rosterId); if (a == null || a !== b) continue; for (const r of [g.a.rosterId, g.b.rosterId]) n.set(r, (n.get(r) ?? 0) + g.weeks.length); }
  const c = [...n.values()]; if (!c.length) return ''; const lo = Math.min(...c), hi = Math.max(...c);
  return lo === hi ? '' : ` Division records don’t all cover the same number of games: the schedule gave some teams ${lo} division games and others ${hi}.`;
}

/** The full standings table by division, with status (clinched / eliminated / odds), games behind and power rank. */
function FullStandings({ cur, games, raw }: { cur: SeasonData; games: Game[]; raw?: Record<number, SMatchup[]> }) {
  const d = useStandingsData(cur, games);
  const st = standings(cur.teams, games);
  const leaderOf = new Map<string, Team>(); for (const div of st.divs) for (const r of div) leaderOf.set(r.team.key, div[0].team);
  const pct = (x: number) => (x >= 0.995 ? '>99%' : x > 0 && x < 0.01 ? '<1%' : `${Math.round(x * 100)}%`);
  const extras: StandingExtras = {
    status: (k) => { const p = PROOF[d.proofs.get(k) ?? '']; if (p) return { label: p[0], cls: `tc-${p[1]}` }; const sim = d.sims.find((x) => x.key === k); return sim && d.left.length ? { label: `Playoffs ${pct(sim.playoff)}`, cls: '' } : null; },
    gb: (k) => { const t = cur.teams.find((x) => x.key === k), l = leaderOf.get(k); return t && l ? ((l.wins - t.wins) + (t.losses - l.losses)) / 2 : null; },
    power: (k) => d.an.find((x) => x.key === k)?.powerRank ?? null,
  };
  return (
    <>
      <StandingsTables cur={cur} games={games} raw={raw} extras={extras} />
      <p className="muted small">Dashed line: the playoff cut.{divNote(cur, games)}</p>
    </>
  );
}

/** Overall rank after every week, all teams at once: one row per team, one column per week. */
function RankGrid({ cur, games }: { cur: SeasonData; games: Game[] }) {
  const weeks = [...new Set(games.filter((g) => g.final).map((g) => g.weeks[0]))].sort((a, b) => a - b);
  if (weeks.length < 2) return <p className="card pad muted">Ranks by week start after Week 2.</p>;
  const ranks = new Map<string, number[]>(cur.teams.map((t) => [t.key, []]));
  for (const w of weeks) {
    // records through week w, ranked with the league's real tiebreakers so the last column matches the overall table
    const so = games.filter((g) => g.final && g.weeks[0] <= w);
    standingsAt(cur.teams, so).overall.forEach((r) => ranks.get(r.team.key)!.push(r.rank));
  }
  const n = cur.teams.length;
  const order = [...cur.teams].sort((a, b) => ranks.get(a.key)!.at(-1)! - ranks.get(b.key)!.at(-1)!);
  // green for the top of the league, red for the bottom, faint in the middle
  const shade = (r: number) => { const x = (r - 1) / Math.max(1, n - 1); return x <= 0.5 ? `color-mix(in srgb, var(--ok) ${Math.round((0.5 - x) * 70)}%, transparent)` : `color-mix(in srgb, var(--red) ${Math.round((x - 0.5) * 70)}%, transparent)`; };
  return (
    <section style={{ marginTop: 18 }}>
      <div className="sechead"><h3>Overall rank, week by week</h3><span className="eyebrow">1 = best record</span></div>
      <div className="tbl-wrap card"><table className="tbl rank-grid">
        <thead><tr><th>Team</th>{weeks.map((w) => <th key={w} className="num">{w}</th>)}</tr></thead>
        <tbody>{order.map((t) => <tr key={t.key}><td><Link to={`/team/${cur.season}/${t.rosterId}`} className="who" style={{ color: 'inherit' }}><TeamBadge people={t.people} size="sm" />{teamPeopleLabel(t.people)}</Link></td>
          {ranks.get(t.key)!.map((r, i) => <td key={i} className="num mono" style={{ background: shade(r) }}>{r}</td>)}</tr>)}</tbody>
      </table></div>
      <p className="muted small">Where each team ranked in the whole league after each week, using the same tiebreakers as the standings. Read across a row to see a season’s path.</p>
    </section>
  );
}

