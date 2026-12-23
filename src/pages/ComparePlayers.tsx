import { liveParams } from '../lib/query';
// Compare up to three players side by side: value, age, team, scoring by season and week-by-week points.
import { PlayerPicker } from '../components/PlayerPicker';
import { colsFor, liveCols, showStat } from '../lib/posStats';
import { BarKey, Bars } from '../components/Bars';
import { Link, useSearchParams } from 'react-router-dom';
import { useLeague } from '../lib/context';
import { useAsync } from '../lib/hooks';
import { sleeper } from '../lib/sleeper';
import { fantasyPoints } from '../lib/scoring';
import { playerName, playerPositions } from '../lib/allData';
import { useValues } from './valueData';
import { num } from '../lib/format';
import { Skeleton } from '../components/kit';
import { teamPeopleLabel } from '../lib/model';
import { useUrlSeason } from '../components/nav';

const COLORS = ['#007eae', '#f36032', '#1f8a57'];

export default function ComparePlayers() {
  const [sp, setSp] = useSearchParams();
  const ids = (sp.get('p') ?? '').split(',').filter(Boolean).slice(0, 3);
  const V = useValues();
  const { current } = useLeague();
  const cur = current.data;
  const last = cur ? Number(cur.season) : 2026;
  const seasons = [last - 2, last - 1, last].map(String);
  const [season, setSeason] = useUrlSeason(String(last), seasons);
  const players = V.players.data;
  const setIds = (xs: string[]) => setSp((p) => { const n = liveParams(p); if (xs.length) n.set('p', xs.join(',')); else n.delete('p'); return n; }, { replace: true });
  const sc = cur?.league.scoring_settings ?? {};
  const seasonLines = useAsync(async () => Promise.all(seasons.map((s) => sleeper.seasonStats(s).then((r) => r.data).catch(() => []))), [seasons.join()]);
  const weekly = useAsync(async () => Promise.all(ids.map((id) => sleeper.playerWeekly(id, season).then((r) => r.data).catch(() => null))), [ids.join(), season]);
  const owner = (pid: string) => { const r = cur?.rosters.find((x) => [...(x.players ?? []), ...(x.reserve ?? []), ...(x.taxi ?? [])].includes(pid)); const t = r && cur?.teams.find((x) => x.rosterId === r.roster_id); return t; };
  const ranked = V.vals ? [...V.vals.values()].filter((x) => x.trade > 0 && x.pos !== 'K' && x.pos !== 'DEF').sort((a, b) => b.trade - a.trade) : [];
  const rows: [string, (pid: string) => React.ReactNode][] = [
    ['Position · NFL team', (pid) => `${playerPositions(players, pid)[0] ?? '?'} · ${players?.[pid]?.team ?? 'FA'}`],
    ['Age', (pid) => players?.[pid]?.age ?? '—'],
    ['GLDL team', (pid) => { const t = owner(pid); return t ? <Link to={`/team/${t.season}/${t.rosterId}`}>{teamPeopleLabel(t.people)}</Link> : 'Free agent'; }],
    ['Trade value', (pid) => { const v = V.vals?.get(pid); return v ? <b>{Math.round(v.trade).toLocaleString()}</b> : '—'; }],
    ['Overall rank', (pid) => { const i = ranked.findIndex((x) => x.pid === pid); return i >= 0 ? `#${i + 1}` : '—'; }],
    ['This season', (pid) => { const v = V.vals?.get(pid); return v ? Math.round(v.win).toLocaleString() : '—'; }],
    ['Long term', (pid) => { const v = V.vals?.get(pid); return v ? Math.round(v.dyn).toLocaleString() : '—'; }],
    ...seasons.map((s, si) => [`${s} points per game`, (pid: string) => { const l = seasonLines.data?.[si]?.find((x) => x.player_id === pid); const gp = l?.stats?.gp ?? 0; return l && gp ? `${num((fantasyPoints(l.stats, sc) / gp))} (${gp} g)` : '—'; }] as [string, (pid: string) => React.ReactNode]),
  ];
  // season stat lines for the chosen season: each player's own position stats plus anything else he did
  const si = seasons.indexOf(season);
  const lineOf = (pid: string) => seasonLines.data?.[si]?.find((x) => x.player_id === pid)?.stats ?? null;
  const statCols = liveCols([...new Map(ids.flatMap((pid) => colsFor(playerPositions(players, pid)[0] ?? 'WR')).map((c) => [c.key, c])).values()], ids.map(lineOf));
  rows.push(...statCols.map((c) => [`${season} ${c.label}`, (pid: string) => showStat(c, lineOf(pid))] as [string, (pid: string) => React.ReactNode]));
  // weekly lines
  const series = ids.map((_id, i) => Array.from({ length: 17 }, (_, w) => { const l = weekly.data?.[i]?.[String(w + 1)]; return l ? fantasyPoints(l.stats, sc) : null; }));
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow">Players</div><h1>Compare players</h1></div></div>
      <div className="pp-sel" style={{ marginBottom: 12 }}>
        {[0, 1, 2].slice(0, Math.min(3, ids.length + 1)).map((i) => <PlayerPicker key={i} label={i === 0 ? 'Player' : 'Compare with'} placeholder="Add a player" none={ids[i] ? 'Remove' : undefined} color={ids[i] ? COLORS[i] : undefined} pid={ids[i]} exclude={ids.filter((_, k) => k !== i)} onPick={(v) => setIds(v ? Object.assign([...ids], { [i]: v }) : ids.filter((_, k) => k !== i))} />)}
      </div>
      {!ids.length ? <div className="card empty">Add two or three players to compare them.</div> : !players ? <Skeleton rows={5} /> : (
        <>
          <div className="tbl-wrap card"><table className="tbl" data-nosort>
            <thead><tr><th></th>{ids.map((id, i) => <th key={id} style={{ color: '#fff', boxShadow: `inset 0 4px 0 ${COLORS[i]}` }}><Link to={`/explore/player/${id}`} style={{ color: 'inherit' }}>{playerName(players, id)}</Link></th>)}</tr></thead>
            <tbody>{rows.map(([k, f]) => <tr key={k}><td className="muted small">{k}</td>{ids.map((id) => <td key={id}>{f(id)}</td>)}</tr>)}</tbody>
          </table></div>
          <section className="card pad" style={{ marginTop: 12 }}>
            <div className="sechead" style={{ marginTop: 0 }}><h3>Week by week</h3><select aria-label="Season" data-page-season value={season} onChange={(e) => setSeason(e.target.value)}>{seasons.map((s) => <option key={s}>{s}</option>)}</select></div>
            {weekly.loading && !weekly.data ? <Skeleton rows={1} h={120} /> : (
              <><Bars label="Weekly points" labels={Array.from({ length: 17 }, (_, w) => String(w + 1))} series={series.map((v, i) => ({ name: playerName(players, ids[i]), color: COLORS[i], values: v }))} fmt={(v) => v.toFixed(1)} />
              <BarKey items={ids.map((id, i) => [playerName(players, id), COLORS[i]] as [string, string])} /></>
            )}
            <p className="muted small" style={{ margin: 0 }}>GLDL scoring from Sleeper’s weekly stats. Missing bars are weeks he didn’t play.</p>
          </section>
        </>
      )}
    </>
  );
}
