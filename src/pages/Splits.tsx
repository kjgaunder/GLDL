import { liveParams } from '../lib/query';
// Player splits: how one to three players score by time of year, by NFL week and against each NFL team.
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useTabParam } from '../components/nav';
import { useAll, usePlayers } from './exploreData';
import { useLeague } from '../lib/context';
import { useMyPerson } from '../lib/gameday';
import { useAsync } from '../lib/hooks';
import { sleeper } from '../lib/sleeper';
import { fantasyPoints } from '../lib/scoring';
import { playerName, playerPositions } from '../lib/allData';
import { avgOf, byFantasyPart, byMonth, byOpp, byStretch, byVenue, byWeek, type Bucket, type GameLine } from '../lib/splits';
import { DataStatus } from '../components/ui';
import { Skeleton } from '../components/kit';
import { distinct, whole } from '../lib/format';

const FIRST_SEASON = 2012;
type Range = 'gldl' | 'career' | 'last3';
type Tab = 'time' | 'week' | 'opp';
const COLORS = ['#1d5fe0', '#e0603a', '#1f8a57'];

/** Every game a player actually played in the chosen seasons, scored with GLDL rules. */
export function useSplitLines(pid: string | null, seasons: string[]) {
  const all = useAll();
  const { current } = useLeague();
  const cur = current.data;
  return useAsync(async () => {
    if (!pid || !cur || !seasons.length) return null;
    const sc = (s: string) => (all.data?.seasons.find((x) => x.season === s) ?? cur).league.scoring_settings ?? {};
    const per = await Promise.all(seasons.map(async (s) => {
      const [a, g] = await Promise.all([sleeper.playerWeekly(pid, s).then((r) => r.data).catch(() => null), sleeper.schedule(s, 6 * 3_600_000).then((r) => r.data).catch(() => null)]);
      const out: GameLine[] = [];
      for (const [wk, line] of Object.entries(a ?? {})) {
        if (!line?.stats || (line.stats.gp ?? 1) === 0) continue;
        const team = line.team ?? null; const game = g?.find((x) => x.week === Number(wk) && (x.home === team || x.away === team));
        out.push({ season: s, week: Number(wk), date: game?.date ?? line.date ?? null, team, opp: line.opponent ?? (game ? (game.home === team ? game.away : game.home) : null), home: game ? game.home === team : null, pts: fantasyPoints(line.stats, sc(s)) });
      }
      return out;
    }));
    return per.flat().sort((x, y) => x.season.localeCompare(y.season) || x.week - y.week);
  }, [pid, seasons.join(','), cur?.season, all.data]);
}

export default function Splits() {
  const players = usePlayers();
  const all = useAll();
  const { current, week, nfl } = useLeague();
  const cur = current.data;
  const [me] = useMyPerson();
  const [sp, setSp] = useSearchParams();
  const tk = useTabParam(); // its own key on the Player stats page
  const tab = (sp.get(tk) as Tab) || 'time';
  const range = (sp.get('range') as Range) || 'gldl';
  const set = (k: string, v: string | null) => { const n = liveParams(sp); if (v) n.set(k, v); else n.delete(k); setSp(n, { replace: true }); };
  const rostered = useMemo(() => (cur ? cur.rosters.flatMap((r) => r.players ?? []) : []), [cur]);
  const mine = cur?.rosters.find((r) => cur.teams.find((t) => t.rosterId === r.roster_id)?.people.includes(me ?? ''));
  const ids = (sp.get('p') ?? '').split(',').filter(Boolean);
  const pids = (ids.length ? ids : [mine?.starters?.find((x) => x && x !== '0') ?? rostered[0]].filter(Boolean) as string[]).slice(0, 3);
  const setP = (i: number, v: string) => { const n = [...pids]; if (v) n[i] = v; else n.splice(i, 1); set('p', [...new Set(n.filter(Boolean))].join(',') || null); };
  const names = useMemo(() => {
    if (!players.data) return [] as { id: string; label: string }[];
    const ros = new Set(rostered);
    return Object.values(players.data).filter((p) => ros.has(p.player_id) || (p.team && ['QB', 'RB', 'WR', 'TE', 'K'].includes(p.position ?? ''))).map((p) => ({ id: p.player_id, label: `${playerName(players.data, p.player_id)} (${p.position ?? '?'}${p.team ? `, ${p.team}` : ''})` })).sort((a, b) => a.label.localeCompare(b.label));
  }, [players.data, rostered]);
  const curSeason = Number(cur?.season ?? nfl.data?.season ?? new Date().getFullYear());
  const gldlFirst = Number(all.data?.seasons[all.data.seasons.length - 1]?.season ?? curSeason);
  const firstFor = (pid: string) => { const yx = players.data?.[pid]?.years_exp; return Math.max(FIRST_SEASON, yx != null ? curSeason - yx : FIRST_SEASON); };
  const from = range === 'last3' ? curSeason - 2 : range === 'gldl' ? gldlFirst : Math.min(...pids.map(firstFor), curSeason);
  const seasons = Array.from({ length: Math.max(0, curSeason - from + 1) }, (_, i) => String(from + i));
  const playoffStart = cur?.league.settings.playoff_week_start || 15;
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow"><Link to="/players/stats">Player stats</Link></div><h1>Player splits</h1></div></div>
      <DataStatus states={[players, current]} />
      <p className="muted small" style={{ marginTop: 0 }}>How a player scores at different times of the year, in each NFL week, and against each NFL team. Every game he played, scored with GLDL rules. Compare up to three players.</p>
      <datalist id="split-players">{names.map((n) => <option key={n.id} value={n.label} />)}</datalist>
      <div className="sp-pick">
        {[0, 1, 2].slice(0, Math.min(3, pids.length + 1)).map((i) => <PlayerBox key={`${i}-${pids[i] ?? ''}`} i={i} pid={pids[i]} names={names} onPick={(v) => setP(i, v)} label={players.data && pids[i] ? playerName(players.data, pids[i]) : ''} />)}
      </div>
      <div className="chips" style={{ margin: '8px 0' }}>
        {([['gldl', `GLDL years (${gldlFirst}–${curSeason})`], ['last3', 'Last 3 seasons'], ['career', 'Whole career']] as [Range, string][]).map(([k, l]) => <button key={k} className={`chip ${range === k ? 'on' : ''}`} onClick={() => set('range', k === 'gldl' ? null : k)}>{l}</button>)}
      </div>
      <div className="page-tabs" role="tablist">
        {([['time', 'Time of year'], ['week', 'By week'], ['opp', 'Vs NFL teams']] as [Tab, string][]).map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={`pt-link ${tab === k ? 'on' : ''}`} onClick={() => set(tk, k === 'time' ? null : k)}>{l}</button>)}
      </div>
      {!pids.length ? <div className="card empty">Pick a player.</div> : <SplitBody pids={pids} seasons={seasons} tab={tab} playoffStart={playoffStart} week={week} curSeason={String(curSeason)} />}
    </>
  );
}

function PlayerBox({ i, pid, names, onPick, label }: { i: number; pid?: string; names: { id: string; label: string }[]; onPick: (v: string) => void; label: string }) {
  const [q, setQ] = useState('');
  const pick = (v: string) => { setQ(v); const hit = names.find((n) => n.label === v); if (hit) { onPick(hit.id); setQ(''); } };
  return (
    <label className="sp-box" style={{ borderColor: COLORS[i] }}>
      <span className="small muted">{i === 0 ? 'Player' : 'Compare with'}</span>
      <span style={{ display: 'flex', gap: 6 }}>
        <input list="split-players" value={q} placeholder={label || 'Type a name…'} onChange={(e) => pick(e.target.value)} aria-label={`Player ${i + 1}`} />
        {pid && i > 0 && <button type="button" className="chip" onClick={() => onPick('')} aria-label="Remove player">✕</button>}
      </span>
    </label>
  );
}

function SplitBody({ pids, seasons, tab, playoffStart, week, curSeason }: { pids: string[]; seasons: string[]; tab: Tab; playoffStart: number; week: number; curSeason: string }) {
  const players = usePlayers();
  const A = useSplitLines(pids[0] ?? null, seasons), B = useSplitLines(pids[1] ?? null, seasons), C = useSplitLines(pids[2] ?? null, seasons);
  const sched = useAsync(() => sleeper.schedule(curSeason).then((r) => r.data ?? []).catch(() => []), [curSeason]);
  const [min, setMin] = useState(1);
  const data = [A, B, C].slice(0, pids.length);
  if (data.some((d) => d.loading && !d.data)) return <Skeleton rows={6} h={34} />;
  const lines = data.map((d) => d.data ?? []);
  const nm = (p: string) => playerName(players.data, p);
  if (lines.every((l) => !l.length)) return <div className="card empty">No games found for {pids.map(nm).join(' or ')} in {seasons[0]}–{seasons[seasons.length - 1]}.</div>;
  // this week's opponent for each player, from the NFL schedule
  const nextOpp = pids.map((p) => { const team = /^[A-Z]{2,3}$/.test(p) ? p : players.data?.[p]?.team; const g = sched.data?.find((x) => x.week === week && (x.home === team || x.away === team)); return g && team ? (g.home === team ? g.away : g.home) : null; });
  const summary = (
    <div className="sp-sum">
      {pids.map((p, i) => { const ls = lines[i]; const o = nextOpp[i]; const vs = o ? ls.filter((l) => l.opp === o) : [];
        return <div key={p} className="card pad" style={{ borderTop: `4px solid ${COLORS[i]}` }}>
          <div className="eyebrow">{(/^[A-Z]{2,3}$/.test(p) ? ['DEF'] : playerPositions(players.data, p))[0] ?? ''}</div>
          <b><Link to={`/explore/player/${p}`}>{nm(p)}</Link></b>
          <div className="small">{ls.length} game{ls.length === 1 ? '' : 's'} · {whole(avgOf(ls))} a game</div>
          {o && week > 0 && week < 19 && <div className="small" style={{ marginTop: 4 }}>This week vs <b>{o}</b>: {vs.length ? <>{whole(avgOf(vs))} a game in {vs.length} before ({diffTxt(avgOf(vs) - avgOf(ls))})</> : 'no games against them yet'}</div>}
        </div>; })}
    </div>
  );
  const sets: [string, (l: GameLine[]) => Bucket[]][] = tab === 'time'
    ? [['Stretch of the season', byStretch], ['Month', byMonth], ['Fantasy season', (l) => byFantasyPart(l, playoffStart)], ['Home or away', byVenue]]
    : tab === 'week' ? [['NFL week', byWeek]] : [['Against each NFL team', byOpp]];
  return (
    <>
      {summary}
      {tab === 'opp' && <div className="chips" style={{ margin: '6px 0' }}><span className="small muted" style={{ alignSelf: 'center' }}>Show teams faced</span>{[1, 2, 3].map((n) => <button key={n} className={`chip ${min === n ? 'on' : ''}`} onClick={() => setMin(n)}>{n}+ time{n > 1 ? 's' : ''}</button>)}</div>}
      {sets.map(([title, fn]) => <SplitTable key={title} title={title} pids={pids} buckets={lines.map(fn)} names={pids.map(nm)} min={tab === 'opp' ? min : 1} />)}
      <p className="muted small">Average points per game played, scored with GLDL rules for that season (seasons before the league use today’s rules). The colored number is the difference from that player’s own average over the same seasons. Few games make a split noisy: one big game can swing it, so lean on rows with more games. Byes and games he missed aren’t counted. Months use the game date.</p>
    </>
  );
}

const signed = (d: number) => (whole(d) === whole(0) ? '±0' : `${d > 0 ? '+' : ''}${whole(d)}`);
const diffTxt = (d: number) => `${signed(d)} vs his usual`;

function SplitTable({ title, pids, buckets, names, min }: { title: string; pids: string[]; buckets: Bucket[][]; names: string[]; min: number }) {
  const [open, setOpen] = useState<string | null>(null);
  // row order: the first player's order, then any keys only the others have
  const keys = [...new Set(buckets.flatMap((b) => b.map((x) => x.key)))].filter((k) => buckets.some((b) => (b.find((x) => x.key === k)?.games ?? 0) >= min));
  if (!keys.length) return <section className="card pad"><h3 style={{ marginTop: 0 }}>{title}</h3><div className="empty">No games in these seasons{min > 1 ? ` against a team ${min}+ times` : ''}.</div></section>;
  const label = (k: string) => buckets.flatMap((b) => b).find((x) => x.key === k)!.label;
  const fmt = buckets.map((b) => { const vs = keys.map((k) => b.find((x) => x.key === k)?.avg).filter((v): v is number => v != null); const f = distinct(vs); return (v: number) => f[vs.indexOf(v)] ?? whole(v); });
  const maxAvg = Math.max(1, ...buckets.flatMap((b) => b.map((x) => x.avg)));
  return (
    <section className="card pad sp-tbl">
      <h3 style={{ marginTop: 0 }}>{title}</h3>
      <div className="tbl-wrap"><table className="tbl">
        <thead><tr><th>{title === 'NFL week' ? 'Week' : title === 'Against each NFL team' ? 'Opponent' : 'Split'}</th>{pids.map((p, i) => <th key={p} className="num" style={{ color: COLORS[i] }}>{names[i]}</th>)}</tr></thead>
        <tbody>
          {keys.flatMap((k) => [
              <tr key={k} onClick={() => setOpen(open === k ? null : k)} style={{ cursor: 'pointer' }}>
                <td><b>{label(k)}</b></td>
                {buckets.map((b, i) => { const x = b.find((y) => y.key === k); if (!x || x.games < min) return <td key={i} className="num muted">—</td>;
                  return <td key={i} className="num"><div className="sp-cell"><span className="sp-bar" style={{ width: `${(x.avg / maxAvg) * 100}%`, background: COLORS[i] }} /><b className="mono">{fmt[i](x.avg)}</b> <span className={`sp-d ${x.diff >= 0.5 ? 'up' : x.diff <= -0.5 ? 'down' : ''}`}>{signed(x.diff)}</span><span className="small muted"> · {x.games} g</span></div></td>; })}
              </tr>,
              open === k && <tr key={`${k}-d`} className="sp-games"><td colSpan={pids.length + 1}>{buckets.map((b, i) => { const x = b.find((y) => y.key === k); return x ? <div key={i} className="small"><b style={{ color: COLORS[i] }}>{names[i]}:</b> {x.lines.map((l) => `${l.season} Wk ${l.week}${l.opp ? ` ${l.home === false ? '@' : 'vs'} ${l.opp}` : ''} ${whole(l.pts)}`).join(' · ')} <span className="muted">(best {whole(x.best)}, worst {whole(x.worst)})</span></div> : null; })}</td></tr>,
          ])}
        </tbody>
      </table></div>
      <div className="small muted">Tap a row for the games behind it.</div>
    </section>
  );
}

/** The splits for one player, as a tab on his player page (GLDL years, all three views). */
export function PlayerSplits({ pid }: { pid: string }) {
  const all = useAll();
  const { current, week } = useLeague();
  const [tab, setTab] = useState<Tab>('time');
  const cur = current.data;
  if (!cur || !all.data) return <Skeleton rows={4} h={34} />;
  const first = Number(all.data.seasons[all.data.seasons.length - 1].season), last = Number(cur.season);
  const seasons = Array.from({ length: last - first + 1 }, (_, i) => String(first + i));
  return (
    <>
      <div className="chips" style={{ marginBottom: 6 }}>{([['time', 'Time of year'], ['week', 'By week'], ['opp', 'Vs NFL teams']] as [Tab, string][]).map(([k, l]) => <button key={k} className={`chip ${tab === k ? 'on' : ''}`} onClick={() => setTab(k)}>{l}</button>)}<Link className="eyebrow" style={{ alignSelf: 'center' }} to={`/players/stats?tab=splits&p=${pid}`}>Compare or whole career ›</Link></div>
      <SplitBody pids={[pid]} seasons={seasons} tab={tab} playoffStart={cur.league.settings.playoff_week_start || 15} week={week} curSeason={cur.season} />
    </>
  );
}
