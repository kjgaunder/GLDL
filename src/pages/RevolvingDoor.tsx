// The Revolving Door: the players who moved around GLDL the most. Leaderboards, each player's full journey
// (every franchise, how he arrived and left, starts and points), and the players two franchises swap most.
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useStints } from './stintData';
import { useMyPerson } from '../lib/gameday';
import { playerName } from '../lib/allData';
import { personName, shortName } from '../lib/model';
import { howJoined, howLeft, journey, wk, type Journey } from '../lib/stints';
import { usePageTab } from '../components/nav';
import { DataStatus } from '../components/ui';
import { Skeleton } from '../components/kit';
import { useValues } from './valueData';
import { rate, whole, plural } from '../lib/format';

type Board = 'trades' | 'releases' | 'acquisitions' | 'franchises' | 'shortest' | 'reunions' | 'season' | 'valuable' | 'share';
const BOARDS: [Board, string][] = [['franchises', 'Most franchises'], ['acquisitions', 'Most acquired'], ['trades', 'Most traded'], ['releases', 'Most released'], ['reunions', 'Most reunions'], ['season', 'Most trades in one season'], ['shortest', 'Shortest stay'], ['valuable', 'Most valuable frequent mover'], ['share', 'Share of franchises']];
type Pl = Record<string, import('../lib/sleeper').SPlayer> | undefined;

export default function RevolvingDoor() {
  const D = useStints();
  const V = useValues();
  const [me] = useMyPerson();
  const [sp, setSp] = useSearchParams();
  const [tab, bar] = usePageTab([{ key: 'boards', label: 'Leaderboards' }, { key: 'journey', label: 'Player journey' }, { key: 'pair', label: 'Between two teams' }]);
  const set = (k: string, v: string | null) => setSp((p) => { const n = new URLSearchParams(p); if (v == null) n.delete(k); else n.set(k, v); return n; }, { replace: true });
  const J = useMemo(() => {
    if (!D.stints || !D.moves.data) return null;
    const pids = [...new Set(D.stints.map((s) => s.pid))];
    return pids.map((p) => journey(p, D.stints!, D.moves.data!.events, D.ownerOf)).filter((j) => j.stints.length);
  }, [D.stints, D.moves.data]); // eslint-disable-line react-hooks/exhaustive-deps
  if (D.moves.error && !D.moves.data) return <><Head /><div className="card empty">Move history from Sleeper didn’t load, so player journeys can’t be shown right now.</div></>;
  if (!J) return <><Head /><DataStatus states={[D.all, D.moves]} /><Skeleton rows={4} h={60} /></>;
  const nFr = new Set(D.all.data?.seasons.flatMap((s) => s.teams.map((t) => t.people.join('+'))) ?? []).size || 1;
  return (
    <>
      <Head />
      <DataStatus states={[D.all, D.moves, D.players]} />
      {bar}
      {tab === 'boards' && <Boards J={J} D={D} players={D.players.data} vals={V.vals} nFr={nFr} board={(sp.get('board') as Board) || 'franchises'} setBoard={(b) => set('board', b)} pos={sp.get('pos') ?? ''} setPos={(p) => set('pos', p || null)} />}
      {tab === 'journey' && <JourneyTab J={J} D={D} players={D.players.data} pid={sp.get('p')} setPid={(p) => set('p', p)} />}
      {tab === 'pair' && <Pair D={D} players={D.players.data} a={sp.get('a') ?? me ?? D.people[0]} b={sp.get('b') ?? D.people.find((p) => p !== (sp.get('a') ?? me ?? D.people[0])) ?? ''} set={set} />}
      <p className="small muted">From Sleeper transactions and weekly rosters. A franchise is the manager (or co-managers) who ran the team that season. Stays count in-season weeks.</p>
    </>
  );
}

function Head() { return <div className="pagehead"><div><div className="eyebrow"><Link to="/players">Player history</Link></div><h1>The Revolving Door</h1></div></div>; }

function Boards({ J, D, players, vals, nFr, board, setBoard, pos, setPos }: { J: Journey[]; D: ReturnType<typeof useStints>; players: Pl; vals: Map<string, { value: number }> | null | undefined; nFr: number; board: Board; setBoard: (b: Board) => void; pos: string; setPos: (p: string) => void }) {
  const [asc, setAsc] = useState(false);
  const tradeSeason = (j: Journey) => { const m = new Map<string, number>(); for (const e of D.moves.data!.events) if (e.kind === 'trade' && e.legs.some((l) => l.asset === `player:${j.pid}`)) m.set(e.season, (m.get(e.season) ?? 0) + 1); return Math.max(0, ...m.values()); };
  const v = (j: Journey): number | null => board === 'trades' ? j.trades : board === 'releases' ? j.releases : board === 'acquisitions' ? j.acquisitions : board === 'franchises' ? j.franchises : board === 'shortest' ? (j.stints.some((s) => !s.current) ? -Math.min(...j.stints.filter((s) => !s.current).map((s) => s.weeks)) : null) : board === 'reunions' ? j.reunions + j.boomerangs : board === 'season' ? tradeSeason(j) : board === 'valuable' ? (j.franchises >= 3 && (vals?.get(j.pid)?.value ?? 0) > 0 ? vals!.get(j.pid)!.value : null) : j.franchises / nFr;
  const label = (j: Journey) => { const x = v(j); return x == null ? '—' : board === 'shortest' ? `${-x} wk` : board === 'valuable' ? Math.round(x).toLocaleString() : board === 'share' ? `${Math.round(x * 100)}%` : String(x); };
  const posOf = (p: string) => players?.[p]?.position ?? (/^[A-Z]{2,3}$/.test(p) ? 'DEF' : '');
  const rows = J.filter((j) => v(j) != null && (!pos || posOf(j.pid) === pos)).sort((a, b) => (asc ? -1 : 1) * ((v(b) ?? 0) - (v(a) ?? 0)) || b.franchises - a.franchises).slice(0, 25);
  return (
    <>
      <div className="pp-sel"><select aria-label="Leaderboard" value={board} onChange={(e) => setBoard(e.target.value as Board)}>{BOARDS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select><select aria-label="Position" value={pos} onChange={(e) => setPos(e.target.value)}><option value="">All positions</option>{['QB', 'RB', 'WR', 'TE', 'K', 'DEF'].map((p) => <option key={p}>{p}</option>)}</select><button className="chip" onClick={() => setAsc(!asc)} aria-label="Reverse order">{asc ? 'Lowest first ▲' : 'Highest first ▼'}</button></div>
      <h2 className="ww-h">{BOARDS.find(([k]) => k === board)![1]}</h2>
      {!rows.length ? <div className="card empty">Nobody qualifies yet{board === 'valuable' ? ' (three or more franchises and a current value)' : ''}.</div> :
        <div className="card nm-lgl">{rows.map((j, i) => <Link key={j.pid} to={`?tab=journey&p=${j.pid}`} className="nm-lg"><span><b>{i + 1}. {playerName(players, j.pid)}</b><small>{j.franchises} franchise{j.franchises === 1 ? '' : 's'} · {j.trades} trade{j.trades === 1 ? '' : 's'} · {j.releases} release{j.releases === 1 ? '' : 's'}</small></span><span className="small">{D.ownerOf(j.stints[j.stints.length - 1].roster, j.stints[j.stints.length - 1].from.season).split(' ')[0]}{j.stints[j.stints.length - 1].current ? ' now' : ' last'}</span><em>{label(j)}</em></Link>)}</div>}
      <p className="small muted">{board === 'share' ? `Share of the ${nFr} franchises in GLDL’s Sleeper history.` : board === 'reunions' ? 'Returns to a franchise he had left, plus times released and picked back up by the same team.' : board === 'valuable' ? 'Three or more franchises, ranked by today’s value (the site’s RosterAudit-based ratings).' : ''}</p>
    </>
  );
}

function JourneyTab({ J, D, players, pid, setPid }: { J: Journey[]; D: ReturnType<typeof useStints>; players: Pl; pid: string | null; setPid: (p: string) => void }) {
  const [q, setQ] = useState('');
  const sorted = [...J].sort((a, b) => b.franchises - a.franchises || b.acquisitions - a.acquisitions);
  const j = J.find((x) => x.pid === pid) ?? sorted[0];
  const hits = q.length > 1 ? J.filter((x) => playerName(players, x.pid).toLowerCase().includes(q.toLowerCase())).slice(0, 8) : [];
  if (!j) return <div className="card empty">No players to show yet.</div>;
  const assets = (e: import('../lib/moves').MoveEvent, roster: number, into: boolean) => e.legs.filter((l) => (into ? l.from === roster : l.to === roster) && l.asset !== `player:${j.pid}`).map((l) => (l.asset.startsWith('player:') ? playerName(players, l.asset.slice(7)) : l.asset.replace(/^pick:(\d+):(\d+):.*/, '$1 round $2 pick'))).join(', ');
  return (
    <>
      <input className="rd-q" placeholder="Find a player" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Find a player" />
      {hits.length > 0 && <div className="card nm-lgl">{hits.map((h) => <button key={h.pid} className="nm-lg linkrow" onClick={() => { setPid(h.pid); setQ(''); }}><span><b>{playerName(players, h.pid)}</b></span><span className="small">{h.franchises} franchises</span><em>›</em></button>)}</div>}
      <h2 className="ww-h"><Link to={`/explore/player/${j.pid}`}>{playerName(players, j.pid)}</Link></h2>
      <div className="lk-cards"><div><b>{j.franchises}</b><span>franchises</span></div><div><b>{j.acquisitions}</b><span>acquisitions</span></div><div><b>{j.releases}</b><span>releases</span></div></div>
      <div className="nm-kv">
        <span>Trades · waiver claims · free-agent pickups</span><b>{j.trades} · {j.waivers} · {j.fas}</b>
        <span>Average stay</span><b>{rate(j.avg)} weeks</b>
        <span>Longest · shortest stay</span><b>{j.longest} · {plural(j.shortest, 'week')}</b>
        <span>Reunions · released and re-signed</span><b>{j.reunions} · {j.boomerangs}</b>
      </div>
      <h2 className="ww-h">Journey</h2>
      <ol className="sc-tl rd-tl">{j.stints.map((s, i) => (
        <li key={i}><b>{D.ownerOf(s.roster, s.from.season)}</b><span>{howJoined(s.acq)}{s.acq?.draft ? ` (${s.acq.draft.round}.${String(s.acq.draft.slot).padStart(2, '0')})` : ''} · {wk(s.from)}{s.acq?.kind === 'trade' && assets(s.acq, s.roster, false) ? ` · for ${assets(s.acq, s.roster, false)}` : ''}</span>
          <span>{s.weeks} week{s.weeks === 1 ? '' : 's'} · {s.starts} start{s.starts === 1 ? '' : 's'} · {whole(s.startPts)} starter pts</span>
          <span className="small">{howLeft(s.left, s.current)}{s.current ? '' : ` after ${wk(s.to)}`}{s.left?.kind === 'trade' && assets(s.left, s.roster, true) ? ` · for ${assets(s.left, s.roster, true)}` : ''}</span></li>))}
      </ol>
      <Link to={`/explore/player/${j.pid}?tab=trades`}>Trades and trade trees on his page ›</Link>
    </>
  );
}

function Pair({ D, players, a, b, set }: { D: ReturnType<typeof useStints>; players: Pl; a: string; b: string; set: (k: string, v: string | null) => void }) {
  const mineA = D.mineFor(a), mineB = D.mineFor(b);
  const moves = new Map<string, { ab: number; ba: number; how: string[] }>();
  for (const e of D.moves.data!.events) for (const l of e.legs) {
    if (!l.asset.startsWith('player:') || l.from == null || l.to == null) continue;
    const ab = mineA(e.season, l.from) && mineB(e.season, l.to), ba = mineB(e.season, l.from) && mineA(e.season, l.to);
    if (!ab && !ba) continue;
    const x = moves.get(l.asset.slice(7)) ?? { ab: 0, ba: 0, how: [] }; if (ab) x.ab++; else x.ba++; x.how.push(`${e.season} Wk ${e.leg}`); moves.set(l.asset.slice(7), x);
  }
  // also released by one and picked up by the other (any time later)
  for (const s of D.stints!) {
    if (!s.acq || s.acq.kind === 'trade' || !s.acq.legs.some((l) => l.to === s.roster)) continue;
    const prev = D.stints!.filter((x) => x.pid === s.pid && x.left && x.left.kind !== 'trade' && (x.to.season < s.from.season || (x.to.season === s.from.season && x.to.week < s.from.week))).pop();
    if (!prev) continue;
    const ab = mineA(prev.to.season, prev.roster) && mineB(s.from.season, s.roster), ba = mineB(prev.to.season, prev.roster) && mineA(s.from.season, s.roster);
    if (!ab && !ba) continue;
    const x = moves.get(s.pid) ?? { ab: 0, ba: 0, how: [] }; if (ab) x.ab++; else x.ba++; x.how.push(`released ${wk(prev.to)}, picked up ${wk(s.from)}`); moves.set(s.pid, x);
  }
  const rows = [...moves].sort((x, y) => y[1].ab + y[1].ba - (x[1].ab + x[1].ba));
  return (
    <>
      <div className="pp-sel">{(['a', 'b'] as const).map((k) => <select key={k} aria-label={k === 'a' ? 'First franchise' : 'Second franchise'} value={k === 'a' ? a : b} onChange={(e) => set(k, e.target.value)}>{D.people.map((p) => <option key={p} value={p}>{personName(p)}</option>)}</select>)}</div>
      <h2 className="ww-h">Players between {shortName(a)} and {shortName(b)}</h2>
      {!rows.length ? <div className="card empty">No player has gone straight between these two.</div> :
        <div className="card nm-lgl">{rows.map(([pid, x]) => <Link key={pid} to={`?tab=journey&p=${pid}`} className="nm-lg"><span><b>{playerName(players, pid)}</b><small>{x.how.join(' · ')}</small></span><span className="small">{shortName(a)}→{shortName(b)} {x.ab} · back {x.ba}</span><em>{x.ab + x.ba}</em></Link>)}</div>}
    </>
  );
}
