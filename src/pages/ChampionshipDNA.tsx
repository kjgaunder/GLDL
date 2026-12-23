import { liveParams } from '../lib/query';
// Championship DNA: the players who started for GLDL champions, how title teams were built, title teams side
// by side, and the players (and managers) who keep coming back to the final.
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { memoOn } from '../lib/memo';
import { useAll, useMoves, usePlayers } from './exploreData';
import { playerName, playerPositions } from '../lib/allData';
import { personName, teamPeopleLabel, shortName, shortTeam } from '../lib/model';
import { rings, streakOf, teamSeasons, titleRuns, type Ring, type TeamSeason, type TitleRun } from '../lib/seasonTeams';
import { acquisitions, originAt, ORIGIN_LABEL, pointSources, type Origin } from '../lib/origins';
import { gameHref } from '../lib/gameLink';
import { usePageTab, useTabHref } from '../components/nav';
import { DataStatus } from '../components/ui';
import { Skeleton } from '../components/kit';
import { vsScore, whole, plural } from '../lib/format';

const ORDER: Origin[] = ['draft', 'trade', 'fa', 'other'];
const pct = (x: number, t: number) => (t ? Math.round((x / t) * 100) : 0);
type Pl = Record<string, import('../lib/sleeper').SPlayer> | undefined;

export default function ChampionshipDNA() {
  const all = useAll();
  const players = usePlayers();
  const moves = useMoves(all.data);
  const [sp, setSp] = useSearchParams();
  const [tab, bar] = usePageTab([{ key: 'title', label: 'Title teams' }, { key: 'compare', label: 'Compare' }, { key: 'repeat', label: 'Repeat players' }]);
  const set = (k: string, v: string | null) => setSp((p) => { const n = liveParams(p); if (v == null) n.delete(k); else n.set(k, v); return n; }, { replace: true });
  const posOf = (pid: string) => (/^[A-Z]{2,3}$/.test(pid) ? ['DEF'] : playerPositions(players.data, pid));
  const runsAll = useMemo(() => (all.data ? titleRuns(all.data.games, all.data.raw) : []), [all.data]);
  const ts = useMemo(() => (all.data && players.data ? memoOn([all.data, players.data], 'teamSeasons', () => teamSeasons(all.data!.seasons, all.data!.games, all.data!.raw, posOf)) : []), [all.data, players.data]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!all.data) return <><Head /><DataStatus states={[all]} /><Skeleton rows={4} h={60} /></>;
  const years = [...new Set(runsAll.map((r) => r.season))].sort();
  const from = sp.get('from') ?? years[0], to = sp.get('to') ?? years[years.length - 1];
  const pos = sp.get('pos') ?? '';
  const runs = runsAll.filter((r) => r.season >= from && r.season <= to);
  return (
    <>
      <Head />
      <DataStatus states={[all, players, moves]} />
      {bar}
      {!runsAll.length ? <div className="card empty">No GLDL title game has finished in the Sleeper data yet.</div> : <>
        <div className="pp-sel">
          <select aria-label="From season" value={from} onChange={(e) => set('from', e.target.value)}>{years.map((y) => <option key={y} value={y}>From {y}</option>)}</select>
          <select aria-label="To season" value={to} onChange={(e) => set('to', e.target.value)}>{years.map((y) => <option key={y} value={y}>To {y}</option>)}</select>
          <select aria-label="Position" value={pos} onChange={(e) => set('pos', e.target.value || null)}><option value="">All positions</option>{['QB', 'RB', 'WR', 'TE', 'K', 'DEF'].map((p) => <option key={p}>{p}</option>)}</select>
        </div>
        {tab === 'title' && <TitleTeams runs={runs} keep={(p) => !pos || posOf(p)[0] === pos} players={players.data} moves={moves.data} raw={all.data.raw} />}
        {tab === 'compare' && <Compare runs={runs} ts={ts} players={players.data} moves={moves.data} posOf={posOf} a={sp.get('a')} b={sp.get('b')} set={set} />}
        {tab === 'repeat' && <Repeat runs={runs} keep={(p) => !pos || posOf(p)[0] === pos} players={players.data} />}
      </>}
      <p className="small muted">From Sleeper lineups in finished title games. Two-week finals add both weeks. Seasons before the league moved to Sleeper aren’t included.</p>
    </>
  );
}

function Head() { return <div className="pagehead"><div><div className="eyebrow"><Link to="/hall">League history</Link></div><h1>Championship DNA</h1></div></div>; }

function Built({ runs, moves, mode }: { runs: TitleRun[]; moves: ReturnType<typeof useMoves>['data']; mode: 'final' | 'season' }) {
  if (!moves) return <Skeleton rows={1} h={40} />;
  const idx = acquisitions(moves.events);
  const by: Record<Origin, number> = { draft: 0, trade: 0, fa: 0, other: 0 };
  for (const r of runs) {
    if (mode === 'final') for (const s of r.starters) by[originAt(idx, s.pid, r.champ.rosterId, r.season, r.game.weeks[0]).origin] += s.pts;
    else { const src = pointSources(moves.wr, idx, r.champ.rosterId, r.season, () => true); for (const o of ORDER) by[o] += src.by[o]; }
  }
  const tot = ORDER.reduce((t, o) => t + by[o], 0);
  if (!tot) return <div className="card empty">No lineup points to split for these seasons.</div>;
  return (
    <>
      <div className="dna-bar">{ORDER.filter((o) => by[o] > 0).map((o) => <i key={o} className={`o-${o}`} style={{ width: `${(by[o] / tot) * 100}%` }} title={`${ORIGIN_LABEL[o]} ${pct(by[o], tot)}%`} />)}</div>
      <div className="dna-key">{ORDER.filter((o) => by[o] > 0).map((o) => <span key={o}><i className={`o-${o}`} />{ORIGIN_LABEL[o]} <b>{pct(by[o], tot)}%</b></span>)}</div>
      <p className="small muted">Share of {mode === 'final' ? 'title-game' : 'whole-season'} starter points, by how each player joined the champion’s roster.</p>
    </>
  );
}

function TitleTeams({ runs, keep, players, moves, raw }: { runs: TitleRun[]; keep: (p: string) => boolean; players: Pl; moves: ReturnType<typeof useMoves>['data']; raw: Parameters<typeof gameHref>[1] extends infer R ? Record<string, { raw: NonNullable<R> }> : never }) {
  const tabHref = useTabHref();
  const [sort, setSort] = useState<'titles' | 'finals' | 'points'>('titles');
  const [sel, setSel] = useState<string | null>(null);
  const [count, setCount] = useState(10);
  const [mode, setMode] = useState<'final' | 'season'>('final');
  const rs = rings(runs, keep).sort((a, b) => sort === 'titles' ? b.titles.length - a.titles.length || b.managers - a.managers : sort === 'finals' ? b.finals - a.finals || b.titles.length - a.titles.length : sum(b) - sum(a));
  const x = rs.find((r) => r.pid === (sel ?? rs[0]?.pid));
  return (
    <>
      <h2 className="ww-h">Who keeps winning rings?</h2>
      <p className="small">Players who started in a winning GLDL final.</p>
      <select aria-label="Sort" className="dna-sort" value={sort} onChange={(e) => setSort(e.target.value as 'titles')}><option value="titles">Most titles</option><option value="finals">Most finals played</option><option value="points">Most title-game points</option></select>
      {!rs.length ? <div className="card empty">No title starters for these filters.</div> : <>
        <div className="card sob-table" role="table">
          <div className="sob-row hd nm" role="row"><span>Player</span><span>Titles</span><span>Finals</span><span>Managers</span></div>
          {rs.slice(0, count).map((r) => <button key={r.pid} role="row" className={`sob-row nm ${x === r ? 'sel' : ''}`} onClick={() => setSel(r.pid)}><span><b>{playerName(players, r.pid)}</b></span><span>{r.titles.length}</span><span>{r.finals}</span><span>{r.managers}</span></button>)}
        </div>
        {rs.length > count && <button className="linkish" onClick={() => setCount(count + 30)}>All title starters ({rs.length}) ›</button>}
        {x && <RingCard r={x} players={players} runs={runs} raw={raw} />}
      </>}
      <div className="sob-h"><h2 className="ww-h">How champions were built</h2><select aria-label="Which starters" value={mode} onChange={(e) => setMode(e.target.value as 'final')}><option value="final">Final starters</option><option value="season">Whole-season starters</option></select></div>
      <Built runs={runs} moves={moves} mode={mode} />
      <Link to={tabHref('compare')}>Compare title teams ›</Link>
    </>
  );
}
const sum = (r: Ring) => r.titles.reduce((t, x) => t + x.pts, 0);

function RingCard({ r, players, runs, raw }: { r: Ring; players: Pl; runs: TitleRun[]; raw: Record<string, { raw: Record<number, import('../lib/sleeper').SMatchup[]> }> }) {
  const pos = playerPositions(players, r.pid)[0] ?? (/^[A-Z]{2,3}$/.test(r.pid) ? 'DEF' : '');
  const streak = streakOf(r.titles.map((t) => t.season));
  const lost = runs.filter((x) => x.runnerStarters.some((s) => s.pid === r.pid));
  return (
    <div className="card sob-detail">
      <h3><Link to={`/explore/player/${r.pid}`}>{playerName(players, r.pid)}</Link> {pos && <span className={`pos ${pos}`}>{pos}</span>}</h3>
      <div className="bye-tbl"><span className="hd">Final</span><span className="hd">Manager</span><span className="hd">Points</span>
        {[...r.titles].sort((a, b) => b.season.localeCompare(a.season)).map((t) => { const run = runs.find((x) => x.season === t.season)!; return <span key={t.season} className="bye-g"><Link to={gameHref(run.game, raw[t.season]?.raw)}>{t.season}</Link><span>{teamPeopleLabel(t.people)}</span><b>{whole(t.pts)}</b></span>; })}
      </div>
      <p className="sob-say">{r.titles.length === 1 ? 'One title' : `${plural(r.titles.length, 'title')}`}{streak > 1 ? `, ${streak} in a row` : ''}{r.managers > 1 ? ` with ${r.managers} different managers` : ''}.{lost.length ? ` Also started in ${lost.length} losing final${lost.length === 1 ? '' : 's'} (${lost.map((x) => x.season).join(', ')}).` : ''}</p>
    </div>
  );
}

function Compare({ runs, ts, players, moves, posOf, a, b, set }: { runs: TitleRun[]; ts: TeamSeason[]; players: Pl; moves: ReturnType<typeof useMoves>['data']; posOf: (p: string) => string[]; a: string | null; b: string | null; set: (k: string, v: string | null) => void }) {
  const A = runs.find((r) => r.season === a) ?? runs[0], B = runs.find((r) => r.season === b) ?? runs[1] ?? runs[0];
  const idx = moves ? acquisitions(moves.events) : null;
  const col = (r: TitleRun) => {
    const t = ts.find((x) => x.season === r.season && x.key === r.champ.key);
    const byPos: Record<string, number> = {};
    for (const s of r.starters) { const p = posOf(s.pid)[0] ?? '?'; byPos[p] = (byPos[p] ?? 0) + s.pts; }
    const src = idx && moves ? pointSources(moves.wr, idx, r.champ.rosterId, r.season, () => true) : null;
    return { r, t, byPos, src };
  };
  const cols = [col(A), col(B)];
  const posList = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'];
  return (
    <>
      <h2 className="ww-h">Title teams side by side</h2>
      <div className="pp-sel">{(['a', 'b'] as const).map((k, i) => <select key={k} aria-label={`Title team ${i + 1}`} value={(i ? B : A).season} onChange={(e) => set(k, e.target.value)}>{runs.map((r) => <option key={r.season} value={r.season}>{r.season} · {teamPeopleLabel(r.champ.people)}</option>)}</select>)}</div>
      <div className="dna-cmp">
        <span className="hd" /><b className="hd">{A.season}</b><b className="hd">{B.season}</b>
        <span>Champion</span>{cols.map((c, i) => <b key={i}>{teamPeopleLabel(c.r.champ.people)}</b>)}
        <span>Record</span>{cols.map((c, i) => <span key={i}>{c.t ? `${c.t.w}–${c.t.l}${c.t.t ? `–${c.t.t}` : ''}` : '—'}</span>)}
        <span>Seed</span>{cols.map((c, i) => <span key={i}>{c.t?.seedLabel || '—'}</span>)}
        <span>Points rank</span>{cols.map((c, i) => <span key={i}>{c.t ? `${c.t.pfRank} of ${ts.filter((x) => x.season === c.r.season).length}` : '—'}</span>)}
        <span>vs league avg</span>{cols.map((c, i) => <span key={i}>{c.t ? `${c.t.relAvg >= 1 ? '+' : '−'}${Math.abs(Math.round((c.t.relAvg - 1) * 100))}%` : '—'}</span>)}
        <span>Final</span>{cols.map((c, i) => <span key={i}>{vsScore(c.r.champ.points, c.r.runner.points)}–{vsScore(c.r.runner.points, c.r.champ.points)} vs {shortTeam(c.r.runner.people)}</span>)}
        {posList.map((p) => <Row key={p} label={`${p} pts in final`} vals={cols.map((c) => (c.byPos[p] != null ? whole(c.byPos[p]) : '—'))} />)}
        {ORDER.map((o) => <Row key={o} label={`${ORIGIN_LABEL[o]} share`} vals={cols.map((c) => (c.src ? `${pct(c.src.by[o], c.src.total)}%` : '—'))} />)}
        <span>Top starters</span>{cols.map((c, i) => <span key={i} className="small">{c.r.starters.slice(0, 3).map((s) => `${playerName(players, s.pid)} ${whole(s.pts)}`).join(', ')}</span>)}
      </div>
      <p className="small muted">Shares are whole-season starter points by how each player joined the roster. “vs league avg” compares weekly scoring with that season’s league average, so different scoring years compare fairly.</p>
    </>
  );
}
const Row = ({ label, vals }: { label: string; vals: string[] }) => <><span>{label}</span>{vals.map((v, i) => <span key={i}>{v}</span>)}</>;

function Repeat({ runs, keep, players }: { runs: TitleRun[]; keep: (p: string) => boolean; players: Pl }) {
  const rs = rings(runs, keep);
  const multi = rs.filter((r) => r.titles.length > 1).sort((a, b) => b.titles.length - a.titles.length || b.managers - a.managers);
  const travel = rs.filter((r) => r.managers > 1).sort((a, b) => b.managers - a.managers);
  const champs = new Map<string, string[]>();
  for (const r of runs) for (const p of r.champ.people) champs.set(p, [...(champs.get(p) ?? []), r.season]);
  const mgrs = [...champs].filter(([, s]) => s.length > 1).sort((a, b) => b[1].length - a[1].length);
  return (
    <>
      <h2 className="ww-h">Multiple rings</h2>
      {!multi.length ? <div className="card empty">No player has started in two winning finals in these seasons yet.</div> :
        <div className="card nm-lgl">{multi.map((r) => <Link key={r.pid} to={`/explore/player/${r.pid}`} className="nm-lg"><span><b>{playerName(players, r.pid)}</b><small>{r.titles.map((t) => `${t.season} (${shortName(t.people[0])})`).join(', ')}</small></span><span className="small">{streakOf(r.titles.map((t) => t.season)) > 1 ? `${streakOf(r.titles.map((t) => t.season))} in a row` : ''}</span><em>{r.titles.length}</em></Link>)}</div>}
      <h2 className="ww-h">Won with different managers</h2>
      {!travel.length ? <div className="card empty">No player has won titles for two different managers yet.</div> :
        <div className="card nm-lgl">{travel.map((r) => <Link key={r.pid} to={`/explore/player/${r.pid}`} className="nm-lg"><span><b>{playerName(players, r.pid)}</b><small>{[...new Set(r.titles.map((t) => teamPeopleLabel(t.people)))].join(' · ')}</small></span><span /><em>{r.managers}</em></Link>)}</div>}
      <h2 className="ww-h">Repeat champions</h2>
      {!mgrs.length ? <div className="card empty">No manager has won more than one title in these seasons.</div> :
        <div className="card nm-lgl">{mgrs.map(([p, s]) => <div key={p} className="nm-lg"><span><b>{personName(p)}</b><small>{s.join(', ')}</small></span><span className="small">{streakOf(s) > 1 ? `${streakOf(s)} straight` : ''}</span><em>{s.length}</em></div>)}</div>}
    </>
  );
}
