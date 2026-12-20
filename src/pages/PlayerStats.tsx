// Stats only, no values: every player's GLDL points over his last N games, with the key box-score numbers.
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLeague } from '../lib/context';
import { useAsync } from '../lib/hooks';
import { sleeper, type SStatLine } from '../lib/sleeper';
import { fantasyPoints } from '../lib/scoring';
import { playerName } from '../lib/allData';
import { usePlayers } from './exploreData';
import { dp } from '../lib/format';
import { DataTable, Skeleton, TeamBadge } from '../components/kit';
import { DataStatus } from '../components/ui';

const POS = ['All', 'QB', 'RB', 'WR', 'TE', 'K', 'DEF'];
const WINDOWS = [1, 2, 3, 4, 5, 6, 7, 8, 10, 12, 0]; // 0 = whole season

interface Row { pid: string; pos: string; team: string; games: { w: number; pts: number; st: Record<string, number> }[] }

export default function PlayerStats() {
  const { current, week } = useLeague();
  const cur = current.data;
  const players = usePlayers();
  const season = cur?.season ?? '';
  const lastWeek = Math.max(1, Math.min(18, week || 18));
  const [pos, setPos] = useState('All');
  const [n, setN] = useState(3);
  const [who, setWho] = useState<'all' | 'rostered' | 'free'>('all');
  const [q, setQ] = useState('');
  const weeks = useAsync(async () => {
    if (!season) return [] as SStatLine[][];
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
  const sum = (r: Row, k: string) => win(r).reduce((t, g) => t + (g.st[k] ?? 0), 0);
  const t = q.trim().toLowerCase();
  const list = rows.filter((r) => (pos === 'All' || r.pos === pos) && (who === 'all' || (who === 'rostered') === owner.has(r.pid)) && (!t || playerName(players.data, r.pid).toLowerCase().includes(t)));
  const label = n ? `Last ${n}` : 'Season';
  const yds = (r: Row) => sum(r, 'pass_yd') + sum(r, 'rush_yd') + sum(r, 'rec_yd');
  const tds = (r: Row) => sum(r, 'pass_td') + sum(r, 'rush_td') + sum(r, 'rec_td');
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow">{season} · stats only</div><h1>Player stats</h1></div><DataStatus states={[weeks]} /></div>
      <div className="card pad" style={{ marginBottom: 10 }}>
        <div className="chips">{POS.map((x) => <button key={x} className={`chip ${pos === x ? 'on' : ''}`} onClick={() => setPos(x)}>{x}</button>)}</div>
        <div className="chips" style={{ marginTop: 6, alignItems: 'center' }}>
          <label className="small muted" htmlFor="ps-n">Window</label>
          <select id="ps-n" value={n} onChange={(e) => setN(Number(e.target.value))}>{WINDOWS.map((w) => <option key={w} value={w}>{w ? `Last ${w} game${w > 1 ? 's' : ''}` : 'Whole season'}</option>)}</select>
          <select aria-label="Who" value={who} onChange={(e) => setWho(e.target.value as typeof who)}><option value="all">Everyone</option><option value="rostered">On GLDL rosters</option><option value="free">Free agents</option></select>
          <input type="search" placeholder="Find a player" value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: 1, minWidth: 140 }} />
        </div>
      </div>
      {weeks.loading && !weeks.data ? <Skeleton rows={8} /> : (
        <DataTable rows={list} rowKey={(r) => r.pid} initial={{ key: 'win', dir: 'desc' }} cols={[
          { key: 'name', label: 'Player', value: (r) => playerName(players.data, r.pid), render: (r) => <span><span className={`pos ${r.pos}`}>{r.pos}</span> <Link to={`/explore/player/${r.pid}`}>{playerName(players.data, r.pid)}</Link> <span className="muted small">{r.team}</span></span> },
          { key: 'gldl', label: 'GLDL', value: (r) => (owner.has(r.pid) ? 1 : 0), render: (r) => { const o = owner.get(r.pid); return o ? <Link to={`/team/${season}/${o.rid}`}><TeamBadge people={o.people} size="sm" /></Link> : <span className="muted small">FA</span>; }, hideMobile: true },
          { key: 'win', label: `${label} pts`, num: true, value: (r) => win(r).reduce((s, g) => s + g.pts, 0), render: (r) => <b>{win(r).reduce((s, g) => s + g.pts, 0).toFixed(dp())}</b>, info: 'GLDL points over the chosen window of games he actually played.' },
          { key: 'avg', label: 'Avg', num: true, value: (r) => win(r).length ? win(r).reduce((s, g) => s + g.pts, 0) / win(r).length : null, render: (r) => win(r).length ? (win(r).reduce((s, g) => s + g.pts, 0) / win(r).length).toFixed(dp()) : '—' },
          { key: 'last', label: 'Last game', num: true, value: (r) => r.games[r.games.length - 1]?.pts ?? null, render: (r) => { const g = r.games[r.games.length - 1]; return g ? <span>{g.pts.toFixed(dp())} <span className="muted small">wk {g.w}</span></span> : '—'; } },
          { key: 'season', label: 'Season', num: true, value: (r) => r.games.reduce((s, g) => s + g.pts, 0), render: (r) => r.games.reduce((s, g) => s + g.pts, 0).toFixed(dp()), hideMobile: true },
          { key: 'gp', label: 'GP', num: true, value: (r) => r.games.length, hideMobile: true },
          { key: 'tgt', label: 'Tgt', num: true, value: (r) => sum(r, 'rec_tgt'), render: (r) => Math.round(sum(r, 'rec_tgt')), hideMobile: true, info: 'Targets in the window.' },
          { key: 'rec', label: 'Rec', num: true, value: (r) => sum(r, 'rec'), render: (r) => Math.round(sum(r, 'rec')), hideMobile: true },
          { key: 'yds', label: 'Yds', num: true, value: yds, render: (r) => Math.round(yds(r)), info: 'Passing + rushing + receiving yards in the window.' },
          { key: 'td', label: 'TD', num: true, value: tds, render: (r) => Math.round(tds(r)) },
        ]} />
      )}
      <p className="muted small">From Sleeper’s weekly stat lines, scored with GLDL settings. “Last N” counts the games he played, skipping byes and missed games. No values here: just production.</p>
    </>
  );
}
