import { margin, dp } from '../lib/format';
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import type { SMatchup } from '../lib/sleeper';
import { usePlayers } from './exploreData';
import { divisionRecord, maxPoints, type TeamMax } from '../lib/standingsExtra';
import { useLeague } from '../lib/context';
import { standings, type Game, type SeasonData, type Team } from '../lib/model';
import type { Ranked } from '../lib/standings';
import { seasonAnalytics, type TeamAnalytics } from '../lib/analytics';
import { DataTable, type Col } from '../components/kit';
import { WeeklyGrid } from './SeasonReview';
import { DataStatus, People, realError } from '../components/ui';
import { ErrorPanel } from './Home';
import { DIVISIONS } from '../data/league';
import { rulesForSeason, ruleHref } from '../data/seasonRules';
import { Related, usePageTab } from '../components/nav';
import { TeamBadge } from '../components/kit';
import { teamPeopleLabel } from '../lib/model';

type SRow = Ranked<Team> & { an?: TeamAnalytics; streak: string; last5: string; mx?: TeamMax; div?: { w: number; l: number; t: number } | null; gp: number };

function enrich(cur: SeasonData, rows: Ranked<Team>[], games: Game[], mx?: Map<number, TeamMax>): SRow[] {
  const done = games.filter((g) => g.final);
  const an = seasonAnalytics(done, cur.teams.map((t) => t.key));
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

function standingCols(compact?: boolean, seedLabel = 'Seed', withDiv = false): Col<SRow>[] {
  const cols: Col<SRow>[] = [
    { key: 'rank', label: seedLabel, value: (r) => r.rank, desc: false, render: (r) => <span className="rk">{r.rank}</span>, info: 'Position after the tiebreakers. Sort another column and the seeds stay in their own column.' },
    { key: 'mgr', label: 'Manager', value: (r) => r.team.teamName, render: (r) => <span className="mgr"><Link to={`/team/${r.team.season}/${r.team.rosterId}`} style={{ color: 'inherit', textDecoration: 'none' }}><People ids={r.team.people} badge={!compact} plain /><span className="sub">{r.team.teamName}</span></Link>{r.note && <span className="sub" title="Tiebreaker">{r.note}{r.coinFlipNeeded ? ' — officials must record the flip' : ''}</span>}</span> },
    { key: 'wl', label: 'W–L', num: true, value: (r) => r.team.wins + r.team.ties / 2 - r.team.losses / 100, render: (r) => rec(r.team), info: 'Regular-season record.' },
    { key: 'pf', label: 'PF', num: true, value: (r) => r.team.pf, render: (r) => r.team.pf.toFixed(dp()), info: 'Points for: everything your starters scored.' },
  ];
  if (compact) return cols;
  cols.push(
    { key: 'pct', label: 'Win %', num: true, value: (r) => (r.gp ? (r.team.wins + r.team.ties / 2) / r.gp : null), render: (r) => (r.gp ? ((r.team.wins + r.team.ties / 2) / r.gp).toFixed(3).replace(/^0/, '') : '—'), info: 'Wins divided by games played; a tie counts as half a win.' },
    { key: 'pa', label: 'PA', num: true, value: (r) => r.team.pa, render: (r) => r.team.pa.toFixed(dp()), info: 'Points against: what your opponents scored on you.' },
    { key: 'diff', label: 'Diff', num: true, value: (r) => r.team.pf - r.team.pa, render: (r) => { const d = r.team.pf - r.team.pa; return `${d >= 0 ? '+' : ''}${d.toFixed(dp())}`; }, info: 'Points for minus points against.' },
    { key: 'ppg', label: 'PPG', num: true, value: (r) => (r.gp ? r.team.pf / r.gp : null), render: (r) => (r.gp ? (r.team.pf / r.gp).toFixed(dp()) : '—'), info: 'Points for per game played.' },
    { key: 'maxpf', label: 'Max PF', num: true, value: (r) => (mxOk(r) ? r.mx!.maxPf : null), render: (r) => (mxOk(r) ? f2(r.mx!.maxPf) : '—'), hideMobile: true, info: 'What your best legal lineup would have scored each week, added up. Uses Sleeper’s points for every rostered player. Shows — until player data loads.' },
    { key: 'maxpa', label: 'Max PA', num: true, value: (r) => (mxOk(r) ? r.mx!.maxPa : null), render: (r) => (mxOk(r) ? f2(r.mx!.maxPa) : '—'), hideMobile: true, info: 'Your opponents’ best legal lineups in the weeks they played you, added up. Not their actual scores.' },
    { key: 'eff', label: 'Eff.', num: true, value: (r) => (mxOk(r) && r.mx!.maxPf ? r.team.pf / r.mx!.maxPf : null), render: (r) => (mxOk(r) && r.mx!.maxPf ? `${((r.team.pf / r.mx!.maxPf) * 100).toFixed(0)}%` : '—'), hideMobile: true, info: 'Lineup efficiency: points for divided by Max PF. 100% means you started your best lineup every week.' },
    { key: 'benchpts', label: 'Bench', num: true, value: (r) => (mxOk(r) ? r.mx!.bench : null), render: (r) => (mxOk(r) ? f2(r.mx!.bench) : '—'), hideMobile: true, info: 'Every point your bench scored. Some is unavoidable depth; Max PF shows what was actually usable.' },
    { key: 'divrec', label: 'Div rec', num: true, value: (r) => (r.div ? r.div.w + r.div.t / 2 : null), render: (r) => (r.div ? `${r.div.w}–${r.div.l}${r.div.t ? `–${r.div.t}` : ''}` : '—'), hideMobile: true, info: 'Record against your own division.' },
    { key: 'ap', label: 'All-play', num: true, value: (r) => r.an?.allPlayPct ?? null, render: (r) => r.an ? `${r.an.allPlayW}–${r.an.allPlayL}${r.an.allPlayT ? `–${r.an.allPlayT}` : ''}` : '—', hideMobile: true, info: 'Your record if you played every other team every week. Takes the schedule out of it.' },
    { key: 'luck', label: 'Luck', num: true, value: (r) => r.an?.luck ?? null, render: (r) => r.an ? `${r.an.luck >= 0 ? '+' : ''}${r.an.luck.toFixed(1)}` : '—', info: 'Actual wins minus the wins your weekly scores would earn against an average schedule. Positive means the schedule has been kind.' },
    { key: 'streak', label: 'Streak', value: (r) => r.streak, hideMobile: true, info: 'Current run of wins (W) or losses (L).' },
    { key: 'last5', label: 'Last 5', value: (r) => (r.last5.match(/W/g) ?? []).length, render: (r) => <span className="form">{r.last5.split('').map((c, i) => <i key={i} className={c}>{c}</i>)}</span>, hideMobile: true, info: 'Results of the last five games, oldest first.' },
  );
  if (withDiv) cols.push({ key: 'div', label: 'Div', value: (r) => r.team.division ?? null, hideMobile: true });
  // Max PF/PA, efficiency and bench need player data; the overall table points to the division tables for them.
  return withDiv ? cols.filter((c) => !['maxpf', 'maxpa', 'eff', 'benchpts'].includes(c.key)) : cols;
}

export function StandingsTables({ cur, games, compact, raw }: { cur: SeasonData; games: Game[]; compact?: boolean; raw?: Record<number, SMatchup[]> }) {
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
      <div className="sechead" style={{ marginTop: compact ? 10 : 18 }}><h3>{title}</h3><span className="eyebrow">Weeks 01–{String((cur.league.settings.playoff_week_start || 15) - 1).padStart(2, '0')}</span></div>
      <DataTable rows={enrich(cur, rows, games, mx)} rowKey={(r) => r.team.key} cols={standingCols(compact, seedLabel)} rowClass={(r, _i, sorted) => (!sorted && cut && r.rank === cut + 1 ? 'cutline' : undefined)} />
    </div>
  );
  const foot = !compact && raw && <p className="muted" style={{ fontSize: 12 }}>{players.data ? (missing.length ? `Max PF, Max PA and bench skip week${missing.length > 1 ? 's' : ''} ${missing.join(', ')}: Sleeper has no player points for ${missing.length > 1 ? 'them' : 'it'}.` : 'Max PF, Max PA, bench and efficiency use Sleeper’s points for every rostered player.') : 'Loading player data for Max PF, Max PA, bench and efficiency…'} Tap a column’s ⓘ for how it’s worked out.</p>;
  if (!hasDivs) return <>{table(st.overall, 'Standings', undefined, 'Rank')}{foot}</>;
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
  const [tab, tabBar] = usePageTab([{ key: 'cards', label: 'Teams' }, { key: 'table', label: 'Full table' }, { key: 'overall', label: 'Overall' }, { key: 'weeks', label: 'Week by week' }]);
  const cur = current.data, sg = games.data;
  const err = realError(current);
  const reg = sg?.games.filter((g) => g.type === 'regular') ?? [];
  return (
    <>
      <div className="pagehead">
        <div><div className="eyebrow">{cur ? `${cur.season} · ${cur.teams.length} teams` : 'League'}</div><h1>League</h1></div>
        <DataStatus states={[current, games]} onRefresh={() => current.refresh(true)} />
      </div>
      {err && !cur && <ErrorPanel error={err} />}
      {cur && (
        <>
          {tabBar}
          {tab === 'cards' && <TeamCards cur={cur} games={reg} />}
          {tab === 'table' && <StandingsTables cur={cur} games={reg} raw={sg?.raw} />}
          {rulesForSeason(cur.season).book === '2026'
            ? <p className="muted" style={{ fontSize: 13 }}>Dashed line: top three in each division, as Sleeper is pairing the 2026 playoffs (the 2026–27 edition’s <Link to={ruleHref('D1', '2026')}>D1</Link> describes an overall top six; flagged for officials). 2026 ties use <Link to={ruleHref('F7', '2026')}>F7</Link>: Win %, then Points For, Points Against, coin flip. No head-to-head step.</p>
            : <p className="muted" style={{ fontSize: 13 }}>Dashed line: top three in each division make the championship bracket (<Link to="/rules/F1">F1</Link>). Ties use <Link to="/rules/C4">C4</Link>: head-to-head among tied teams with restart, then Points For, Points Against, coin flip.{!sg && ' Head-to-head tiebreaks apply once weekly results load.'}</p>}
          {tab === 'overall' && <OverallTable cur={cur} games={reg} />}
          {tab === 'weeks' && <WeeklyGrid sd={cur} games={reg} raw={sg?.raw} />}
          <Related items={[
            { to: '/scores', title: 'Scores', sub: 'This week and every past week' },
            { to: '/explore/odds', title: 'Playoff odds', sub: 'Chances for every team' },
            { to: '/explore/power', title: 'Power rankings', sub: 'Who’s actually best' },
            { to: '/brackets', title: 'Brackets', sub: 'Playoffs and Toilet Bowl' },
            { to: '/calendar', title: 'Calendar', sub: 'Deadlines and game days' },
          ]} />
        </>
      )}
    </>
  );
}

function OverallTable({ cur, games }: { cur: SeasonData; games: Game[] }) {
  const st = standings(cur.teams, games);
  return (
    <section>
      <div className="sechead"><h2>Overall</h2><span className="eyebrow">Regardless of division</span></div>
      <DataTable rows={enrich(cur, st.overall, games)} rowKey={(r) => r.team.key} cols={standingCols(false, 'Rank', true)} />
      <p className="muted" style={{ fontSize: 13 }}>Overall rank sets regular-season lottery entries for the four non-playoff teams ({rulesForSeason(cur.season).book === '2026' ? <Link to={ruleHref('F8', '2026')}>F8</Link> : <Link to="/rules/G1">G1</Link>}).</p>
    </section>
  );
}


/** Standings as cards: one per team, grouped by division, playoff spots marked. */
function TeamCards({ cur, games }: { cur: SeasonData; games: Game[] }) {
  const st = standings(cur.teams, games);
  const groups: [string, Ranked<Team>[], number | undefined][] = cur.teams.some((t) => t.division) ? st.divs.map((d, i) => [DIVISIONS[i]?.name ?? `Division ${i + 1}`, d, 3]) : [['Standings', st.overall, undefined]];
  return (
    <>
      {groups.map(([title, rows, cut]) => (
        <section key={title}>
          <div className="sechead"><h2>{title}</h2></div>
          <div className="tcards">
            {enrich(cur, rows, games).map((r) => (
              <Link key={r.team.key} to={`/team/${cur.season}/${r.team.rosterId}`} className={`card tcard ${cut && r.rank <= cut ? 'playoff' : ''}`}>
                <span className="tc-rank">{r.rank}</span>
                <TeamBadge people={r.team.people} size="sm" />
                <span className="tc-main"><span className="tc-name">{r.team.teamName}</span><span className="tc-sub">{teamPeopleLabel(r.team.people)} · {r.team.pf.toFixed(dp())} PF · {r.streak}</span></span>
                <span className="tc-rec">{r.team.wins}–{r.team.losses}{r.team.ties ? `–${r.team.ties}` : ''}<span>{r.last5 || '—'}</span></span>
              </Link>
            ))}
          </div>
        </section>
      ))}
      <p className="muted small">Green edge: in a playoff spot right now. Last five results under each record. Tap a team for its page.</p>
    </>
  );
}
