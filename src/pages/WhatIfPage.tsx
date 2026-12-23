import { useTabParam, type Params } from '../components/nav';
import { num } from '../lib/format';
import { Link } from 'react-router-dom';
import { useMemo } from 'react';
import { useAll, usePlayers, useSeasonParam } from './exploreData';
import { WhatIf } from './Insights';
import { DIVISIONAL_FROM, teamPeopleLabel, type Team } from '../lib/model';
import { rulesForSeason } from '../data/seasonRules';
import { allPlay, flipGame, medianResults, scheduleSwap, standFrom, withOptimal, type Format, type WGame } from '../lib/whatifPlus';
import { benchFor } from '../lib/scoreRecords';
import { DataStatus } from '../components/ui';
import { DataTable, Skeleton, TeamBadge } from '../components/kit';

type Tab = 'schedules' | 'swap' | 'optimal' | 'median' | 'flip';
const TABS: [Tab, string][] = [['swap', 'Swap schedules'], ['optimal', 'Optimal lineups'], ['median', 'League median & all-play'], ['flip', 'Flip one game'], ['schedules', 'Random schedules']];
const rec = (w: number, l: number, t = 0) => `${w}–${l}${t ? `–${t}` : ''}`;

/** Every What If in one place. Each scenario is computed from real weekly scores and never changes official records. */
export default function WhatIfPage() {
  const all = useAll(); const players = usePlayers();
  const { season, sp, set } = useSeasonParam(all.data);
  const tabKey = useTabParam(); // its own key when the What if page hosts it alongside the other what-ifs
  const tab = (sp.get(tabKey) ?? 'swap') as Tab;
  const format = (sp.get('format') ?? 'actual') as Format;
  const sd = all.data?.seasons.find((s) => s.season === season);
  const sg = all.data?.raw[season];
  const divisional = Number(season) >= DIVISIONAL_FROM && (sd?.teams.length ?? 0) === 10;
  const h2h = rulesForSeason(season).headToHead;

  const base = useMemo(() => {
    if (!all.data || !sd) return null;
    const games: WGame[] = all.data.games.filter((g) => g.season === season && g.type === 'regular' && g.final && g.weeks.length === 1)
      .map((g) => ({ week: g.weeks[0], a: g.a.key, b: g.b.key, aPts: g.a.points, bPts: g.b.points }));
    const keys = sd.teams.map((t) => t.key);
    const div = new Map(sd.teams.map((t) => [t.key, divisional ? t.division : null]));
    return { games, keys, div };
  }, [all.data, sd, season, divisional]);

  const optimal = useMemo(() => {
    const m = new Map<string, number>();
    if (!sd || !sg || !players.data || !base) return null;
    for (const w of new Set(base.games.map((g) => g.week))) for (const x of sg.raw[w] ?? []) {
      const t = sd.teams.find((tt) => tt.rosterId === x.roster_id); const b = benchFor(x, sd.league.roster_positions, players.data);
      if (t && b) m.set(`${w}|${t.key}`, b.optimal);
    }
    return m;
  }, [sd, sg, players.data, base]);

  const team = (k: string) => sd?.teams.find((t) => t.key === k) as Team;
  const nm = (k: string) => teamPeopleLabel(team(k)?.people ?? []);
  const setP = (k: string, v: string | null) => set(k, v);

  return (
    <>
      <div className="pagehead"><div><div className="eyebrow">{season ? `${season} season` : "History"}</div><h1>What If</h1></div><DataStatus states={[all]} /></div>
      <div className="chips" style={{ alignItems: 'center' }}>
        <select aria-label="Season" value={season} onChange={(e) => setP('season', e.target.value)}>{all.data?.seasons.map((s) => <option key={s.season}>{s.season}</option>)}</select>
        {tab !== 'schedules' && tab !== 'swap' && <select aria-label="Playoff format" value={format} onChange={(e) => setP('format', e.target.value === 'actual' ? null : e.target.value)}>
          <option value="actual">{divisional ? 'Actual format: top 3 per division' : 'Actual format'}</option><option value="top6">Top 6 overall</option><option value="top4">Top 4 overall</option>
        </select>}
      </div>
      <div className="chips" role="tablist" aria-label="Scenario" style={{ marginTop: 6 }}>
        {TABS.map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={`chip ${tab === k ? 'on' : ''}`} onClick={() => setP(tabKey, k === 'swap' ? null : k)}>{l}</button>)}
      </div>
      <div style={{ height: 8 }} />
      {tab === 'schedules' ? <WhatIf embedded /> : !base ? <Skeleton rows={8} /> : !base.games.length ? <div className="card empty">No completed regular-season weeks in {season}.</div> : (
        <>
          {tab === 'swap' && <SwapGrid games={base.games} keys={base.keys} nm={nm} team={team} />}
          {tab === 'optimal' && (!optimal ? <div className="card empty">{players.error ? 'Player data didn’t load, so best lineups can’t be worked out.' : 'Loading player data…'}</div> : <OptimalView base={base} optimal={optimal} format={format} divisional={divisional} h2h={h2h} nm={nm} team={team} sp={sp} setP={setP} />)}
          {tab === 'median' && <MedianView base={base} format={format} divisional={divisional} h2h={h2h} nm={nm} team={team} />}
          {tab === 'flip' && <FlipView base={base} format={format} divisional={divisional} h2h={h2h} nm={nm} team={team} sp={sp} setP={setP} />}
        </>
      )}
      <p className="muted" style={{ fontSize: 12, marginTop: 12 }}>Every scenario uses real weekly scores from Sleeper and re-seeds with {rulesForSeason(season).label} tiebreakers. Only the regular season is replayed: playoff games aren’t simulated. Official records never change.</p>
    </>
  );
}

type Base = { games: WGame[]; keys: string[]; div: Map<string, number | null> };
interface VProps { base: Base; format: Format; divisional: boolean; h2h: boolean; nm: (k: string) => string; team: (k: string) => Team }

/** Actual vs scenario, side by side, with who gains and loses most. */
function Compare({ base, scenario, extra, format, divisional, h2h, nm, team, label, extraCols }: VProps & { scenario: WGame[]; extra?: Map<string, { w: number; l: number }>; label: string; extraCols?: { key: string; label: string; value: (k: string) => number | string | null; info?: string }[] }) {
  const a = standFrom(base.keys, base.games, base.div, 'actual', divisional, h2h);
  const s = standFrom(base.keys, scenario, base.div, format, divisional, h2h, extra);
  const rows = base.keys.map((k) => { const A = a.st.get(k)!, S = s.st.get(k)!; return { k, A, S, dw: S.wins - A.wins, seedA: a.seed.get(k)!, seedS: s.seed.get(k)!, inA: a.qualified.has(k), inS: s.qualified.has(k) }; });
  const gain = [...rows].sort((x, y) => y.dw - x.dw)[0], lose = [...rows].sort((x, y) => x.dw - y.dw)[0];
  const changed = rows.filter((r) => r.inA !== r.inS);
  return (
    <>
      <div className="wif-sum">
        {gain && gain.dw > 0 && <div className="card pad"><div className="eyebrow">Gains most</div><b>{nm(gain.k)}</b><span>+{gain.dw} win{gain.dw === 1 ? '' : 's'}</span></div>}
        {lose && lose.dw < 0 && <div className="card pad"><div className="eyebrow">Loses most</div><b>{nm(lose.k)}</b><span>{lose.dw} win{lose.dw === -1 ? '' : 's'}</span></div>}
        <div className="card pad"><div className="eyebrow">Playoff field changes</div><b>{changed.length}</b><span>{changed.length ? changed.map((r) => `${nm(r.k)} ${r.inS ? 'in' : 'out'}`).join(' · ') : 'Same teams qualify'}</span></div>
      </div>
      <DataTable rows={rows} rowKey={(r) => r.k} initial={{ key: 'seedS', dir: 'asc' }} cols={[
        { key: 'team', label: 'Team', value: (r) => nm(r.k), render: (r) => <span className="who"><TeamBadge people={team(r.k).people} size="sm" />{nm(r.k)}{r.dw !== 0 && <span className={r.dw > 0 ? 'up' : 'down'} style={{ marginLeft: 6, fontSize: 12 }}>{r.dw > 0 ? `+${r.dw}` : r.dw}</span>}</span> },
        { key: 'actual', label: 'Actual', num: true, value: (r) => r.A.wins + r.A.ties / 2, render: (r) => rec(r.A.wins, r.A.losses, r.A.ties) },
        { key: 'scen', label: label, num: true, value: (r) => r.S.wins + r.S.ties / 2, render: (r) => <b>{rec(r.S.wins, r.S.losses, r.S.ties)}</b> },
        { key: 'dw', label: 'Change', num: true, value: (r) => r.dw, render: (r) => (r.dw > 0 ? `+${r.dw}` : r.dw || '—') },
        { key: 'seedS', label: 'Seed', num: true, value: (r) => r.seedS, desc: false, render: (r) => <span>{r.seedS}{r.seedS !== r.seedA && <span className="muted"> (was {r.seedA})</span>}</span>, info: format === 'actual' && divisional ? 'Division seed.' : 'Overall rank.' },
        { key: 'po', label: 'Playoffs', value: (r) => Number(r.inS), render: (r) => (r.inS ? <span className="tag conf"> in{!r.inA ? ' · new' : ''}</span> : r.inA ? <span className="tag live"> out</span> : <span className="muted">—</span>), info: 'Under the playoff format chosen above. “New” means the team didn’t make it in real life.' },
        { key: 'pf', label: 'PF', num: true, value: (r) => r.S.pf, render: (r) => num(r.S.pf), hideMobile: true },
        ...(extraCols ?? []).map((c) => ({ key: c.key, label: c.label, value: (r: typeof rows[number]) => c.value(r.k), info: c.info, hideMobile: true })),
      ]} />
    </>
  );
}

function SwapGrid({ games, keys, nm, team }: { games: WGame[]; keys: string[]; nm: (k: string) => string; team: (k: string) => Team }) {
  const grid = useMemo(() => scheduleSwap(games, keys), [games, keys]);
  const order = [...keys].sort((x, y) => grid.get(y)!.get(y)!.w - grid.get(x)!.get(x)!.w);
  const summary = order.map((a) => { const row = [...grid.get(a)!.entries()]; const best = row.reduce((m, x) => (x[1].w > m[1].w ? x : m)), worst = row.reduce((m, x) => (x[1].w < m[1].w ? x : m)); return { a, best, worst, actual: grid.get(a)!.get(a)! }; });
  return (
    <>
      <p className="muted" style={{ fontSize: 13, marginTop: 0 }}>Each row is a team’s real weekly scores; each column is another team’s schedule. A cell is the record that team would have had playing that schedule. The diagonal (outlined) is what actually happened. Green is the best schedule for that row, red the worst.</p>
      <div className="tbl-wrap card"><table className="tbl swapg">
        <thead><tr><th>Scores of ↓ / schedule of →</th>{order.map((b) => <th key={b} className="num"><TeamBadge people={team(b).people} size="sm" /></th>)}</tr></thead>
        <tbody>{order.map((a) => { const row = grid.get(a)!; const ws = order.map((b) => row.get(b)!.w); const hi = Math.max(...ws), lo = Math.min(...ws);
          return <tr key={a}><td className="mgr"><Link to={`/team/${team(a).season}/${team(a).rosterId}`} className="who" style={{ color: 'inherit' }}><TeamBadge people={team(a).people} size="sm" />{nm(a)}</Link></td>{order.map((b) => { const r = row.get(b)!; return <td key={b} className={`num ${a === b ? 'diag' : ''} ${r.w === hi && hi !== lo ? 'best' : r.w === lo && hi !== lo ? 'worst' : ''}`} title={`${nm(a)} with ${nm(b)}’s schedule: ${rec(r.w, r.l, r.t)}`}>{rec(r.w, r.l, r.t)}</td>; })}</tr>; })}</tbody>
      </table></div>
      <div className="wif-list">{summary.map((x) => (
        <div key={x.a} className="card pad small"><b>{nm(x.a)}</b>: actual {rec(x.actual.w, x.actual.l, x.actual.t)}. Best with {nm(x.best[0])}’s schedule ({rec(x.best[1].w, x.best[1].l, x.best[1].t)}), worst with {nm(x.worst[0])}’s ({rec(x.worst[1].w, x.worst[1].l, x.worst[1].t)}).</div>
      ))}</div>
    </>
  );
}

function OptimalView(p: VProps & { optimal: Map<string, number>; sp: Params; setP: (k: string, v: string | null) => void }) {
  const who = p.sp.get('who') ?? 'all';
  const scen = withOptimal(p.base.games, p.optimal, who);
  const missing = p.base.games.filter((g) => !p.optimal.has(`${g.week}|${g.a}`) || !p.optimal.has(`${g.week}|${g.b}`)).length;
  const left = (k: string) => p.base.games.reduce((t, g) => t + (g.a === k ? (p.optimal.get(`${g.week}|${k}`) ?? g.aPts) - g.aPts : g.b === k ? (p.optimal.get(`${g.week}|${k}`) ?? g.bPts) - g.bPts : 0), 0);
  return (
    <>
      <div className="chips" style={{ alignItems: 'center' }}>
        <select aria-label="Whose lineups" value={who} onChange={(e) => p.setP('who', e.target.value === 'all' ? null : e.target.value)}>
          <option value="all">Every team starts its best lineup</option>{p.base.keys.map((k) => <option key={k} value={k}>Only {p.nm(k)} starts its best lineup</option>)}
        </select>
      </div>
      <p className="muted" style={{ fontSize: 13 }}>The best legal lineup each week from the players on that roster, using Sleeper’s points. {who === 'all' ? 'Everyone gets perfect lineups, so this shows who built the deepest rosters.' : `Only ${p.nm(who)} gets perfect lineups; everyone else keeps their real scores. This shows what start/sit calls cost.`}{missing ? ` ${missing} game${missing === 1 ? '' : 's'} had no player data and keep real scores.` : ''}</p>
      <Compare {...p} scenario={scen} label="Optimal" extraCols={[{ key: 'left', label: 'Pts left', value: (k) => Math.round(left(k) * 10) / 10, info: 'Season points the real lineups left on the bench.' }]} />
    </>
  );
}

function MedianView(p: VProps) {
  const med = medianResults(p.base.games), ap = allPlay(p.base.games);
  return (
    <>
      <p className="muted" style={{ fontSize: 13, marginTop: 0 }}>A common league format: besides your matchup, you get a second result each week for finishing above (win) or below (loss) the league’s median score. All-play is your record if you played every team every week, the purest measure of how you scored.</p>
      <Compare {...p} scenario={p.base.games} extra={med} label="With median" extraCols={[
        { key: 'ap', label: 'All-play', value: (k) => { const r = ap.get(k); return r ? rec(r.w, r.l, r.t) : '—'; }, info: 'Record against every other team’s score, every week.' },
        { key: 'apct', label: 'All-play %', value: (k) => { const r = ap.get(k); return r ? Math.round(((r.w + r.t / 2) / Math.max(1, r.w + r.l + r.t)) * 1000) / 10 : null; } },
      ]} />
    </>
  );
}

function FlipView(p: VProps & { sp: Params; setP: (k: string, v: string | null) => void }) {
  const weeks = [...new Set(p.base.games.map((g) => g.week))].sort((a, b) => a - b);
  const week = Number(p.sp.get('fw') ?? weeks[weeks.length - 1]);
  const wk = p.base.games.filter((g) => g.week === week);
  const gameKey = p.sp.get('fg') ?? wk[0]?.a ?? '';
  const g = wk.find((x) => x.a === gameKey || x.b === gameKey) ?? wk[0];
  const scen = g ? flipGame(p.base.games, week, g.a) : p.base.games;
  const winner = g ? (g.aPts >= g.bPts ? g.a : g.b) : '';
  return (
    <>
      <div className="chips" style={{ alignItems: 'center' }}>
        <select aria-label="Week" value={week} onChange={(e) => { p.setP('fw', e.target.value); p.setP('fg', null); }}>{weeks.map((w) => <option key={w} value={w}>Week {w}</option>)}</select>
        <select aria-label="Game" value={g?.a ?? ''} onChange={(e) => p.setP('fg', e.target.value)}>{wk.map((x) => <option key={x.a} value={x.a}>{p.nm(x.a)} {num(x.aPts)} – {num(x.bPts)} {p.nm(x.b)}</option>)}</select>
      </div>
      {g && <p className="muted" style={{ fontSize: 13 }}>What if <b>{p.nm(winner === g.a ? g.b : g.a)}</b> had won instead of {p.nm(winner)}? Points stay as scored; only the win and loss change hands. Seeds and playoff spots below are re-worked from there.</p>}
      <Compare {...p} scenario={scen} label="Flipped" />
    </>
  );
}
