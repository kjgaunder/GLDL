import { useValues } from './valueData';
import { ProspectStrip } from './Rookies';
import { isGroup, posMatch } from '../lib/posFilter';
import { PlayerCell } from '../components/nav';
// Stats only, no values: every player's GLDL points over his last N games, with the key box-score numbers.
import { MineTag, useMarks } from '../components/PlayersForYou';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLeague } from '../lib/context';
import { useAfter, usePref } from '../lib/hooks';
import { sleeper, type SStatLine } from '../lib/sleeper';
import { fantasyPoints } from '../lib/scoring';
import { playerName } from '../lib/allData';
import { usePlayers } from './exploreData';
import { num } from '../lib/format';
import { DataTable, Skeleton, TeamBadge } from '../components/kit';
import { DataStatus } from '../components/ui';
import { useUsage } from './usageData';
import { pctTxt, shareOf } from '../lib/share';
import { colsFor, liveCols, showStat, sumLines, type St } from '../lib/posStats';
import { gameTone, pointsTone } from '../lib/playerNfl';

const POS = ['All', 'QB', 'RB', 'WR', 'TE', 'FLEX', 'SUPERFLEX', 'K', 'DEF'];
const WINDOWS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 12]; // 0 = whole season, first in the list

interface Row { pid: string; pos: string; team: string; games: { w: number; pts: number; st: Record<string, number> }[] }

export default function PlayerStats() {
  const mark = useMarks();
  const { current, week } = useLeague();
  const cur = current.data;
  const players = usePlayers();
  const season = cur?.season ?? '';
  const lastWeek = Math.max(1, Math.min(18, week || 18));
  const [pos, setPos] = usePref('stats.pos', 'All');
  // 4.4: the table opens on the whole season (it used to open on the last three games); the shorter windows are still in the list
  const [n, setN] = usePref('stats.window', 0);
  const [who, setWho] = usePref<'all' | 'rostered' | 'free'>('stats.who', 'all');
  const [q, setQ] = useState('');
  const [perG, setPerG] = usePref('stats.perG', false);
  // one player table (4.3): the same players, filters and search, seen as production or as values
  const [view, setView] = usePref<'stats' | 'values'>('stats.view', 'stats'), V = useValues();
  const val = (pid: string) => V.vals?.get(pid);
  const weeks = useAfter(current, season, async () => {
    return Promise.all(Array.from({ length: lastWeek }, (_, i) => sleeper.weekStats(season, i + 1).then((r) => r.data).catch(() => [] as SStatLine[])));
  }, [season, lastWeek]);
  const sc = cur?.league.scoring_settings ?? {};
  const owner = useMemo(() => {
    const m = new Map<string, { people: string[]; rid: number }>();
    for (const r of cur?.rosters ?? []) { const t = cur!.teams.find((x) => x.rosterId === r.roster_id); if (t) for (const p of [...(r.players ?? []), ...(r.reserve ?? []), ...(r.taxi ?? [])]) m.set(p, { people: t.people, rid: t.rosterId }); }
    return m;
  }, [cur]);
  const rows = useMemo(() => {
    const by = new Map<string, Row>();
    (weeks.data ?? []).forEach((lines, i) => {
      for (const l of lines) {
        const p = players.data?.[l.player_id]; const position = p?.position ?? l.player?.position ?? '';
        if (!['QB', 'RB', 'WR', 'TE', 'K', 'DEF'].includes(position)) continue;
        if (!(l.stats?.gp > 0) && position !== 'DEF') continue;
        const r = by.get(l.player_id) ?? { pid: l.player_id, pos: position, team: p?.team ?? l.team ?? 'FA', games: [] };
        r.games.push({ w: i + 1, pts: fantasyPoints(l.stats, sc), st: l.stats }); by.set(l.player_id, r);
      }
    });
    return [...by.values()];
  }, [weeks.data, players.data, sc]);
  const win = (r: Row) => (n ? r.games.slice(-n) : r.games);
  const U = useUsage(season, lastWeek, !!season);
  const sh = (r: Row) => { const ls = U.data?.players.get(r.pid); return ls ? shareOf(n ? ls.slice(-n) : ls, U.data!.teams) : null; };
  const t = q.trim().toLowerCase();
  const list = rows.filter((r) => posMatch(pos, r.pos) && (who === 'all' || (who === 'rostered') === owner.has(r.pid)) && (!t || playerName(players.data, r.pid).toLowerCase().includes(t)));
  const label = n ? `Last ${n}` : 'Season';
  const totals = new Map<string, St>();
  const tot = (r: Row) => { const key = `${r.pid}:${n}`; let t = totals.get(key); if (!t) { t = sumLines(win(r).map((g) => g.st)); totals.set(key, t); } return t; };
  const statCols = liveCols(colsFor(pos === 'All' || isGroup(pos) ? '' : pos), list.map(tot));
  // on a phone, keep the few columns that matter most for the position
  const mobileKeys = pos === 'QB' ? ['pass_yd', 'pass_td'] : pos === 'RB' ? ['rush_yd', 'rec_yd', 'tot_td'] : pos === 'WR' || pos === 'TE' ? ['rec', 'rec_yd', 'rec_td'] : pos === 'K' ? ['fg'] : pos === 'DEF' ? ['sack', 'takeaways'] : ['tot_yd', 'tot_td'];
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow">{season} · stats only</div><h1>Player stats</h1></div><DataStatus states={[weeks]} /></div>
      <div className="card pad" style={{ marginBottom: 10 }}>
        <div className="chips">{POS.map((x) => <button key={x} className={`chip ${pos === x ? 'on' : ''}`} onClick={() => setPos(x)}>{x}</button>)}</div>
        <div className="chips" style={{ marginTop: 6, alignItems: 'center' }}>
          <label className="small muted" htmlFor="ps-n">Window</label>
          <select id="ps-n" value={n} onChange={(e) => setN(Number(e.target.value))}>{WINDOWS.map((w) => <option key={w} value={w}>{w ? `Last ${w} game${w > 1 ? 's' : ''}` : 'Whole season'}</option>)}</select>
          <select aria-label="Who" data-no-viewbar value={who} onChange={(e) => setWho(e.target.value as typeof who)}><option value="all">Everyone</option><option value="rostered">On GLDL rosters</option><option value="free">Free agents</option></select>
          {/* a two-way switch, so it is plain what it does; it changes the points column too, which is the one a phone shows */}
          <span className="chips seg2" role="radiogroup" aria-label="Totals or per game"><button role="radio" aria-checked={!perG} className={`chip ${!perG ? 'on' : ''}`} onClick={() => setPerG(false)}>Totals</button><button role="radio" aria-checked={perG} className={`chip ${perG ? 'on' : ''}`} onClick={() => setPerG(true)}>Per game</button></span>
          {(pos !== 'All' || n !== 0 || who !== 'all' || perG || q) && <button className="chip" onClick={() => { setPos('All'); setN(0); setWho('all'); setPerG(false); setQ(''); }}>Reset filters</button>}
          <input type="search" placeholder="Find a player" value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: 1, minWidth: 140 }} />
        </div>
      </div>
      {weeks.loading && !weeks.data ? <Skeleton rows={8} /> : (
        <>
        <div className="chips seg2" role="radiogroup" aria-label="View" style={{ margin: '0 0 8px' }}><button role="radio" aria-checked={view === 'stats'} className={`chip ${view === 'stats' ? 'on' : ''}`} onClick={() => setView('stats')}>Production</button><button role="radio" aria-checked={view === 'values'} className={`chip ${view === 'values' ? 'on' : ''}`} onClick={() => setView('values')}>Trade value</button></div>
        <DataTable key={view} rows={view === 'values' ? list.filter((r) => (val(r.pid)?.trade ?? 0) > 0) : list} rowKey={(r) => r.pid} initial={{ key: view === 'values' ? 'value' : 'win', dir: 'desc' }} limit={25} cols={[
          { key: 'name', label: 'Player', className: 'namecol', value: (r) => playerName(players.data, r.pid), render: (r) => <PlayerCell pid={r.pid} name={playerName(players.data, r.pid)} pos={r.pos} line={r.team} tag={<MineTag m={mark(r.pid)} />} /> },
          { key: 'gldl', label: 'GLDL', value: (r) => (owner.has(r.pid) ? 1 : 0), render: (r) => { const o = owner.get(r.pid); return o ? <Link to={`/team/${season}/${o.rid}`}><TeamBadge people={o.people} size="sm" /></Link> : <span className="muted small">FA</span>; }, hideMobile: true },
          ...(view === 'values' ? [
            { key: 'value', label: 'Value', stat: 'value', num: true, value: (r: Row) => val(r.pid)?.trade ?? null, render: (r: Row) => <b>{Math.round(val(r.pid)?.trade ?? 0).toLocaleString()}</b>, info: 'Trade value on the 0 to 10,000 scale: this season and the long term together.' },
            { key: 'vwin', label: 'This season', num: true, value: (r: Row) => val(r.pid)?.win ?? null, render: (r: Row) => Math.round(val(r.pid)?.win ?? 0).toLocaleString(), info: 'What he is worth for the rest of this season only.' },
            { key: 'vdyn', label: 'Long term', num: true, value: (r: Row) => val(r.pid)?.dyn ?? null, render: (r: Row) => Math.round(val(r.pid)?.dyn ?? 0).toLocaleString(), info: 'What he is worth over the coming seasons.' },
            { key: 'age', label: 'Age', num: true, value: (r: Row) => val(r.pid)?.age ?? null, render: (r: Row) => val(r.pid)?.age ?? '—', hideMobile: true },
            { key: 'vppg', label: 'Pts/G', num: true, value: (r: Row) => (r.games.length ? r.games.reduce((s2, g) => s2 + g.pts, 0) / r.games.length : null), render: (r: Row) => (r.games.length ? num(r.games.reduce((s2, g) => s2 + g.pts, 0) / r.games.length) : '—'), hideMobile: true, info: 'GLDL points per game played this season.' },
          ] : [
          ...(perG
            ? [{ key: 'win', label: `${label} avg`, num: true, value: (r: Row) => (win(r).length ? win(r).reduce((s, g) => s + g.pts, 0) / win(r).length : null), render: (r: Row) => { if (!win(r).length) return '—'; const a = win(r).reduce((s, g) => s + g.pts, 0) / win(r).length; return <b className={`hc ${pointsTone(a, r.pos)}`}>{num(a)}</b>; }, info: 'GLDL points per game over the chosen window of games he actually played.' }]
            : [{ key: 'win', label: `${label} pts`, num: true, value: (r: Row) => win(r).reduce((s, g) => s + g.pts, 0), render: (r: Row) => <b>{num(win(r).reduce((s, g) => s + g.pts, 0))}</b>, info: 'GLDL points over the chosen window of games he actually played.' },
              { key: 'avg', label: 'Avg', num: true, value: (r: Row) => (win(r).length ? win(r).reduce((s, g) => s + g.pts, 0) / win(r).length : null), render: (r: Row) => { if (!win(r).length) return '—'; const a = win(r).reduce((s, g) => s + g.pts, 0) / win(r).length; return <span className={`hc ${pointsTone(a, r.pos)}`}>{num(a)}</span>; } }]),
          { key: 'last', label: 'Last game', num: true, value: (r: Row) => r.games[r.games.length - 1]?.pts ?? null, render: (r: Row) => { const g = r.games[r.games.length - 1]; return g ? <span><span className={`hc ${pointsTone(g.pts, r.pos)}`}>{num(g.pts)}</span> <span className="muted small">wk {g.w}</span></span> : '—'; } },
          { key: 'season', label: 'Season', num: true, value: (r: Row) => r.games.reduce((s: number, g: { pts: number }) => s + g.pts, 0), render: (r: Row) => num(r.games.reduce((s: number, g: { pts: number }) => s + g.pts, 0)), hideMobile: true },
          { key: 'gp', label: 'GP', num: true, value: (r: Row) => r.games.length, hideMobile: true },
          ...statCols.map((col) => ({ key: `st:${col.key}`, label: col.label, num: true, info: `${col.info}${perG && col.fmt === 'int' ? ', per game' : ''} (${col.group}).`, hideMobile: !mobileKeys.includes(col.key),
            value: (r: Row) => { const v = col.get(tot(r)); return v == null ? null : perG && col.fmt === 'int' ? v / Math.max(1, win(r).length) : v; },
            render: (r: Row) => { const v = col.get(tot(r)), g = Math.max(1, win(r).length), tone = gameTone(col.key, v == null ? null : col.fmt === 'int' || col.fmt === 'pair' || !col.fmt ? v / g : v, r.pos), txt = showStat(col, tot(r), perG && col.fmt === 'int' ? win(r).length : undefined); return tone ? <span className={`hc ${tone}`}>{txt}</span> : txt; } })),
          ...(pos === 'K' || pos === 'DEF' ? [] : [
            { key: 'tgtsh', label: 'Tgt %', stat: 'share', num: true, value: (r: Row) => sh(r)?.tgtShare ?? -1, render: (r: Row) => pctTxt(sh(r)?.tgtShare), hideMobile: true, info: 'Share of his NFL team’s targets in the same games. More on Target & touch share.' },
            { key: 'attsh', label: 'Carry %', num: true, value: (r: Row) => sh(r)?.attShare ?? -1, render: (r: Row) => pctTxt(sh(r)?.attShare), hideMobile: true, info: 'Share of his NFL team’s carries in the same games.' },
            { key: 'ptssh', label: 'Pts %', num: true, value: (r: Row) => sh(r)?.ptsShare ?? -1, render: (r: Row) => pctTxt(sh(r)?.ptsShare), hideMobile: true, info: 'Share of the GLDL points scored by his NFL team’s QBs, RBs, WRs and TEs in the same games.' },
          ]),
          ]),
        ]} />
        </>
      )}
      {/* next season's rookies sit under the table, not above it (Kyle, Dec 24, 2026) */}
      {who !== 'rostered' && <ProspectStrip pos={pos} q={q} max={q ? 6 : 4} />}
      <p className="muted small">From Sleeper’s weekly stat lines, scored with GLDL settings. “Last N” counts the games he played, skipping byes and missed games. Colours go by his per-game numbers for his position: deep green a big number, red a poor one. Shares: <Link to="/players/stats?tab=share">Target & touch share</Link>. The Values view shows the same players by trade value; tiers, team totals and risers are on <Link to="/players/values">Values</Link>.</p>
    </>
  );
}
