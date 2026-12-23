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

const POS = ['All', 'QB', 'RB', 'WR', 'TE', 'K', 'DEF'];
const WINDOWS = [1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 0]; // 0 = whole season

interface Row { pid: string; pos: string; team: string; games: { w: number; pts: number; st: Record<string, number> }[] }

export default function PlayerStats() {
  const mark = useMarks();
  const { current, week } = useLeague();
  const cur = current.data;
  const players = usePlayers();
  const season = cur?.season ?? '';
  const lastWeek = Math.max(1, Math.min(18, week || 18));
  const [pos, setPos] = usePref('stats.pos', 'All');
  const [n, setN] = usePref('stats.n', 3);
  const [who, setWho] = usePref<'all' | 'rostered' | 'free'>('stats.who', 'all');
  const [q, setQ] = useState('');
  const [perG, setPerG] = usePref('stats.perG', false);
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
  const list = rows.filter((r) => (pos === 'All' || r.pos === pos) && (who === 'all' || (who === 'rostered') === owner.has(r.pid)) && (!t || playerName(players.data, r.pid).toLowerCase().includes(t)));
  const label = n ? `Last ${n}` : 'Season';
  const totals = new Map<string, St>();
  const tot = (r: Row) => { const key = `${r.pid}:${n}`; let t = totals.get(key); if (!t) { t = sumLines(win(r).map((g) => g.st)); totals.set(key, t); } return t; };
  const statCols = liveCols(colsFor(pos === 'All' ? '' : pos), list.map(tot));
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
          <button className={`chip ${perG ? 'on' : ''}`} onClick={() => setPerG(!perG)} aria-pressed={perG}>Per game</button>
          {(pos !== 'All' || n !== 3 || who !== 'all' || perG || q) && <button className="chip" onClick={() => { setPos('All'); setN(3); setWho('all'); setPerG(false); setQ(''); }}>Reset filters</button>}
          <input type="search" placeholder="Find a player" value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: 1, minWidth: 140 }} />
        </div>
      </div>
      {weeks.loading && !weeks.data ? <Skeleton rows={8} /> : (
        <DataTable rows={list} rowKey={(r) => r.pid} initial={{ key: 'win', dir: 'desc' }} limit={25} cols={[
          { key: 'name', label: 'Player', className: 'namecol', value: (r) => playerName(players.data, r.pid), render: (r) => <PlayerCell pid={r.pid} name={playerName(players.data, r.pid)} pos={r.pos} line={r.team} tag={<MineTag m={mark(r.pid)} />} /> },
          { key: 'gldl', label: 'GLDL', value: (r) => (owner.has(r.pid) ? 1 : 0), render: (r) => { const o = owner.get(r.pid); return o ? <Link to={`/team/${season}/${o.rid}`}><TeamBadge people={o.people} size="sm" /></Link> : <span className="muted small">FA</span>; }, hideMobile: true },
          { key: 'win', label: `${label} pts`, num: true, value: (r) => win(r).reduce((s, g) => s + g.pts, 0), render: (r) => <b>{num(win(r).reduce((s, g) => s + g.pts, 0))}</b>, info: 'GLDL points over the chosen window of games he actually played.' },
          { key: 'avg', label: 'Avg', num: true, value: (r) => win(r).length ? win(r).reduce((s, g) => s + g.pts, 0) / win(r).length : null, render: (r) => win(r).length ? num((win(r).reduce((s, g) => s + g.pts, 0) / win(r).length)) : '—' },
          { key: 'last', label: 'Last game', num: true, value: (r) => r.games[r.games.length - 1]?.pts ?? null, render: (r) => { const g = r.games[r.games.length - 1]; return g ? <span>{num(g.pts)} <span className="muted small">wk {g.w}</span></span> : '—'; } },
          { key: 'season', label: 'Season', num: true, value: (r) => r.games.reduce((s, g) => s + g.pts, 0), render: (r) => num(r.games.reduce((s, g) => s + g.pts, 0)), hideMobile: true },
          { key: 'gp', label: 'GP', num: true, value: (r) => r.games.length, hideMobile: true },
          ...statCols.map((col) => ({ key: `st:${col.key}`, label: col.label, num: true, info: `${col.info}${perG && col.fmt === 'int' ? ', per game' : ''} (${col.group}).`, hideMobile: !mobileKeys.includes(col.key),
            value: (r: Row) => { const v = col.get(tot(r)); return v == null ? null : perG && col.fmt === 'int' ? v / Math.max(1, win(r).length) : v; },
            render: (r: Row) => showStat(col, tot(r), perG && col.fmt === 'int' ? win(r).length : undefined) })),
          ...(pos === 'K' || pos === 'DEF' ? [] : [
            { key: 'tgtsh', label: 'Tgt %', stat: 'share', num: true, value: (r: Row) => sh(r)?.tgtShare ?? -1, render: (r: Row) => pctTxt(sh(r)?.tgtShare), hideMobile: true, info: 'Share of his NFL team’s targets in the same games. More on Target & touch share.' },
            { key: 'attsh', label: 'Carry %', num: true, value: (r: Row) => sh(r)?.attShare ?? -1, render: (r: Row) => pctTxt(sh(r)?.attShare), hideMobile: true, info: 'Share of his NFL team’s carries in the same games.' },
            { key: 'ptssh', label: 'Pts %', num: true, value: (r: Row) => sh(r)?.ptsShare ?? -1, render: (r: Row) => pctTxt(sh(r)?.ptsShare), hideMobile: true, info: 'Share of the GLDL points scored by his NFL team’s QBs, RBs, WRs and TEs in the same games.' },
          ]),
        ]} />
      )}
      <p className="muted small">From Sleeper’s weekly stat lines, scored with GLDL settings. “Last N” counts the games he played, skipping byes and missed games. Shares: <Link to="/players/stats?tab=share">Target & touch share</Link>. No values here: just production.</p>
    </>
  );
}
