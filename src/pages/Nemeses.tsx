// Fantasy nemeses: the opposing players who score the most against a manager, compared with what they
// score against everyone else; a manager's own best players (overall or against one opponent); and the
// biggest player-vs-manager splits in the league.
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAll, usePlayers } from './exploreData';
import { useMyPerson } from '../lib/gameday';
import { playerName, playerPositions } from '../lib/allData';
import { personName, type Game, shortName } from '../lib/model';
import { against, allStarts, forMe, leagueSplits, type Split, type Start } from '../lib/nemeses';
import { gameHref } from '../lib/gameLink';
import { usePageTab, PartLink, useScopedParams } from '../components/nav';
import { DataStatus } from '../components/ui';
import { Skeleton } from '../components/kit';
import { margin, whole, plural } from '../lib/format';

type Sort = 'points' | 'ppg' | 'diff' | 'games';
const SORTS: [Sort, string][] = [['points', 'Sort by points'], ['ppg', 'Sort by PPG'], ['diff', 'Sort by difference'], ['games', 'Sort by games']];
const first = (id: string) => shortName(id);

export default function Nemeses() {
  const all = useAll();
  const players = usePlayers();
  const [me] = useMyPerson();
  const S = useScopedParams(); const sp = S.P, set = S.set;
  const [, bar, panel, besides, on] = usePageTab([{ key: 'against', label: 'Against me' }, { key: 'mine', label: 'My best players' }, { key: 'league', label: 'League', title: 'League-wide nemeses' }]);
  const starts = useMemo(() => (all.data ? allStarts(all.data.games, all.data.raw) : null), [all.data]);
  if (!all.data || !starts) return <><Head /><DataStatus states={[all]} /><Skeleton rows={4} h={60} /></>;
  const people = [...new Set(all.data.seasons.flatMap((s) => s.teams.flatMap((t) => t.people)))].filter((p) => !p.startsWith('unmapped:')).sort((a, b) => personName(a).localeCompare(personName(b)));
  // season and manager are shared with the rest of the page; a value this page can't show falls back
  const ww = sp.get('who'), sw = sp.get('season');
  const person = ww && people.includes(ww) ? ww : (me && people.includes(me) ? me : people[0]);
  const type = sp.get('type') ?? 'regular', pos = sp.get('pos') ?? '';
  const seasons = [...new Set(all.data.games.map((g) => g.season))].sort().reverse();
  const season = sw && seasons.includes(sw) ? sw : 'all';
  const posOf = (pid: string) => (/^[A-Z]{2,3}$/.test(pid) ? 'DEF' : playerPositions(players.data, pid)[0] ?? '');
  const pool = starts.filter((s) => (season === 'all' || s.season === season) && (type === 'all' || (type === 'regular' ? s.type === 'regular' : s.type !== 'regular')) && (!pos || posOf(s.pid) === pos));
  const games = new Map(all.data.games.map((g) => [g.id, g]));
  const hasLineups = starts.length > 0;
  return (
    <>
      <Head />
      <DataStatus states={[all, players]} />
      {bar}
      <div className="pp-sel">
        <select aria-label="Season" value={season} onChange={(e) => set('season', e.target.value === 'all' ? null : e.target.value)}><option value="all">All seasons</option>{seasons.map((s) => <option key={s} value={s}>{s}</option>)}</select>
        <select aria-label="Games" value={type} onChange={(e) => set('type', e.target.value === 'regular' ? null : e.target.value)}><option value="regular">Regular season</option><option value="post">Playoffs & consolation</option><option value="all">All games</option></select>
        {besides('league') && <select aria-label="Manager" value={person} onChange={(e) => set('who', e.target.value)}>{people.map((p) => <option key={p} value={p}>{personName(p)}</option>)}</select>}
        <select aria-label="Position" value={pos} onChange={(e) => set('pos', e.target.value || null)}><option value="">All positions</option>{['QB', 'RB', 'WR', 'TE', 'K', 'DEF'].map((p) => <option key={p}>{p}</option>)}</select>
      </div>
      {!hasLineups && <div className="card empty">Sleeper hasn’t sent any lineups, so starts can’t be counted.</div>}
      {hasLineups && panel('against', <Against rows={against(pool, person)} person={person} players={players.data} games={games} raw={all.data.raw} />, false, `Players who torch ${first(person)}`)}
      {hasLineups && panel('mine', <Mine pool={pool} person={person} people={people} players={players.data} games={games} raw={all.data.raw} opp={sp.get('vs')} setOpp={(v) => set('vs', v)} />, false, `${first(person)}’s best players`)}
      {hasLineups && panel('league', <League pool={pool} people={people} players={players.data} min={Number(sp.get('min') ?? 3)} setMin={(v) => set('min', String(v))} />)}
      <p className="small muted">Only starts count: a player on the bench never “hurts” anyone. {on('against') ? `Against ${first(person)}, “other matchups” are the same player’s starts against everyone else.` : ''}</p>
    </>
  );
}

function Head() { return <div className="pagehead"><div><div className="eyebrow"><Link to="/explore/h2h">Opponent history</Link></div><h1>Fantasy nemeses</h1></div></div>; }
type Pl = Record<string, import('../lib/sleeper').SPlayer> | undefined;
type Raw = Parameters<typeof gameHref>[1] extends infer R ? Record<string, { raw: NonNullable<R> }> : never;

function sortRows(rows: Split[], s: Sort) {
  const v = (x: Split) => (s === 'points' ? x.pts : s === 'ppg' ? x.ppg : s === 'games' ? x.games : x.diff ?? -Infinity);
  return [...rows].sort((a, b) => v(b) - v(a) || b.pts - a.pts);
}

function Table({ rows, sort, setSort, sel, setSel, players, title, count }: { rows: Split[]; sort: Sort; setSort: (s: Sort) => void; sel: string | null; setSel: (p: string | null) => void; players: Pl; title: string; count: number }) {
  return (
    <>
      <div className="sob-h"><h2 className="ww-h">{title}</h2><select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>{SORTS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
      <div className="card sob-table" role="table">
        <div className="sob-row hd nm" role="row"><span>Player</span><span>Games</span><span>PPG</span><span>Points</span></div>
        {rows.slice(0, count).map((x) => (
          <button key={x.pid} role="row" className={`sob-row nm ${sel === x.pid ? 'sel' : ''}`} onClick={() => setSel(sel === x.pid ? null : x.pid)}>
            <span><b>{playerName(players, x.pid)}</b></span><span>{x.games}</span><span>{whole(x.ppg)}</span><span>{whole(x.pts)}</span>
          </button>
        ))}
      </div>
    </>
  );
}

function Detail({ x, players, label, otherLabel, games, raw, mode, person }: { x: Split; players: Pl; label: string; otherLabel: string; games: Map<string, Game>; raw: Raw; mode: 'against' | 'mine'; person: string }) {
  const [all, setAll] = useState(false);
  const pos = playerPositions(players, x.pid)[0] ?? (/^[A-Z]{2,3}$/.test(x.pid) ? 'DEF' : '');
  const pick = mode === 'against' ? x.best : x.best;
  const g = pick ? games.get(pick.gameId) : undefined;
  const line = (s: Start) => { const gm = games.get(s.gameId); const res = mode === 'against' ? s.vsScore - s.byScore : s.byScore - s.vsScore; return (
    <li key={s.gameId + s.week}><span>{s.season} · Week {s.week}</span><span>{mode === 'against' ? `by ${personName(s.byPeople[0])}` : `vs ${personName(s.vsPeople[0])}`}</span><b>{whole(s.pts)}</b>{gm ? <Link className={res > 0 ? 'up' : res < 0 ? 'down' : ''} to={gameHref(gm, raw[gm.season]?.raw)}>{res > 0 ? 'W' : res < 0 ? 'L' : 'T'}</Link> : null}</li>); };
  return (
    <div className="card sob-detail nm-d">
      <h3><Link to={`/explore/player/${x.pid}`}>{playerName(players, x.pid)}</Link> {pos && <span className={`pos ${pos}`}>{pos}</span>}</h3>
      <div className="lk-cards two"><div><b>{whole(x.ppg)}</b><span>{label}</span></div><div><b>{x.otherPpg == null ? '—' : whole(x.otherPpg)}</b><span>{otherLabel}</span></div></div>
      {x.diff != null && Math.abs(x.diff) >= 0.05 && <p className={`sob-say ${mode === 'against' ? (x.diff > 0 ? 'need' : 'ok') : x.diff > 0 ? 'ok' : 'need'}`}>{margin(Math.abs(x.diff))} {x.diff > 0 ? 'more' : 'fewer'} points per game {mode === 'against' ? `against ${first(person)}` : 'in these games'}.</p>}
      {mode === 'against' && <p className="small">{first(person)} lost {x.lost} of {x.games} game{x.games === 1 ? '' : 's'} he started in.</p>}
      {pick && <>
        <div className="sob-h"><h4>{mode === 'against' ? 'Worst meeting' : 'Best game'}</h4><span className="small">{pick.season} · Week {pick.week}</span></div>
        <div className="nm-kv">
          <span>{mode === 'against' ? 'Started by' : 'Opponent'}</span><b>{personName((mode === 'against' ? pick.byPeople : pick.vsPeople)[0])}</b>
          <span>{playerName(players, x.pid).split(' ').slice(-1)[0]}</span><b>{whole(pick.pts)} pts</b>
          <span>{mode === 'against' ? (pick.byScore > pick.vsScore ? `${first(person)} lost by` : `${first(person)} still won by`) : pick.byScore >= pick.vsScore ? `${first(person)} won by` : `${first(person)} lost by`}</span><b>{margin(Math.abs(pick.byScore - pick.vsScore))} pts</b>
        </div>
        <div className="sob-h">{g ? <Link to={gameHref(g, raw[g.season]?.raw)}>View box score ›</Link> : <span />}{x.games > 1 && <button className="linkish" onClick={() => setAll(!all)}>{all ? 'Hide meetings' : `All ${x.games} meetings ›`}</button>}</div>
        {all && <ol className="nm-list">{[...x.starts].sort((a, b) => b.season.localeCompare(a.season) || b.week - a.week).map(line)}</ol>}
      </>}
    </div>
  );
}

function Against({ rows, person, players, games, raw }: { rows: Split[]; person: string; players: Pl; games: Map<string, Game>; raw: Raw }) {
  const [sort, setSort] = useState<Sort>('points');
  const [count, setCount] = useState(10);
  const sorted = sortRows(rows, sort);
  const [sel, setSel] = useState<string | null>(null);
  const x = sorted.find((r) => r.pid === (sel ?? sorted[0]?.pid));
  if (!rows.length) return <div className="card empty">No opposing starts against {personName(person)} for these filters.</div>;
  return (
    <>
      <Table rows={sorted} sort={sort} setSort={setSort} sel={x?.pid ?? null} setSel={setSel} players={players} title="Who hurts you most?" count={count} />
      {sorted.length > count && <button className="linkish" onClick={() => setCount(count + 25)}>All opposing starters ({sorted.length}) ›</button>}
      {x && <Detail x={x} players={players} label={`Against ${first(person)}`} otherLabel="Other matchups" games={games} raw={raw} mode="against" person={person} />}
    </>
  );
}

function Mine({ pool, person, people, players, games, raw, opp, setOpp }: { pool: Start[]; person: string; people: string[]; players: Pl; games: Map<string, Game>; raw: Raw; opp: string | null; setOpp: (v: string | null) => void }) {
  const [sort, setSort] = useState<Sort>('points');
  const [sel, setSel] = useState<string | null>(null);
  const [count, setCount] = useState(10);
  const rows = sortRows(forMe(pool, person, opp), sort);
  const x = rows.find((r) => r.pid === (sel ?? rows[0]?.pid));
  return (
    <>
      <label className="ww-team"><span>Against</span><select value={opp ?? ''} onChange={(e) => setOpp(e.target.value || null)}><option value="">All opponents</option>{people.filter((p) => p !== person).map((p) => <option key={p} value={p}>{personName(p)}</option>)}</select></label>
      {!rows.length ? <div className="card empty">No starts for {personName(person)}{opp ? ` against ${personName(opp)}` : ''} with these filters.</div> : <>
        <Table rows={rows} sort={sort} setSort={setSort} sel={x?.pid ?? null} setSel={setSel} players={players} title={opp ? `Who beats ${first(opp)} for you?` : 'Who carried you?'} count={count} />
        {rows.length > count && <button className="linkish" onClick={() => setCount(count + 25)}>All starters ({rows.length}) ›</button>}
        {x && <Detail x={x} players={players} label={opp ? `Against ${first(opp)}` : 'Per game for you'} otherLabel={opp ? 'Against everyone else' : '—'} games={games} raw={raw} mode="mine" person={person} />}
      </>}
    </>
  );
}

function League({ pool, people, players, min, setMin }: { pool: Start[]; people: string[]; players: Pl; min: number; setMin: (v: number) => void }) {
  const rows = leagueSplits(pool, people, min);
  const hurt = [...rows].sort((a, b) => b.diff! - a.diff!).slice(0, 12);
  const solved = [...rows].sort((a, b) => a.diff! - b.diff!).slice(0, 8).filter((x) => x.diff! < 0);
  return (
    <>
      <div className="sob-h"><h2 className="ww-h">League’s biggest nemeses</h2><select aria-label="Minimum games" value={min} onChange={(e) => setMin(Number(e.target.value))}>{[2, 3, 4, 5].map((n) => <option key={n} value={n}>At least {plural(n, 'game')}</option>)}</select></div>
      <p className="small muted">Players who score far more against one manager than against everyone else (at least {plural(min, 'start')} each way).</p>
      {!rows.length ? <div className="card empty">Not enough repeat matchups for these filters yet.</div> : <>
        <div className="card nm-lgl">{hurt.map((x) => <SplitRow key={x.pid + x.person} x={x} players={players} />)}</div>
        {solved.length > 0 && <><h2 className="ww-h">Players one manager has figured out</h2><div className="card nm-lgl">{solved.map((x) => <SplitRow key={x.pid + x.person} x={x} players={players} />)}</div></>}
      </>}
    </>
  );
}

const SplitRow = ({ x, players }: { x: Split & { person: string }; players: Pl }) => (
  <PartLink u={{ who: x.person }} part="against" className="nm-lg"><span><b>{playerName(players, x.pid)}</b><small>vs {personName(x.person)} · {plural(x.games, 'game')}</small></span><span className="small">{whole(x.ppg)} vs {whole(x.otherPpg!)} PPG</span><em className={x.diff! > 0 ? 'down' : 'up'}>{x.diff! > 0 ? '+' : '−'}{margin(Math.abs(x.diff!))}</em></PartLink>
);
