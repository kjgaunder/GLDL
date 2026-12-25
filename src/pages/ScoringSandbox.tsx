import { liveParams } from '../lib/query';
// Rule sandbox (4.3; was the scoring sandbox): stack one to five changes (any scoring setting Sleeper offers, plus the
// league rules that can be replayed exactly: playoff teams, divisions, the head-to-head tie-breaker) and see which past
// games, standings and playoff spots would change.
// Preview only: recalculated in this browser from Sleeper's stats; official scores never change.
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useLeague } from '../lib/context';
import { useAll, usePlayers } from './exploreData';
import { playerName, playerPositions } from '../lib/allData';
import { sleeper, type SMatchup, type SStatLine } from '../lib/sleeper';
import { teamPeopleLabel, regularWeeks, DIVISIONAL_FROM, type SeasonData, shortLabel } from '../lib/model';
import { ALL_RULES, noEffect, flips, MAX_CHANGES, moreText, parseMore, neighbours, playerMoves, playerTable, ruleGroup, ruleLabel, sandbox, savedTests, saveTests, winnerOf, type PlayerMove, type SavedTest, type SGame } from '../lib/sandbox';
import { altSeason } from '../lib/altSeason';
import { AltAwards, AltPlayoffs, AltRecords, AltSummary, AltTeams } from './AltSeason';
import { scenario, type OTeam } from '../lib/odds';
import { rulesForSeason } from '../data/seasonRules';
import { usePageTab, useParamKey, useResetParams, useTabParam } from '../components/nav';
import { DataStatus, matchupLink } from '../components/ui';
import { Skeleton, TeamBadge } from '../components/kit';
import { margin, num, projGap, vsScore } from '../lib/format';

const sgn = (x: number) => `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x).toFixed(2)}`;

export default function ScoringSandbox() {
  const all = useAll();
  const [sp, setSp] = useSearchParams();
  const [tab, bar] = usePageTab([{ key: 'test', label: 'Rule test' }, { key: 'ranks', label: 'Player ranks' }, { key: 'stand', label: 'Standings' }, { key: 'post', label: 'Playoffs' }, { key: 'teams', label: 'Teams' }, { key: 'records', label: 'Records' }, { key: 'awards', label: 'Awards' }, { key: 'saved', label: 'Saved tests' }]);
  // on the Rules page its tab and filters get its prefix (sbx-tab, sbx-rule…); the season stays shared
  const K = useParamKey(); const tabKey = useTabParam(); const reset = useResetParams(K);
  const addr = (k: string) => (k === 'tab' ? tabKey : K(k));
  const set = (k: string, v: string | null) => setSp((p) => { const n = liveParams(p); if (v == null) n.delete(addr(k)); else n.set(addr(k), v); return n; }, { replace: true });
  const seasons = (all.data?.seasons ?? []).filter((s) => Object.values(all.data!.raw[s.season]?.raw ?? {}).some((ms) => ms.some((m) => (m.starters ?? []).length)));
  const season = sp.get(K('season')) ?? seasons[0]?.season ?? '';
  const sd = seasons.find((s) => s.season === season);
  const [result, setResult] = useState<{ key: string; from: number; to: number; more: string; upTo: number; games: SGame[]; season: string; missing: number[]; stats: Map<number, SStatLine[]>; /** the playoff weeks' stats, for the alternate playoffs */ post: Map<number, SStatLine[]>; test: Record<string, number> } | null>(null);
  const [rankPos, setRankPos] = useState('QB');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const h2hP = sp.get(K('h2h')), alt = useMemo(() => {
    if (!result || !all.data || !sd || result.season !== season) return null;
    return altSeason(all.data, season, new Map([...result.stats, ...result.post]), sd.league.scoring_settings ?? {}, result.test, { upTo: result.upTo, headToHead: h2hP === 'on' ? true : h2hP === 'off' ? false : undefined });
  }, [result, all.data, sd, season, h2hP]);
  const { current } = useLeague();
  if (!all.data || !sd) return <><Head /><Skeleton rows={4} h={60} /></>;
  const scoring = sd.league.scoring_settings ?? {};
  // Sleeper's own order: its headings, then its rows (4.4); anything the league has that the list doesn't name goes last
  const keys = [...new Set([...ALL_RULES(), ...Object.keys(scoring)])];
  const key = sp.get(K('rule')) && keys.includes(sp.get(K('rule'))!) ? sp.get(K('rule'))! : keys.includes('def_forced_punts') ? 'def_forced_punts' : keys[0];
  const raw = all.data.raw[season]?.raw ?? {};
  const regW = regularWeeks(sd.league);
  const doneW = all.data.games.filter((g) => g.season === season && g.type === 'regular' && g.final).map((g) => g.weeks[0]);
  const lastW = Math.max(0, ...doneW);
  const upTo = Math.min(Number(sp.get(K('upto')) ?? lastW), lastW);
  const toStr = sp.get(K('to')) ?? '0';
  const to = Number(toStr);
  const more = parseMore(sp.get(K('more'))).filter(([k]) => k !== key && keys.includes(k));
  const setMore = (m: [string, number][]) => set('more', m.length ? moreText(m) : null);
  // league rules that replay exactly from the same games: 'as' means as the season was played
  const divisional = Number(sd.season) >= DIVISIONAL_FROM;
  const LR = { divs: sp.get(K('divs')) === 'off' && divisional ? 'off' as const : 'as' as const, cut: Number(sp.get(K('cut'))) || null, h2h: (['on', 'off'].includes(sp.get(K('h2h')) ?? '') ? sp.get(K('h2h')) : 'as') as 'as' | 'on' | 'off' };
  const ruleCount = Number(LR.divs !== 'as') + Number(LR.cut != null) + Number(LR.h2h !== 'as');
  const used = 1 + more.length + ruleCount, room = MAX_CHANGES - used;
  const run = async (k = key, val = to, u = upTo) => {
    setBusy(true); setErr(null);
    try {
      const weeks = Array.from({ length: Math.min(u, regW) }, (_, i) => i + 1);
      const later = u >= regW ? [...new Set(all.data!.games.filter((g) => g.season === season && g.type !== 'regular' && g.final).flatMap((g) => g.weeks))] : [];
      const lines = await Promise.all(weeks.map((w) => sleeper.weekStats(season, w).then((r) => r.data).catch(() => [] as SStatLine[])));
      const post = new Map(await Promise.all(later.map((w) => sleeper.weekStats(season, w).then((r) => [w, r.data] as const).catch(() => [w, [] as SStatLine[]] as const))));
      const byW = new Map(weeks.map((w, i) => [w, lines[i]]));
      const have = weeks.filter((_, i) => lines[i].length);
      if (!have.length) throw new Error('Sleeper’s weekly stats didn’t load.');
      setResult({ key: k, from: scoring[k] ?? 0, to: val, more: moreText(more), upTo: u, games: sandbox(raw, byW, scoring, k, val, have, Object.fromEntries(more)).filter((g) => g.cur[0] + g.cur[1] > 0), season, missing: [...weeks.filter((w) => !have.includes(w)), ...later.filter((w) => !post.get(w)?.length)], post, stats: new Map(have.map((w) => [w, byW.get(w)!])), test: { ...scoring, ...Object.fromEntries(more), [k]: val } });
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  const nm = (rid: number) => teamPeopleLabel(sd.teams.find((t) => t.rosterId === rid)?.people ?? []);
  const stale = result && (result.key !== key || result.to !== to || result.more !== moreText(more) || result.upTo !== upTo || result.season !== season);
  return (
    <>
      <Head />
      <DataStatus states={[all]} />
      {bar}
      <div className="pp-sel">
        <select aria-label="Season" value={season} onChange={(e) => { setResult(null); reset({ season: e.target.value, tab, rule: null, to: null, upto: null }); }}>{seasons.map((s) => <option key={s.season} value={s.season}>Season {s.season}</option>)}</select>
        <select aria-label="Weeks" value={upTo} onChange={(e) => set('upto', e.target.value)}>{Array.from({ length: lastW }, (_, i) => lastW - i).map((w) => <option key={w} value={w}>Weeks 1–{w}</option>)}</select>
      </div>
      {tab === 'saved' ? <Saved onLoad={(t) => { reset({ season: t.season, rule: t.key, to: String(t.to), upto: String(t.weeks), tab: 'test' }); setResult(null); }} />
        : <>
          {tab === 'test' && <>
            <h2 className="ww-h">Change up to five rules</h2>
            <p className="muted small" style={{ marginTop: 0 }}>{used} of {MAX_CHANGES} changes used. Every scoring option in Sleeper is here ({keys.length} of them), under Sleeper’s own headings and in its order, including ones the league doesn’t use today (those start at 0).</p>
            <select className="sb-rule" aria-label="Scoring rule" value={key} onChange={(e) => { set('rule', e.target.value); set('to', String(scoring[e.target.value] ?? 0)); }}>
              {[...new Set(keys.map(ruleGroup))].map((g) => <optgroup key={g} label={g}>{keys.filter((k) => ruleGroup(k) === g).map((k) => <option key={k} value={k}>{g} · {ruleLabel(k)}</option>)}</optgroup>)}
            </select>
            {[key, ...more.map(([k]) => k)].some(noEffect) && <p className="notice small">The league starts no individual defensive players, so an IDP rule can’t change any score. It is listed because Sleeper has it.</p>}
            <div className="lk-cards sb-vals"><div><span>Current</span><b>{sgn(scoring[key] ?? 0)}</b></div><div><span>Test</span><input type="number" step="0.05" value={toStr} onChange={(e) => set('to', e.target.value)} aria-label="Test value" /></div></div>
            {more.map(([k, v], i) => (
              <div key={i} className="sb-more">
                <select aria-label={`Scoring rule ${i + 2}`} value={k} onChange={(e) => setMore(more.map((x, j) => (j === i ? [e.target.value, scoring[e.target.value] ?? 0] as [string, number] : x)))}>{[...new Set(keys.map(ruleGroup))].map((g) => <optgroup key={g} label={g}>{keys.filter((x) => ruleGroup(x) === g && (x === k || (x !== key && !more.some(([m]) => m === x)))).map((x) => <option key={x} value={x}>{g} · {ruleLabel(x)}</option>)}</optgroup>)}</select>
                <span className="small muted">now {sgn(scoring[k] ?? 0)}</span>
                <input type="number" step="0.05" value={v} onChange={(e) => setMore(more.map((x, j) => (j === i ? [k, Number(e.target.value)] as [string, number] : x)))} aria-label={`Test value ${i + 2}`} />
                <button className="chip" onClick={() => setMore(more.filter((_, j) => j !== i))} aria-label="Remove this change">✕</button>
              </div>
            ))}
            {room > 0 && <button className="chip" onClick={() => { const next = keys.find((x) => x !== key && !more.some(([m]) => m === x)); if (next) setMore([...more, [next, scoring[next] ?? 0]]); }}>+ Add another scoring change</button>}
            <h3 className="ta-h">League rules</h3>
            <div className="sb-rules">
              <label>Playoff teams{divisional && LR.divs === 'as' ? ' per division' : ''} <select value={LR.cut ?? ''} onChange={(e) => set('cut', e.target.value || null)} disabled={room <= 0 && LR.cut == null}><option value="">As played</option>{[1, 2, 3, 4, 5, 6, 7, 8].filter((n) => n < sd.teams.length).map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
              {divisional && <label>Divisions <select value={LR.divs} onChange={(e) => set('divs', e.target.value === 'off' ? 'off' : null)} disabled={room <= 0 && LR.divs === 'as'}><option value="as">As played</option><option value="off">Off: one table</option></select></label>}
              <label>Head-to-head tie-breaker <select value={LR.h2h} onChange={(e) => set('h2h', e.target.value === 'as' ? null : e.target.value)} disabled={room <= 0 && LR.h2h === 'as'}><option value="as">As played</option><option value="on">On</option><option value="off">Off</option></select></label>
            </div>
            <p className="muted small">League rules show on the Standings tab. Roster size, waiver, trade and draft rules aren’t here: nobody can know which moves managers would have made under them.</p>
            <button className="ww-sleeper sb-run" onClick={() => void run()} disabled={busy}>{busy ? 'Recalculating…' : 'Recalculate season'}</button>
            {err && <p className="notice small">{err}</p>}
          </>}
          {!result ? (tab === 'test' ? null : <div className="card empty">Run a rule test first, then this page shows the season under your rules. <button className="linkbtn" onClick={() => set('tab', null)}>Go to the rule test ›</button></div>)
            : <>{stale && <p className="notice small">The settings changed since this run. Tap Recalculate to update.</p>}
              {result.missing.length > 0 && <p className="notice small">Sleeper had no stats for week{result.missing.length > 1 ? 's' : ''} {result.missing.join(', ')}, so {result.missing.length > 1 ? 'they were' : 'it was'} left out.</p>}
              {tab === 'test' && alt && <AltSummary alt={alt} sd={sd} go={(t) => { set('tab', t); window.scrollTo(0, 0); }} />}
              {tab === 'test' && <Movers stats={result.stats} scoring={scoring} test={result.test} raw={raw} sd={sd} season={season} onAll={(p) => { setRankPos(p); set('tab', 'ranks'); }} />}
              {tab === 'ranks' && <Ranks stats={result.stats} scoring={scoring} test={result.test} raw={raw} sd={sd} season={season} pos={rankPos} setPos={setRankPos} />}
              {tab === 'post' && alt && <AltPlayoffs alt={alt} sd={sd} special={LR.divs !== 'as' || LR.cut != null} />}
              {tab === 'teams' && alt && <AltTeams key={season} alt={alt} sd={sd} />}
              {tab === 'records' && alt && <AltRecords alt={alt} sd={sd} />}
              {tab === 'awards' && alt && <AltAwards alt={alt} sd={sd} all={all.data} nflSeason={current.data?.season ?? season} />}
              {tab === 'test' && <Flips r={result} nm={nm} season={season} onSave={() => { const t: SavedTest = { id: String(Date.now()), season, key: result.key, from: result.from, to: result.to, weeks: result.upTo, flips: flips(result.games).length, at: new Date().toISOString().slice(0, 10) }; saveTests([t, ...savedTests()]); }} set={set} />
}
              {tab === 'stand' && <Standings r={result} sd={sd} nm={nm} LR={LR} />}</>}
          <p className="muted small center">Preview only · Official scores stay unchanged. Every number starts from the real {season} score and adds only what your changes do. Lineups, trades and pickups stay as they really happened.</p>
        </>}
    </>
  );
}

function Head() { return <div className="pagehead"><div><div className="eyebrow"><Link to="/rules">League tools</Link></div><h1>Rule sandbox</h1></div></div>; }

/** The change, always agreeing with the two totals shown; a change too small to show in them gets its decimals. */
const gap = (a: number, b: number) => { const g = projGap(a, b); return Number.isFinite(Number(g)) ? g : margin(Math.abs(b - a)); };
const POS = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'];
interface TestData { stats: Map<number, SStatLine[]>; scoring: Record<string, number>; test: Record<string, number>; raw: Record<number, SMatchup[]>; sd: SeasonData; season: string }
/** Everything the player lists share: who started when, whose he was in the last week tested, and every player's place. */
function useTest({ stats, scoring, test, raw, sd }: TestData) {
  const players = usePlayers().data;
  const { started, owner } = useMemo(() => {
    const started = new Set<string>(), owner = new Map<string, number>();
    const weeks = [...stats.keys()].sort((a, b) => a - b), last = weeks[weeks.length - 1];
    for (const w of weeks) for (const m of raw[w] ?? []) { for (const p of m.starters ?? []) started.add(`${w}|${p}`); if (w === last) for (const p of m.players ?? []) owner.set(p, m.roster_id); }
    return { started, owner };
  }, [stats, raw]);
  const table = useMemo(() => playerTable(stats, scoring, test, (pid) => playerPositions(players, pid)[0]), [stats, scoring, test, players]);
  const teamOf = (pid: string) => sd.teams.find((x) => x.rosterId === owner.get(pid));
  return { players, started, table, teamOf };
}
const Who = ({ team }: { team: SeasonData['teams'][number] | undefined }) => (team ? <><TeamBadge people={team.people} size="sm" /> {shortLabel(teamPeopleLabel(team.people))}</> : <>Not on a team</>);
/** Places gained or lost at his position. */
const Moved = ({ m }: { m: PlayerMove }) => { const d = m.rank[0] - m.rank[1]; return <span className={`sb-mv ${d > 0 ? 'up' : d < 0 ? 'down' : ''}`}>{d > 0 ? `▲ ${d}` : d < 0 ? `▼ ${-d}` : '–'}<span className="sr-only">{d > 0 ? ' places up' : d < 0 ? ' places down' : ' same place'}</span></span>; };

/** The players a rule test moves most, up and down: everyone in the NFL, or only the points that counted in GLDL lineups. */
function Movers({ onAll, ...data }: TestData & { onAll: (pos: string) => void }) {
  const { stats, scoring, test, season } = data;
  const { players, started, table, teamOf } = useTest(data);
  const [who, setWho] = useState<'all' | 'started'>('all');
  const [pos, setPos] = useState('');
  const [n, setN] = useState(5);
  const [open, setOpen] = useState<string | null>(null); // whose new neighbours are showing
  const place = useMemo(() => new Map(table.map((m) => [m.pid, m])), [table]);
  const moves = useMemo(() => playerMoves(stats, scoring, test, (pid) => playerPositions(players, pid)[0], who === 'started' ? started : undefined), [stats, scoring, test, players, who, started]);
  const list = moves.filter((m) => !pos || m.pos === pos), up = list.filter((m) => m.diff > 0), down = list.filter((m) => m.diff < 0).reverse();
  const side = (title: string, rows: typeof list, none: string) => (
    <div>
      <h3 className="ta-h">{title}{rows.length > 0 && <small className="muted"> {rows.length} player{rows.length === 1 ? '' : 's'}</small>}</h3>
      {!rows.length ? <div className="card empty">{none}</div> : <ol className="card sb-pl">
        {rows.slice(0, n).map((m, i) => { const at = place.get(m.pid) ?? m, on = open === m.pid; return (
          <li key={m.pid} className={on ? 'open' : ''}>
            <i>{i + 1}</i>
            <div><Link to={`/explore/player/${m.pid}?tab=stats&season=${season}`}><b>{playerName(players, m.pid)}</b></Link> <em>{m.pos}</em>
              <small><Who team={teamOf(m.pid)} /></small></div>
            <span className="sb-pl-t">{num(m.now)} → {num(m.test)}</span>
            <strong className={m.diff > 0 ? 'up' : 'down'}>{m.diff > 0 ? '+' : '−'}{gap(m.now, m.test)}</strong>
            <button className="sb-rk" onClick={() => setOpen(on ? null : m.pid)} aria-expanded={on}>{at.rank[0] === at.rank[1] ? `Stays ${m.pos}${at.rank[1]}` : `${m.pos}${at.rank[0]} → ${m.pos}${at.rank[1]}`} <span aria-hidden="true">{on ? '▲' : '▼'}</span></button>
            {on && <div className="sb-near">
              <p className="small muted">Around him under your rules, on season totals</p>
              {neighbours(table, m.pid).map((x) => <div key={x.pid} className={x.pid === m.pid ? 'me' : ''}><b>{x.pos}{x.rank[1]}</b><span><Link to={`/explore/player/${x.pid}?tab=stats&season=${season}`}>{playerName(players, x.pid)}</Link><small>was {x.pos}{x.rank[0]}{table.some((y) => y !== x && y.pos === x.pos && y.test === x.test) ? ` · tied at ${x.pos}${x.rank[1]}` : ''}</small></span><span>{num(x.test)}</span></div>)}
              <button className="linkbtn" onClick={() => onAll(m.pos)}>Every {m.pos} in the new order ›</button>
            </div>}
          </li>); })}
      </ol>}
    </div>
  );
  return (
    <section>
      <div className="sechead"><h2>Biggest movers</h2><select aria-label="Position" value={pos} onChange={(e) => setPos(e.target.value)}><option value="">All positions</option>{POS.map((p) => <option key={p} value={p}>{p}</option>)}</select></div>
      <div className="chips" role="tablist" aria-label="Which points" style={{ marginBottom: 4 }}>
        <button role="tab" aria-selected={who === 'all'} className={`chip ${who === 'all' ? 'on' : ''}`} onClick={() => setWho('all')}>Every player</button>
        <button role="tab" aria-selected={who === 'started'} className={`chip ${who === 'started' ? 'on' : ''}`} onClick={() => setWho('started')}>Only when started</button>
      </div>
      <p className="muted small" style={{ margin: '0 0 6px' }}>{who === 'all' ? 'Every point he scored in these weeks.' : 'Only the weeks he was in a GLDL lineup.'} Total now → total with your changes. Tap his rank to see who he’d be next to.</p>
      <div className="sb-move">{side('Gain the most', up, 'Nobody gains points.')}{side('Lose the most', down, 'Nobody loses points.')}</div>
      <div className="chips">{(up.length > 5 || down.length > 5) && <button className="chip" onClick={() => setN(n === 5 ? 25 : 5)}>{n === 5 ? 'Show 25 each' : 'Show 5 each'}</button>}<button className="chip" onClick={() => onAll(pos || 'QB')}>All player ranks ›</button></div>
    </section>
  );
}

/** The whole player list as it would have finished under the test, a position at a time or everyone together. */
function Ranks({ pos, setPos, ...data }: TestData & { pos: string; setPos: (p: string) => void }) {
  const { players, table, teamOf } = useTest(data);
  const [n, setN] = useState(50);
  const rows = pos ? table.filter((m) => m.pos === pos) : table;
  const was = useMemo(() => new Map([...table].sort((a, b) => b.now - a.now || b.test - a.test).map((m, i) => [m.pid, i + 1])), [table]);
  return (
    <section>
      <div className="sechead"><h2>Player ranks</h2><select aria-label="Position" value={pos} onChange={(e) => { setPos(e.target.value); setN(50); }}><option value="">All positions</option>{POS.map((p) => <option key={p} value={p}>{p}</option>)}</select></div>
      <p className="muted small" style={{ margin: '0 0 6px' }}>Everyone’s place under your rules, on total points in the weeks tested. The arrow is how many places he moved.</p>
      <ol className="card sb-pl sb-all">
        {rows.slice(0, n).map((m, i) => { const rank: [number, number] = pos ? m.rank : [was.get(m.pid)!, i + 1]; return (
          <li key={m.pid}>
            <i>{rank[1]}</i>
            <div><Link to={`/explore/player/${m.pid}?tab=stats&season=${data.season}`}><b>{playerName(players, m.pid)}</b></Link> {!pos && <em>{m.pos}</em>}
              <small><Who team={teamOf(m.pid)} /> · was {pos}{rank[0]}</small></div>
            <span className="sb-pl-t">{num(m.now)} → {num(m.test)}</span>
            <Moved m={{ ...m, rank }} />
          </li>); })}
      </ol>
      {rows.length > n && <button className="chip" style={{ marginTop: 8 }} onClick={() => setN(n + 50)}>Show 50 more</button>}
    </section>
  );
}

function Flips({ r, nm, season, onSave, set }: { r: { key: string; from: number; to: number; more?: string; games: SGame[] }; nm: (rid: number) => string; season: string; onSave: () => void; set: (k: string, v: string | null) => void }) {
  const [team, setTeam] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const fl = flips(r.games);
  const teams = new Set(fl.flatMap((g) => [g.a, g.b]));
  const shown = fl.filter((g) => !team || g.a === Number(team) || g.b === Number(team));
  const avg = r.games.length ? r.games.reduce((s, g) => s + Math.abs(g.test[0] - g.cur[0]) + Math.abs(g.test[1] - g.cur[1]), 0) / (r.games.length * 2) : 0;
  const f = (s: string) => shortLabel(s);
  return (
    <>
      <div className="sechead"><h2>Results that flip</h2><select aria-label="Team" value={team} onChange={(e) => setTeam(e.target.value)}><option value="">Everyone</option>{[...new Set(r.games.flatMap((g) => [g.a, g.b]))].map((t) => <option key={t} value={t}>{nm(t)}</option>)}</select></div>
      <div className="lk-cards"><div><b>{fl.length} of {r.games.length}</b><span>games</span></div><div><b>{teams.size}</b><span>teams affected</span></div><div><b>{margin(avg)}</b><span>avg change per team</span></div></div>
      {shown.map((g) => { const id = `${g.week}-${g.mid}`; const o = open === id || (open == null && g === shown[0]); const wc = winnerOf(g.cur), wt = winnerOf(g.test); const before = Math.abs(g.cur[0] - g.cur[1]), after = Math.abs(g.test[0] - g.test[1]); return (
        <div key={id} className={`card sb-flip ${o ? 'open' : ''}`}>
          <button className="ro-p-h" onClick={() => setOpen(o ? '' : id)} aria-expanded={o}><b>Week {g.week} · {f(nm(g.a))} vs {f(nm(g.b))}</b><span>{o ? '▲' : '▼'}</span></button>
          {o && <div className="ro-p-b">
            <div className="sb-tbl"><div className="head"><span>Manager</span><span>Current</span><span>Test</span></div>
              {[0, 1].map((i) => <div key={i}><span>{nm(i ? g.b : g.a)}</span><span className={wc === i ? 'win' : ''}>{vsScore(g.cur[i], g.cur[1 - i])}</span><span className={wt === i ? 'win' : ''}>{vsScore(g.test[i], g.test[1 - i])}</span></div>)}</div>
            <p className="small">{f(nm(g.a))}’s starters: {g.stat[0]} {ruleLabel(r.key).toLowerCase()}. {f(nm(g.b))}’s: {g.stat[1]}.</p>
            <div className="mr-call"><b>{wt === -1 ? `A ${margin(before)}-point ${f(nm(wc === 0 ? g.a : g.b))} win becomes a tie.` : wc === -1 ? `A tie becomes a ${margin(after)}-point ${f(nm(wt === 0 ? g.a : g.b))} win.` : `A ${margin(before)}-point win for ${f(nm(wc === 0 ? g.a : g.b))} becomes a ${margin(after)}-point loss.`}</b>{wt !== -1 && wc !== -1 && <span>{f(nm(wt === 0 ? g.a : g.b))} wins instead.</span>}</div>
            <Link to={matchupLink(season, g.week, g.mid)}>View scoring plays ›</Link>
          </div>}
        </div>); })}
      {!fl.length && <div className="card empty">{r.more ? `No game changes winner with these ${r.more.split(',').length + 1} scoring changes.` : `No game changes winner with ${ruleLabel(r.key)} at ${sgn(r.to)} instead of ${sgn(r.from)}.`}</div>}
      <div className="ex-links row"><button className="linkbtn" onClick={() => set('tab', 'stand')}>Compare standings ›</button><button className="linkbtn" onClick={() => { onSave(); setSaved(true); }}>{saved ? 'Saved ✓' : 'Save this test'}</button></div>
    </>
  );
}

function Standings({ r, sd, nm, LR }: { r: { games: SGame[] }; sd: SeasonData; nm: (rid: number) => string; LR: { divs: 'as' | 'off'; cut: number | null; h2h: 'as' | 'on' | 'off' } }) {
  const divisional = Number(sd.season) >= DIVISIONAL_FROM, tDiv = divisional && LR.divs === 'as'; // the test column can drop divisions
  const key = (rid: number) => sd.teams.find((t) => t.rosterId === rid)!.key;
  const teams: OTeam[] = sd.teams.map((t) => ({ key: t.key, div: divisional ? t.division ?? 1 : 1, ppg: 100, sd: 20 }));
  const h2h = rulesForSeason(sd.season).headToHead;
  const cur = scenario(teams, r.games.map((g) => ({ a: key(g.a), b: key(g.b), aPts: g.cur[0], bPts: g.cur[1] })), [], {}, h2h);
  const tTeams: OTeam[] = tDiv ? teams : teams.map((t) => ({ ...t, div: 1 }));
  const tst = scenario(tTeams, r.games.map((g) => ({ a: key(g.a), b: key(g.b), aPts: g.test[0], bPts: g.test[1] })), [], {}, LR.h2h === 'as' ? h2h : LR.h2h === 'on');
  const cut = divisional ? 3 : sd.league.settings.playoff_teams || 4;
  const tCut = LR.cut ?? (tDiv ? 3 : divisional ? 6 : cut); // with divisions off, the same six playoff spots in one table
  const divs = tDiv ? [...new Set(teams.map((t) => t.div))].sort() : [1];
  const inNow = (k: string) => cur.seedOf.get(k)! <= cut, inTest = (k: string) => tst.seedOf.get(k)! <= tCut;
  return (
    <>
      {divs.map((d) => (
        <section key={d} className="card mr-tbl" style={{ marginTop: 10 }}>
          {divs.length > 1 && <div className="ex-team-h">Division {d}</div>}
          <div className="mr-row head sb4"><span>Manager</span><span>Current</span><span>Test</span><span>Seed</span></div>
          {sd.teams.filter((t) => (tDiv ? t.division ?? 1 : 1) === d).sort((a, b) => tst.seedOf.get(a.key)! - tst.seedOf.get(b.key)!).map((t) => { const c = cur.st.get(t.key)!, s = tst.st.get(t.key)!; const cs = cur.seedOf.get(t.key)!, ts = tst.seedOf.get(t.key)!; return (
            <div key={t.key} className={`mr-row sb4 ${cs !== ts ? 'me' : ''}`}><span>{nm(t.rosterId)}</span><span>{c.wins}–{c.losses}</span><span>{s.wins}–{s.losses}</span><span>{ts}{cs !== ts ? ` (was ${cs})` : ''}{inNow(t.key) !== inTest(t.key) ? (inTest(t.key) ? ' ↑ in' : ' ↓ out') : ''}</span></div>); })}
        </section>
      ))}
      <p className="muted small">As played, the top {cut}{divisional ? ' per division' : ''} make the playoffs; in the test, the top {tCut}{tDiv ? ' per division' : ''}{LR.h2h !== 'as' ? `, with the head-to-head tie-breaker ${LR.h2h}` : ''}.</p>
    </>
  );
}

function Saved({ onLoad }: { onLoad: (t: SavedTest) => void }) {
  const [list, setList] = useState(savedTests);
  if (!list.length) return <div className="card empty">No saved tests yet. Run a rule test and tap “Save this test”. Saved tests stay in this browser.</div>;
  return (
    <div className="card mr-tbl">
      {list.map((t) => <div key={t.id} className="mr-row sb-saved"><button className="linklike" onClick={() => onLoad(t)}>{ruleLabel(t.key)}: {sgn(t.from)} → {sgn(t.to)}</button><span className="small">{t.season} · wks 1–{t.weeks}</span><span>{t.flips} flip{t.flips === 1 ? '' : 's'}</span><button className="chip" onClick={() => { const n = list.filter((x) => x.id !== t.id); saveTests(n); setList(n); }} aria-label="Delete this saved test">✕</button></div>)}
    </div>
  );
}
