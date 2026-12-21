import { margin, dp } from '../lib/format';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { SMatchup } from '../lib/sleeper';
import { usePlayers } from './exploreData';
import { divisionRecord, maxPoints, type TeamMax } from '../lib/standingsExtra';
import { useLeague } from '../lib/context';
import { standings, type Game, type SeasonData, type Team } from '../lib/model';
import type { Ranked } from '../lib/standings';
import { seasonAnalytics, type TeamAnalytics } from '../lib/analytics';
import { DataTable, type Col } from '../components/kit';
import { DataStatus, People, realError } from '../components/ui';
import { ErrorPanel } from './Home';
import { DIVISIONS } from '../data/league';
import { rulesForSeason, ruleHref } from '../data/seasonRules';
import { Related } from '../components/nav';
import { simulate, proveStatus, type OTeam, type Played, type Remaining } from '../lib/odds';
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
    { key: 'med', label: 'Vs median', num: true, value: (r) => r.an?.medianPct ?? null, render: (r) => r.an ? `${r.an.medW}–${r.an.medL}${r.an.medT ? `–${r.an.medT}` : ''}` : '—', hideMobile: true, info: 'Record against the league median: a win every week you outscored the middle score of the week.' },
    { key: 'luck', label: 'Luck', num: true, value: (r) => r.an?.luck ?? null, render: (r) => r.an ? `${r.an.luck >= 0 ? '+' : ''}${r.an.luck.toFixed(1)}` : '—', info: 'Actual wins minus your wins against the league median. Positive: luckier than your scores.' },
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
  const [allStats, setAllStats] = useState(false);
  const cur = current.data, sg = games.data;
  const err = realError(current);
  const reg = sg?.games.filter((g) => g.type === 'regular') ?? [];
  return (
    <>
      <div className="pagehead">
        <div><div className="eyebrow">{cur ? `${cur.season} · ${cur.teams.length} teams` : 'League'}</div><h1>Standings</h1></div>
        <DataStatus states={[current, games]} onRefresh={() => current.refresh(true)} />
      </div>
      {err && !cur && <ErrorPanel error={err} />}
      {cur && (
        <>
          <LeagueLeaders cur={cur} games={reg} />
          <TeamCards cur={cur} games={reg} />
          <RankChart cur={cur} games={reg} />
          <div style={{ margin: '14px 0' }}><button className={`chip ${allStats ? 'on' : ''}`} onClick={() => setAllStats((x) => !x)}>{allStats ? 'Hide all stats' : 'All stats: full standings table'}</button></div>
          {allStats && <StandingsTables cur={cur} games={reg} raw={sg?.raw} />}
          {rulesForSeason(cur.season).book === '2026'
            ? <p className="muted" style={{ fontSize: 13 }}>Dashed line: top three in each division, as Sleeper is pairing the 2026 playoffs (the 2026–27 edition’s <Link to={ruleHref('D1', '2026')}>D1</Link> describes an overall top six; flagged for officials). 2026 ties use <Link to={ruleHref('F7', '2026')}>F7</Link>: Win %, then Points For, Points Against, coin flip. No head-to-head step.</p>
            : <p className="muted" style={{ fontSize: 13 }}>Dashed line: top three in each division make the championship bracket (<Link to="/rules/F1">F1</Link>). Ties use <Link to="/rules/C4">C4</Link>: head-to-head among tied teams with restart, then Points For, Points Against, coin flip.{!sg && ' Head-to-head tiebreaks apply once weekly results load.'}</p>}
          {allStats && <OverallTable cur={cur} games={reg} />}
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


const TEAM_COLORS = ['#007eae', '#f36032', '#1f8a57', '#c93624', '#8a5cc2', '#d49b00', '#0b6e99', '#e0559b', '#5a7d2a', '#6b7a8f'];

/** Everything the cards, leaders and chart need, from the season's regular-season games. */
function useStandingsData(cur: SeasonData, games: Game[]) {
  return useMemo(() => {
    const done = games.filter((g) => g.final), left = games.filter((g) => !g.final);
    const divisional = cur.teams.some((t) => t.division);
    const an = seasonAnalytics(done, cur.teams.map((t) => t.key), left.map((g) => ({ a: g.a.key, b: g.b.key })));
    const teams: OTeam[] = cur.teams.map((t) => { const x = an.find((y) => y.key === t.key)!; return { key: t.key, div: divisional ? t.division ?? 1 : 1, ppg: x.ppg || 100, sd: x.sd || 20 }; });
    const played: Played[] = done.map((g) => ({ a: g.a.key, b: g.b.key, aPts: g.a.points, bPts: g.b.points }));
    const remaining: Remaining[] = left.map((g) => ({ a: g.a.key, b: g.b.key, week: g.weeks[0] }));
    const cut = divisional ? 3 : cur.league.settings.playoff_teams || 4, byeCut = divisional ? 1 : 0;
    const hh = rulesForSeason(cur.season).headToHead;
    const sims = done.length ? simulate(teams, played, remaining, 2000, 11, cut, byeCut, hh) : [];
    const proofs = done.length ? proveStatus(teams, played, remaining, cut, byeCut, hh) : new Map();
    const pfRank = new Map([...cur.teams].sort((a, b) => b.pf - a.pf).map((t, i) => [t.key, i + 1]));
    const thisWeek = left.length ? Math.min(...left.map((g) => g.weeks[0])) : null;
    const opp = new Map<string, Team>();
    if (thisWeek != null) for (const g of left.filter((x) => x.weeks[0] === thisWeek)) { const ta = cur.teams.find((t) => t.key === g.a.key), tb = cur.teams.find((t) => t.key === g.b.key); if (ta && tb) { opp.set(ta.key, tb); opp.set(tb.key, ta); } }
    return { done, left, an, sims, proofs, pfRank, thisWeek, opp, cut };
  }, [cur, games]);
}

/** A strip of league leaders, each linking to the page that explains it. */
function LeagueLeaders({ cur, games }: { cur: SeasonData; games: Game[] }) {
  const d = useStandingsData(cur, games);
  if (!d.done.length) return null;
  const by = (f: (k: string) => number, dir = -1) => [...cur.teams].sort((a, b) => dir * (f(a.key) - f(b.key)))[0];
  const an = (k: string) => d.an.find((x) => x.key === k)!;
  const rows = enrich(cur, cur.teams.map((t, i) => ({ team: t, rank: i + 1 })) as never, games);
  const streak = (k: string) => { const r = rows.find((x) => x.team.key === k)!; return r.streak.startsWith('W') ? Number(r.streak.slice(1)) : 0; };
  const items: [string, Team, string, string][] = [
    ['Most points', by((k) => cur.teams.find((t) => t.key === k)!.pf), '', '/explore/score-records'],
    ['Power No. 1', by((k) => -an(k).powerRank, -1), '', '/explore/power'],
    ['Hottest', by(streak), '', '/scores'],
    ['Unluckiest', by((k) => an(k).luck, 1), '', '/explore/power'],
    ['Luckiest', by((k) => an(k).luck), '', '/explore/power'],
  ];
  items[0][2] = `${by((k) => cur.teams.find((t) => t.key === k)!.pf).pf.toFixed(dp())} PF`;
  items[1][2] = `power ${an(items[1][1].key).power.toFixed(0)}`;
  items[2][2] = streak(items[2][1].key) ? `${streak(items[2][1].key)} straight wins` : '—';
  items[3][2] = `${an(items[3][1].key).luck.toFixed(1)} wins vs expected`;
  items[4][2] = `+${an(items[4][1].key).luck.toFixed(1)} wins vs expected`;
  return (
    <div className="leaders">
      {items.map(([label, t, sub, to]) => (
        <Link key={label} to={to} className="card leader"><span className="eyebrow">{label}</span><span className="who"><TeamBadge people={t.people} size="sm" /><b>{t.teamName}</b></span><span className="muted small">{sub}</span></Link>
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
                      {proof ? <span className={`tag tc-${proof[1]}`}>{proof[0]}</span> : sim && d.left.length ? <span className="tag">Playoffs {pct(sim.playoff)}</span> : null}
                      {sim && d.left.length > 0 && sim.bye > 0 && <span className="tag">Bye {pct(sim.bye)}</span>}
                      {a && <span className="tag">Power #{a.powerRank}</span>}
                      <span className="tag">PF #{d.pfRank.get(t.key)} · {t.pf.toFixed(dp())}</span>
                      {opp && <Link className="tag tc-opp" to={`/explore/h2h?a=${t.people[0]}&b=${opp.people[0]}`}>Wk {d.thisWeek} vs {opp.teamName}</Link>}
                    </div>
                    {isOpen && (
                      <div className="tc-more">
                        <div className="tc-stats">
                          <div><b>{overall.get(t.key)}</b><span>Overall rank</span></div>
                          {a && <div><b>{a.expectedWins.toFixed(1)}</b><span>Expected wins</span></div>}
                          {a && <div><b>{a.luck >= 0 ? '+' : ''}{a.luck.toFixed(1)}</b><span>Luck</span></div>}
                          {a && <div><b>{a.medW}–{a.medL}{a.medT ? `–${a.medT}` : ''}</b><span>Vs league median</span></div>}
                          <div><b>{t.pa.toFixed(dp())}</b><span>Points against</span></div>
                          {a && a.remainingSos != null && <div><b>{a.remainingSos.toFixed(dp())}</b><span>Opponents left avg</span></div>}
                          {r.div && <div><b>{r.div.w}–{r.div.l}{r.div.t ? `–${r.div.t}` : ''}</b><span>Division record</span></div>}
                          {sim && d.left.length > 0 && <div><b>{sim.avgWins.toFixed(1)}</b><span>Projected wins</span></div>}
                        </div>
                        <div className="chips">
                          <Link className="chip" to={`/team/${cur.season}/${t.rosterId}`}>Team page ›</Link>
                          <Link className="chip" to={`/team/${cur.season}/${t.rosterId}?tab=roster`}>Roster ›</Link>
                          <Link className="chip" to={`/explore/manager/${t.people[0]}`}>Manager ›</Link>
                          <Link className="chip" to="/explore/odds">Playoff odds ›</Link>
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

/** Where each team stood after every week: a bump chart of overall rank. */
function RankChart({ cur, games }: { cur: SeasonData; games: Game[] }) {
  const [hl, setHl] = useState<string | null>(null);
  const weeks = [...new Set(games.filter((g) => g.final).map((g) => g.weeks[0]))].sort((a, b) => a - b);
  if (weeks.length < 2) return null;
  const ranks = new Map<string, number[]>(cur.teams.map((t) => [t.key, []]));
  for (const w of weeks) {
    const so = games.filter((g) => g.final && g.weeks[0] <= w);
    const tally = cur.teams.map((t) => { let wins = 0, pf = 0; for (const g of so) { if (g.a.key === t.key) { pf += g.a.points; if (g.a.points > g.b.points) wins++; else if (g.a.points === g.b.points) wins += 0.5; } else if (g.b.key === t.key) { pf += g.b.points; if (g.b.points > g.a.points) wins++; else if (g.a.points === g.b.points) wins += 0.5; } } return { k: t.key, wins, pf }; });
    tally.sort((a, b) => b.wins - a.wins || b.pf - a.pf).forEach((x, i) => ranks.get(x.k)!.push(i + 1));
  }
  const n = cur.teams.length, W = 600, H = 26 * n + 30, L = 30, R = 46, T = 12;
  const x = (i: number) => L + (i / (weeks.length - 1)) * (W - L - R), y = (r: number) => T + (r - 1) * ((H - T - 22) / Math.max(1, n - 1));
  return (
    <section className="card pad" style={{ marginTop: 12 }}>
      <div className="sechead" style={{ marginTop: 0 }}><h3>Standings over time</h3><span className="eyebrow">Overall rank after each week</span></div>
      <svg viewBox={`0 0 ${W} ${H}`} className="trend" role="img" aria-label="Overall rank by week">
        {Array.from({ length: n }, (_, i) => <text key={i} x={4} y={y(i + 1) + 4} fontSize="10" fill="currentColor" opacity=".5">{i + 1}</text>)}
        {cur.teams.map((t, ti) => { const rs = ranks.get(t.key)!; const on = !hl || hl === t.key; const c = TEAM_COLORS[ti % TEAM_COLORS.length]; return (
          <g key={t.key} opacity={on ? 1 : 0.15} onClick={() => setHl(hl === t.key ? null : t.key)} style={{ cursor: 'pointer' }}>
            <polyline points={rs.map((r, i) => `${x(i)},${y(r)}`).join(' ')} fill="none" stroke={c} strokeWidth={hl === t.key ? 3.5 : 2.2} />
            {rs.map((r, i) => <circle key={i} cx={x(i)} cy={y(r)} r="2.6" fill={c} />)}
            <text x={W - R + 6} y={y(rs[rs.length - 1]) + 4} fontSize="11" fontWeight="700" fill={c}>{t.people.map((p) => p.split('-').map((w) => w[0].toUpperCase()).join('')).join('/')}</text>
          </g>); })}
        {weeks.map((w, i) => <text key={w} x={x(i)} y={H - 6} fontSize="10" textAnchor="middle" fill="currentColor" opacity=".5">{w}</text>)}
      </svg>
      <p className="muted small" style={{ margin: 0 }}>Ranked by wins, then points. Tap a line to highlight that team; tap again to show all.</p>
    </section>
  );
}
