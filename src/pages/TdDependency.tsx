import { liveParams } from '../lib/query';
// Touchdown Dependency: how much each team and player leaned on touchdowns, which wins came from them, who
// might be due for touchdown regression, and a simulator that removes or re-values touchdowns league-wide.
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAll, useMoves, usePlayers } from './exploreData';
import { useWeekStats } from './statsData';
import { useMyPerson } from '../lib/gameday';
import { playerName, playerPositions } from '../lib/allData';
import { shortTeam, teamPeopleLabel, type Game } from '../lib/model';
import { fantasyPoints } from '../lib/scoring';
import { playerTd, simulate, tdKeys, teamTd, TD_GROUP_LABEL, type Change, type TdGroup, type TeamTd } from '../lib/td';
import { ctxFor, field } from '../lib/replay';
import { usePageTab, useResetParams } from '../components/nav';
import { DataStatus } from '../components/ui';
import { Skeleton } from '../components/kit';
import { margin, rate, whole, pct, plural, scorePair } from '../lib/format';

type Pl = Record<string, import('../lib/sleeper').SPlayer> | undefined;
const GROUPS: TdGroup[] = ['pass', 'rush', 'rec', 'def'];

export default function TdDependency() {
  const all = useAll();
  const players = usePlayers();
  const moves = useMoves(all.data);
  const [me] = useMyPerson();
  const [sp, setSp] = useSearchParams();
  const [tab, bar] = usePageTab([{ key: 'teams', label: 'Teams' }, { key: 'players', label: 'Players' }, { key: 'sim', label: 'Simulator' }, { key: 'how', label: 'How it works' }]);
  const reset = useResetParams();
  const set = (k: string, v: string | null) => setSp((p) => { const n = liveParams(p); if (v == null) n.delete(k); else n.set(k, v); return n; }, { replace: true });
  const seasons = (all.data?.seasons ?? []).filter((s) => all.data!.games.some((g) => g.season === s.season && g.final));
  // another part of How points were scored can pick All seasons; this part shows one season, so it falls back to the latest
  const want = sp.get('season'); const season = want && seasons.some((s) => s.season === want) ? want : seasons[0]?.season ?? '';
  const sd = seasons.find((s) => s.season === season);
  const games = useMemo(() => (all.data ? all.data.games.filter((g) => g.season === season && g.final && g.weeks.length === 1) : []), [all.data, season]);
  const weeksAll = [...new Set(games.map((g) => g.weeks[0]))].sort((a, b) => a - b);
  const from = Number(sp.get('from') ?? weeksAll[0] ?? 1), to = Number(sp.get('to') ?? weeksAll[weeksAll.length - 1] ?? 1);
  const weeks = weeksAll.filter((w) => w >= from && w <= to);
  const S = useWeekStats(season, weeksAll, tab !== 'how');
  const scoring = sd?.league.scoring_settings ?? {};
  const raw = all.data?.raw[season]?.raw ?? {};
  const inRange = games.filter((g) => weeks.includes(g.weeks[0]));
  const teams = useMemo(() => (S.data ? teamTd(inRange, raw, S.data.stats, scoring) : null), [S.data, inRange.length, from, to, season]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!all.data) return <><Head /><DataStatus states={[all]} /><Skeleton rows={4} h={60} /></>;
  if (!sd) return <><Head />{bar}<div className="card empty">No finished games yet.</div></>;
  const keys = tdKeys(scoring);
  const noTd = GROUPS.every((g) => !keys[g].length);
  return (
    <>
      <Head />
      <DataStatus states={[all, players, S]} />
      {bar}
      {tab !== 'how' && <div className="pp-sel">
        <select aria-label="Season" value={season} onChange={(e) => reset({ season: e.target.value, tab })}>{seasons.map((s) => <option key={s.season} value={s.season}>Season {s.season}</option>)}</select>
        <select aria-label="From week" value={from} onChange={(e) => set('from', e.target.value)}>{weeksAll.map((w) => <option key={w} value={w}>From week {w}</option>)}</select>
        <select aria-label="To week" value={to} onChange={(e) => set('to', e.target.value)}>{weeksAll.filter((w) => w >= from).map((w) => <option key={w} value={w}>To week {w}</option>)}</select>
        {tab === 'players' && <select aria-label="Position" value={sp.get('pos') ?? ''} onChange={(e) => set('pos', e.target.value || null)}><option value="">All positions</option>{['QB', 'RB', 'WR', 'TE', 'DEF'].map((p) => <option key={p}>{p}</option>)}</select>}
      </div>}
      {S.loading && tab !== 'how' && <Skeleton rows={3} h={60} />}
      {S.data && !S.data.stats.size && tab !== 'how' && <div className="card empty">Sleeper’s weekly stats didn’t load, so touchdowns can’t be counted right now.</div>}
      {S.data && S.data.missing.length > 0 && tab !== 'how' && <p className="small muted">No Sleeper stats for week{S.data.missing.length === 1 ? '' : 's'} {S.data.missing.join(', ')}; {S.data.missing.length === 1 ? 'it’s' : 'they’re'} left out.</p>}
      {noTd && tab !== 'how' && <div className="card empty">This season’s Sleeper scoring has no touchdown rules, so there’s nothing to measure.</div>}
      {!noTd && teams && tab === 'teams' && <Teams rows={teams} sd={sd} me={me} sel={sp.get('team')} setSel={(v) => set('team', v)} />}
      {!noTd && S.data && tab === 'players' && <Players season={season} weeks={weeks} stats={S.data.stats} scoring={scoring} wr={moves.data?.wr} players={players.data} pos={sp.get('pos') ?? ''} sd={sd} />}
      {!noTd && S.data && tab === 'sim' && <Sim games={inRange} raw={raw} stats={S.data.stats} scoring={scoring} keys={keys} sd={sd} allGames={all.data.games} players={players.data} weeks={weeks} />}
      {tab === 'how' && <How keys={keys} scoring={scoring} />}
    </>
  );
}

function Head() { return <div className="pagehead"><div><div className="eyebrow"><Link to="/teams?tab=power">League analytics</Link></div><h1>Touchdown dependency</h1></div></div>; }

function Teams({ rows, sd, me, sel, setSel }: { rows: TeamTd[]; sd: import('../lib/model').SeasonData; me: string | null; sel: string | null; setSel: (v: string) => void }) {
  const [sort, setSort] = useState<'share' | 'td' | 'count' | 'without' | 'wins'>('share');
  const [asc, setAsc] = useState(false);
  const v = (r: TeamTd) => (sort === 'share' ? r.share : sort === 'td' ? r.td.pts : sort === 'count' ? r.td.count : sort === 'without' ? r.avgWithout : r.tdWins);
  const sorted = [...rows].sort((a, b) => (asc ? -1 : 1) * (v(b) - v(a)));
  const t = rows.find((r) => String(r.rosterId) === sel) ?? rows.find((r) => me && r.people.includes(me)) ?? sorted[0];
  if (!rows.length) return <div className="card empty">No lineups with stats in these weeks.</div>;
  return (
    <>
      <div className="sob-h"><h2 className="ww-h">League ranking</h2><span><select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value as 'share')}><option value="share">% of points from TDs</option><option value="td">TD points</option><option value="count">Touchdowns</option><option value="without">Average without TDs</option><option value="wins">Wins from TDs</option></select> <button className="chip" onClick={() => setAsc(!asc)} aria-label="Reverse order">{asc ? '▲' : '▼'}</button></span></div>
      <div className="card sob-table" role="table">
        <div className="sob-row hd td5" role="row"><span>Team</span><span>TDs</span><span>TD pts</span><span>Share</span></div>
        {sorted.map((r) => <button key={r.rosterId} role="row" className={`sob-row td5 ${t === r ? 'sel' : ''}`} onClick={() => setSel(String(r.rosterId))}><span><b>{teamPeopleLabel(r.people)}</b><small>No. {r.rank} most dependent</small></span><span>{r.td.count}</span><span>{whole(r.td.pts)}</span><span>{pct(r.share)}</span></button>)}
      </div>
      <TdTeamDetail t={t} />
      <p className="small muted">Starters only, regular season and playoffs. Weeks in {sd.season} without Sleeper stats are left out.</p>
    </>
  );
}

/** One team's touchdown dependence: averages with and without TDs, where the TDs came from, wins that depended on
 *  them, and the share week by week (also shown on the team page). */
export function TdTeamDetail({ t, head = true }: { t: TeamTd; head?: boolean }) {
  const maxShare = Math.max(...t.weeks.map((w) => (w.pts ? w.td.pts / w.pts : 0)), 0.01);
  return (
    <div className="card sob-detail">
      {head && <h3>{teamPeopleLabel(t.people)}</h3>}
      <div className="lk-cards"><div><b>{whole(t.avgWith)}</b><span>avg a week</span></div><div><b>{whole(t.avgWithout)}</b><span>without TDs</span></div><div><b>{rate(t.tdPerWeek)}</b><span>TDs a week</span></div></div>
      <div className="dna-bar">{GROUPS.filter((g) => t.td.by[g].pts > 0).map((g) => <i key={g} className={`td-${g}`} style={{ width: `${(t.td.by[g].pts / t.td.pts) * 100}%` }} title={TD_GROUP_LABEL[g]} />)}</div>
      <div className="dna-key">{GROUPS.filter((g) => t.td.by[g].count > 0).map((g) => <span key={g}><i className={`td-${g}`} />{TD_GROUP_LABEL[g]} <b>{t.td.by[g].count}</b> ({whole(t.td.by[g].pts)} pts)</span>)}</div>
      <p className="sob-say">{t.tdWins ? `${t.tdWins} win${t.tdWins === 1 ? '' : 's'} came from touchdowns: take every touchdown away from both lineups and ${t.tdWins === 1 ? 'it becomes a loss' : 'they become losses'}.` : 'No win depended on touchdowns.'}</p>
      <h4>Week by week: share of points from TDs</h4>
      <div className="rc-chart" role="img" aria-label="Share of points from touchdowns each week">{t.weeks.map((w) => <div key={w.week} title={`Week ${w.week}: ${pct(w.pts ? w.td.pts / w.pts : 0)} (${whole(w.td.pts)} of ${whole(w.pts)})`}><span style={{ height: `${((w.pts ? w.td.pts / w.pts : 0) / maxShare) * 100}%` }} className={w.won ? 'new' : ''} /><small>{w.week}</small></div>)}</div>
      <div className="dna-key"><span><i className="o-trade" />Win</span><span><i className="o-draft" />Loss</span></div>
    </div>
  );
}

function Players({ season, weeks, stats, scoring, wr, players, pos, sd }: { season: string; weeks: number[]; stats: Map<number, Map<string, Record<string, number>>>; scoring: Record<string, number>; wr?: import('../lib/moves').WeekRoster[]; players: Pl; pos: string; sd: import('../lib/model').SeasonData }) {
  const [sort, setSort] = useState<'share' | 'without' | 'freq' | 'over'>('share');
  const [asc, setAsc] = useState(false);
  const [min, setMin] = useState(4);
  const sub = useMemo(() => new Map([...stats].filter(([w]) => weeks.includes(w))), [stats, weeks.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const owned = useMemo(() => { const m = new Map<string, number>(); for (const w of wr ?? []) if (w.season === season && weeks.includes(w.week)) for (const p of w.players) m.set(p, w.roster); return m; }, [wr, season, weeks.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const posOf = (p: string) => (/^[A-Z]{2,3}$/.test(p) ? 'DEF' : playerPositions(players, p)[0] ?? '');
  const rows = useMemo(() => playerTd([...owned.keys()], sub, scoring, posOf, (st) => fantasyPoints(st, scoring)), [owned, sub, scoring, players]); // eslint-disable-line react-hooks/exhaustive-deps
  const keep = rows.filter((r) => r.games >= min && (!pos || r.pos === pos) && r.pts > 0);
  const posAvg = new Map<string, number>(); for (const p of new Set(rows.map((r) => r.pos))) { const x = rows.filter((r) => r.pos === p && r.games >= min && r.pts > 0); if (x.length) posAvg.set(p, x.reduce((t, r) => t + r.share, 0) / x.length); }
  const v = (r: (typeof rows)[number]) => (sort === 'share' ? r.share : sort === 'without' ? r.without : sort === 'freq' ? r.perGame : r.overExpected ?? -99);
  const sorted = [...keep].sort((a, b) => (asc ? -1 : 1) * (v(b) - v(a)));
  const nm = (rid?: number) => (rid == null ? 'Free agent' : shortTeam(sd.teams.find((t) => t.rosterId === rid)?.people ?? []));
  const due = [...keep].filter((r) => r.overExpected != null).sort((a, b) => b.overExpected! - a.overExpected!);
  return (
    <>
      <div className="sob-h"><h2 className="ww-h">GLDL players</h2><span><select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value as 'share')}><option value="share">% of points from TDs</option><option value="without">Points a game without TDs</option><option value="freq">TDs a game</option><option value="over">TDs over expected</option></select> <select aria-label="Minimum games" value={min} onChange={(e) => setMin(Number(e.target.value))}>{[1, 4, 8].map((n) => <option key={n} value={n}>{n}+ games</option>)}</select> <button className="chip" onClick={() => setAsc(!asc)} aria-label="Reverse order">{asc ? '▲' : '▼'}</button></span></div>
      {!sorted.length ? <div className="card empty">No rostered players with stats for these filters.</div> : <div className="card sob-table" role="table">
        <div className="sob-row hd td5" role="row"><span>Player</span><span>TD %</span><span>No-TD avg</span><span>TD/gm</span></div>
        {sorted.slice(0, 40).map((r) => <Link key={r.pid} to={`/explore/player/${r.pid}`} role="row" className="sob-row td5"><span><b>{playerName(players, r.pid)}</b><small>{r.pos} · {nm(owned.get(r.pid))} · {r.withTd} of {plural(r.games, 'game')} with a TD{posAvg.has(r.pos) ? ` · ${r.pos} avg ${pct(posAvg.get(r.pos)!)}` : ''}</small></span><span>{pct(r.share)}</span><span>{whole(r.without)}</span><span>{rate(r.perGame)}</span></Link>)}
      </div>}
      <h2 className="ww-h">Touchdown regression watch</h2>
      <p className="small">Rushing and receiving TDs compared with what their yards usually produce at their position this season.</p>
      <div className="grid g2">
        <div><h3 className="ci-bh">Scored more than expected</h3><div className="card nm-lgl">{due.slice(0, 6).map((r) => <div key={r.pid} className="nm-lg"><span><b>{playerName(players, r.pid)}</b><small>{r.td.by.rush.count + r.td.by.rec.count} TDs on {r.yards} yards · expected {rate(r.expected!)}</small></span><span /><em className="down">+{rate(r.overExpected!)}</em></div>)}{!due.length && <div className="nm-lg"><span>No data</span></div>}</div></div>
        <div><h3 className="ci-bh">Scored fewer than expected</h3><div className="card nm-lgl">{[...due].reverse().slice(0, 6).map((r) => <div key={r.pid} className="nm-lg"><span><b>{playerName(players, r.pid)}</b><small>{r.td.by.rush.count + r.td.by.rec.count} TDs on {r.yards} yards · expected {rate(r.expected!)}</small></span><span /><em className="up">{rate(r.overExpected!)}</em></div>)}{!due.length && <div className="nm-lg"><span>No data</span></div>}</div></div>
      </div>
      <p className="small muted">An estimate: touchdowns swing a lot from year to year, and players far above their yards tend to come back toward it. Red-zone touches show only if Sleeper’s stats include them for these weeks{rows.some((r) => r.rz != null) ? '' : ' (they don’t right now)'}.</p>
    </>
  );
}

function Sim({ games, raw, stats, scoring, keys, sd, allGames, players, weeks }: { games: Game[]; raw: Record<number, import('../lib/sleeper').SMatchup[]>; stats: Map<number, Map<string, Record<string, number>>>; scoring: Record<string, number>; keys: Record<TdGroup, string[]>; sd: import('../lib/model').SeasonData; allGames: Game[]; players: Pl; weeks: number[] }) {
  const [ch, setCh] = useState<Change>({ pass: 0, rush: 0, rec: 0, def: 0 });
  const [pid, setPid] = useState('');
  const [ran, setRan] = useState<Change | null>(null);
  const base = (g: TdGroup) => scoring[keys[g][0]] ?? 0;
  const res = useMemo(() => (ran ? simulate(games, raw, stats, scoring, ran) : null), [ran]); // eslint-disable-line react-hooks/exhaustive-deps
  const topTd = useMemo(() => { const m = new Map<string, number>(); for (const [, s] of stats) for (const [p, st] of s) { const n = (st.pass_td ?? 0) + (st.rush_td ?? 0) + (st.rec_td ?? 0); if (n) m.set(p, (m.get(p) ?? 0) + n); } const rostered = new Set(Object.values(raw).flatMap((ms) => ms.flatMap((m) => m.starters ?? []))); return [...m].filter(([p]) => rostered.has(p)).sort((a, b) => b[1] - a[1]).slice(0, 60); }, [stats, raw]);
  const preset = (c: Change) => { setCh(c); setRan(c); };
  const nm = (rid: number) => teamPeopleLabel(sd.teams.find((t) => t.rosterId === rid)?.people ?? []);
  const rec = (rid: number, k: 'cur' | 'test') => { let w = 0, l = 0, t = 0, pf = 0; for (const g of res ?? []) { if (g.a !== rid && g.b !== rid) continue; const s = g[k]; const mine = g.a === rid ? s[0] : s[1], theirs = g.a === rid ? s[1] : s[0]; pf += mine; if (mine > theirs) w++; else if (mine < theirs) l++; else t++; } return { w, l, t, pf }; };
  const flips = (res ?? []).filter((g) => Math.sign(g.cur[0] - g.cur[1]) !== Math.sign(g.test[0] - g.test[1]));
  // playoff field, only when the whole regular season is in range
  const ctx = ctxFor(sd, allGames);
  const regW = (sd.league.settings.playoff_week_start || 15) - 1;
  const fullReg = ctx.reg.length && ctx.reg.every((g) => weeks.includes(g.weeks[0])) && allGames.filter((g) => g.season === sd.season && g.type === 'regular').every((g) => g.final);
  const fields = res && fullReg ? (() => { const by = new Map(res.map((g) => [g.id, g])); const mod = ctx.reg.map((g) => { const s = by.get(g.id); return s ? { ...g, a: { ...g.a, points: s.test[0] }, b: { ...g.b, points: s.test[1] } } : g; }); return { a: field(ctx), b: field(ctx, mod) }; })() : null;
  return (
    <>
      <h2 className="ww-h">Recalculate without touchdowns</h2>
      <div className="td-presets">
        <button className="chip" onClick={() => preset({ pass: 0, rush: 0, rec: 0, def: 0 })}>All TDs removed</button>
        {GROUPS.map((g) => <button key={g} className="chip" onClick={() => preset({ [g]: 0 })}>{TD_GROUP_LABEL[g]} TDs removed</button>)}
      </div>
      <div className="td-vals">{GROUPS.filter((g) => keys[g].length).map((g) => <label key={g}><span>{TD_GROUP_LABEL[g]} TD (now {base(g)})</span><input type="number" step={0.5} value={ch[g] ?? base(g)} onChange={(e) => setCh({ ...ch, [g]: e.target.value === '' ? undefined : Number(e.target.value) })} /></label>)}</div>
      <label className="ww-team"><span>Also remove one player’s TDs</span><select value={pid} onChange={(e) => setPid(e.target.value)}><option value="">Nobody</option>{topTd.map(([p, n]) => <option key={p} value={p}>{playerName(players, p)} ({n})</option>)}</select></label>
      <button className="btn ds-go" onClick={() => setRan({ ...ch, players: pid ? [pid] : [] })}>Recalculate</button>
      {res && <>
        <p className="sob-say need"><b>Hypothetical.</b> {plural(res.length, 'game')} recalculated; {flips.length} change winner. Yards, catches and everything else stay as scored. Official results don’t change.</p>
        <h3 className="ci-bh">Standings</h3>
        <div className="card sob-table" role="table">
          <div className="sob-row hd td5" role="row"><span>Team</span><span>Actual</span><span>New</span><span>Points</span></div>
          {sd.teams.map((t) => ({ t, a: rec(t.rosterId, 'cur'), b: rec(t.rosterId, 'test') })).sort((x, y) => y.b.w - x.b.w || y.b.pf - x.b.pf).map(({ t, a, b }) => <div key={t.rosterId} role="row" className={`sob-row td5 ${a.w !== b.w ? 'sel' : ''}`}><span><b>{teamPeopleLabel(t.people)}</b></span><span>{a.w}–{a.l}{a.t ? `–${a.t}` : ''}</span><span>{b.w}–{b.l}{b.t ? `–${b.t}` : ''}</span><span>{margin(b.pf - a.pf)}</span></div>)}
        </div>
        {fields ? (() => { const ins = [...fields.b.inKeys].filter((k) => !fields.a.inKeys.has(k)), outs = [...fields.a.inKeys].filter((k) => !fields.b.inKeys.has(k)); return <p className="sob-say">{ins.length ? `Playoffs: ${ins.map((k) => shortTeam(sd.teams.find((t) => t.key === k)!.people)).join(', ')} in; ${outs.map((k) => shortTeam(sd.teams.find((t) => t.key === k)!.people)).join(', ')} out.` : 'Same playoff teams.'}</p>; })() : <p className="small muted">Playoff spots are checked when the range covers the whole finished regular season (weeks 1–{regW}).</p>}
        <h3 className="ci-bh">Games that flip</h3>
        {!flips.length ? <div className="card empty">No winner changes.</div> : <div className="card nm-lgl">{flips.map((g) => <div key={g.id} className="nm-lg"><span><b>Week {g.week}: {shortTeam(sd.teams.find((t) => t.rosterId === g.a)!.people)} vs {shortTeam(sd.teams.find((t) => t.rosterId === g.b)!.people)}</b><small>{scorePair(g.cur[0], g.cur[1])} → {scorePair(g.test[0], g.test[1])}</small></span><span /><em>{nm(g.test[0] > g.test[1] ? g.a : g.b).split(' ')[0]}</em></div>)}</div>}
      </>}
      <p className="small muted">Want to test any other rule? <Link to="/rules?tab=sandbox">Scoring sandbox ›</Link></p>
    </>
  );
}

function How({ keys, scoring }: { keys: Record<TdGroup, string[]>; scoring: Record<string, number> }) {
  return (
    <div className="card sc-how">
      <h3>What counts as a touchdown</h3>
      <p>Touchdown points are every touchdown rule in GLDL’s Sleeper scoring, times the player’s count that week:</p>
      <ul>{GROUPS.map((g) => <li key={g}><b>{TD_GROUP_LABEL[g]}:</b> {keys[g].length ? keys[g].map((k) => `${k} (${scoring[k]})`).join(', ') : 'none in this season’s scoring'}</li>)}</ul>
      <p>Long-touchdown bonuses (like 50+ yards) count with their group. Two-point conversions aren’t touchdowns.</p>
      <h3>Numbers</h3>
      <ul>
        <li><b>Share:</b> touchdown points ÷ all points (starters only for teams).</li>
        <li><b>Without TDs:</b> the same points minus touchdown points.</li>
        <li><b>Wins from touchdowns:</b> take every touchdown away from both lineups and the win becomes a loss.</li>
        <li><b>TDs over expected:</b> rushing + receiving TDs minus yards × that position’s TDs per yard among GLDL players this season. An estimate of luck, not a projection.</li>
      </ul>
      <h3>The simulator</h3>
      <p>Sleeper scoring is linear, so each starter’s score moves by exactly (his touchdowns × the change). Starting lineups stay as set. Results are hypothetical and never touch official scores.</p>
    </div>
  );
}
