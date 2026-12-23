import { liveParams } from '../lib/query';
// Carry Index: how heavily each franchise leaned on its players. Per-player contribution and a 0–100 rating
// with its parts shown, team dependency, all-time leaderboards, and "remove a player" with legal replacements.
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { memoOn } from '../lib/memo';
import { useAll, usePlayers } from './exploreData';
import { useMyPerson } from '../lib/gameday';
import { playerName, playerPositions } from '../lib/allData';
import { teamPeopleLabel } from '../lib/model';
import { CARRY_PARTS, carryRows, withoutPlayer, type CarryRow } from '../lib/carry';
import { usePageTab, useParamKey, useResetParams } from '../components/nav';
import { DataStatus } from '../components/ui';
import { Skeleton } from '../components/kit';
import { margin, whole, pct, plural, scorePair } from '../lib/format';

type Pl = Record<string, import('../lib/sleeper').SPlayer> | undefined;
type Sort = 'index' | 'share' | 'par' | 'top' | 'flips';

/** Every player's Carry Index rows, all seasons (computed once per data load and shared with the team page). */
export function useCarryRows(all: import('../lib/allData').AllData | undefined, players: Record<string, import('../lib/sleeper').SPlayer> | undefined) {
  return useMemo(() => {
    if (!all || !players) return null;
    const posOf = (p: string) => (/^[A-Z]{2,3}$/.test(p) ? ['DEF'] : playerPositions(players, p));
    return memoOn([all, players], 'carry', () => carryRows(all.games, all.raw, (s) => all.seasons.find((x) => x.season === s)?.league.roster_positions ?? [], posOf));
  }, [all, players]);
}

export default function CarryIndex() {
  const all = useAll();
  const players = usePlayers();
  const [me] = useMyPerson();
  const [sp, setSp] = useSearchParams();
  // own filter names on Team analytics, which hosts several pages (season and team stay shared)
  const K = useParamKey(); const reset = useResetParams(K);
  const [tab, bar] = usePageTab([{ key: 'players', label: 'Player contribution' }, { key: 'team', label: 'Team dependency' }, { key: 'boards', label: 'Leaderboards' }, { key: 'how', label: 'How it works' }]);
  const set = (k: string, v: string | null) => setSp((p) => { const n = liveParams(p); if (v == null) n.delete(K(k)); else n.set(K(k), v); return n; }, { replace: true });
  const rows = useCarryRows(all.data, players.data);
  if (!all.data || !rows) return <><Head /><DataStatus states={[all, players]} /><Skeleton rows={4} h={60} /></>;
  const seasons = [...new Set(rows.map((r) => r.season))].sort().reverse();
  const season = sp.get(K('season')) ?? seasons[0] ?? '';
  const sd = all.data.seasons.find((s) => s.season === season);
  const team = sd?.teams.find((t) => t.rosterId === Number(sp.get(K('team')))) ?? sd?.teams.find((t) => me && t.people.includes(me)) ?? sd?.teams[0];
  const pos = sp.get(K('pos')) ?? '';
  if (!rows.length || !sd || !team) return <><Head />{bar}<div className="card empty">Sleeper hasn’t sent enough lineups yet (players need 4+ starts).</div></>;
  const mine = rows.filter((r) => r.season === season && r.rosterId === team.rosterId && (!pos || r.pos === pos));
  return (
    <>
      <Head />
      <DataStatus states={[all, players]} />
      {bar}
      {tab !== 'how' && <div className="pp-sel">
        {tab !== 'boards' ? <select aria-label="Season" value={season} onChange={(e) => reset({ season: e.target.value, tab, team: null, pos: null, bs: null })}>{seasons.map((s) => <option key={s} value={s}>Season {s}</option>)}</select>
          : <select aria-label="Seasons" value={sp.get(K('bs')) ?? 'all'} onChange={(e) => set('bs', e.target.value === 'all' ? null : e.target.value)}><option value="all">All seasons</option>{seasons.map((s) => <option key={s} value={s}>{s}</option>)}</select>}
        {tab !== 'boards' && <select aria-label="Team" value={team.rosterId} onChange={(e) => set('team', e.target.value)}>{sd.teams.map((t) => <option key={t.rosterId} value={t.rosterId}>{teamPeopleLabel(t.people)}</option>)}</select>}
        <select aria-label="Position" value={pos} onChange={(e) => set('pos', e.target.value || null)}><option value="">All positions</option>{['QB', 'RB', 'WR', 'TE', 'K', 'DEF'].map((p) => <option key={p}>{p}</option>)}</select>
      </div>}
      {tab === 'players' && <Players rows={mine} all={rows} players={players.data} />}
      {tab === 'team' && <Team rows={rows} season={season} rosterId={team.rosterId} sd={sd} players={players.data} />}
      {tab === 'boards' && <Boards rows={rows.filter((r) => (sp.get(K('bs')) ?? 'all') === 'all' || r.season === sp.get(K('bs'))).filter((r) => !pos || r.pos === pos)} players={players.data} />}
      {tab === 'how' && <How />}
    </>
  );
}

function Head() { return <div className="pagehead"><div><div className="eyebrow"><Link to="/teams">Franchise analytics</Link></div><h1>Carry Index</h1></div></div>; }
const teamWeeks = (rows: CarryRow[], season: string, rid: number) => { const m = new Map<number, { week: number; team: number; opp: number; won: boolean | null }>(); for (const r of rows) if (r.season === season && r.rosterId === rid) for (const x of r.weeks) m.set(x.week, { week: x.week, team: x.team, opp: x.opp, won: x.won }); return [...m.values()].sort((a, b) => a.week - b.week); };

function Players({ rows, all, players }: { rows: CarryRow[]; all: CarryRow[]; players: Pl }) {
  const [sort, setSort] = useState<Sort>('index');
  const [asc, setAsc] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const v = (r: CarryRow) => (sort === 'index' ? r.index : sort === 'share' ? r.share : sort === 'par' ? r.par : sort === 'top' ? r.topWeeks : r.flipsBench);
  const sorted = [...rows].sort((a, b) => (asc ? -1 : 1) * (v(b) - v(a)));
  const x = sorted.find((r) => r.pid === (sel ?? sorted[0]?.pid));
  if (!rows.length) return <div className="card empty">No player with 4+ starts for this team and filter.</div>;
  return (
    <>
      <div className="sob-h"><h2 className="ww-h">Who carried the team?</h2><span><select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value as Sort)}><option value="index">Carry Index</option><option value="share">Share of points</option><option value="par">Over the bench</option><option value="top">Weeks as top scorer</option><option value="flips">Wins decided</option></select> <button className="chip" onClick={() => setAsc(!asc)} aria-label="Reverse order">{asc ? '▲' : '▼'}</button></span></div>
      <div className="card sob-table" role="table">
        <div className="sob-row hd ci" role="row"><span>Player</span><span>Index</span><span>Share</span><span>+Bench</span></div>
        {sorted.map((r) => <button key={r.pid} role="row" className={`sob-row ci ${x === r ? 'sel' : ''}`} onClick={() => setSel(r.pid)}><span><b>{playerName(players, r.pid)}</b><small>{r.pos} · {plural(r.starts, 'start')}</small></span><span><b className="ci-n">{r.index}</b></span><span>{pct(r.share)}</span><span>{r.par >= 0 ? '+' : '−'}{whole(Math.abs(r.par))}</span></button>)}
      </div>
      {x && <Detail r={x} all={all} players={players} />}
    </>
  );
}

function Detail({ r, all, players }: { r: CarryRow; all: CarryRow[]; players: Pl }) {
  const [rem, setRem] = useState(false);
  const tw = teamWeeks(all, r.season, r.rosterId);
  const W = rem ? withoutPlayer(all, tw, r.pid, r.season, r.rosterId) : null;
  const rec = (ws: typeof tw) => { const w = ws.filter((x) => x.won === true).length, l = ws.filter((x) => x.won === false).length; return `${w}–${l}${ws.length - w - l ? `–${ws.length - w - l}` : ''}`; };
  return (
    <div className="card sob-detail">
      <h3><Link to={`/explore/player/${r.pid}`}>{playerName(players, r.pid)}</Link> <span className={`pos ${r.pos}`}>{r.pos}</span> <span className="ci-badge">{r.index}</span></h3>
      <div className="nm-kv">
        <span>Share of team points (his starts)</span><b>{pct(r.share)}</b>
        <span>Share in wins</span><b>{pct(r.winShare)}</b>
        <span>Points over the best bench option</span><b>{r.par >= 0 ? '+' : '−'}{margin(Math.abs(r.par))} a week</b>
        <span>Starts · weeks as top scorer</span><b>{r.starts} · {r.topWeeks}</b>
        <span>Weeks at 20% · 25% · 30% of the score</span><b>{r.over20} · {r.over25} · {r.over30}</b>
        <span>Wins lost without him (zero in his spot)</span><b>{r.flipsRemove}</b>
        <span>Wins lost with the best bench player instead</span><b>{r.flipsBench}</b>
        <span>Share in close games (under 10)</span><b>{pct(r.closeShare)}</b>
        <span>Share in playoff games</span><b>{pct(r.playoffShare)}</b>
      </div>
      <div className="ci-parts">{CARRY_PARTS.map(([l, w], i) => <div key={l}><span>{l} <small>({Math.round(w * 100)}%)</small></span><span className="bye-trk"><i style={{ width: `${Math.max(0, r.parts[i]) * 100}%` }} /></span><b>{r.parts[i] < 0 ? '—' : Math.round(r.parts[i] * 100)}</b></div>)}</div>
      <p className="small muted">Each bar is his percentile among every player with 4+ starts in {r.season}. “—” means no data for that part (it’s left out of the weighting).</p>
      <button className="chip" onClick={() => setRem(!rem)}>{rem ? 'Put him back' : 'Remove him and recalculate'}</button>
      {W && <div className="bye-wi">
        <p><b>Hypothetical:</b> record {rec(tw)} → <b>{W.w}–{W.l}{W.t ? `–${W.t}` : ''}</b>, points {whole(tw.reduce((t, x) => t + x.team, 0))} → {whole(W.pts)}.</p>
        {W.flips.length ? <ul className="small">{W.flips.map((f) => <li key={f.week}>Week {f.week}{f.type === 'playoff' ? ' (playoffs)' : ''}: {whole(f.before)} → {whole(f.after)} vs {whole(f.opp)}</li>)}</ul> : <p className="small">No result changes.</p>}
        <p className="small muted">His spot goes to the best bench player who could legally play it that week. Opponents’ scores stay as they were. Never part of official results.</p>
      </div>}
    </div>
  );
}

/** How much one team leaned on its top players in a season (the team page shows the same numbers). */
export function carryTeam(rows: CarryRow[], season: string, rosterId: number, sd: import('../lib/model').SeasonData) {
  const conc = (rid: number) => { const rs = rows.filter((r) => r.season === season && r.rosterId === rid).sort((a, b) => b.pts - a.pts); const tot = teamWeeks(rows, season, rid).reduce((t, x) => t + x.team, 0); const top = (n: number) => (tot ? rs.slice(0, n).reduce((t, r) => t + r.pts, 0) / tot : 0); return { rs, tot, top3: top(3), top5: top(5) }; };
  const mine = conc(rosterId);
  const best = [...mine.rs].sort((a, b) => b.index - a.index)[0];
  const byPos = new Map<string, number>(); for (const r of mine.rs) byPos.set(r.pos, (byPos.get(r.pos) ?? 0) + r.par * r.starts);
  const irr = [...byPos].sort((a, b) => b[1] - a[1])[0];
  const tw = teamWeeks(rows, season, rosterId);
  const W = best ? withoutPlayer(rows, tw, best.pid, season, rosterId) : null;
  const league = sd.teams.map((t) => ({ t, ...conc(t.rosterId) })).filter((x) => x.rs.length).sort((a, b) => b.top3 - a.top3);
  const rank = league.findIndex((x) => x.t.rosterId === rosterId) + 1;
  return { mine, best, irr, tw, W, league, rank };
}

function Team({ rows, season, rosterId, sd, players }: { rows: CarryRow[]; season: string; rosterId: number; sd: import('../lib/model').SeasonData; players: Pl }) {
  const { mine, best, irr, tw, W, league, rank } = carryTeam(rows, season, rosterId, sd);
  if (!mine.rs.length) return <div className="card empty">No lineups for this team in {season}.</div>;
  return (
    <>
      <h2 className="ww-h">How dependent was the team?</h2>
      <div className="lk-cards"><div><b>{pct(mine.top3)}</b><span>top 3 share</span></div><div><b>{pct(mine.top5)}</b><span>top 5 share</span></div><div><b>{rank} of {league.length}</b><span>most dependent</span></div></div>
      <div className="nm-kv">
        <span>Most important player</span><b>{best ? `${playerName(players, best.pid)} (${best.index})` : '—'}</b>
        <span>Hardest position to replace</span><b>{irr ? `${irr[0]} (+${whole(irr[1])} over the bench)` : '—'}</b>
        {W && best && <><span>Record without {playerName(players, best.pid).split(' ').slice(-1)[0]} (hypothetical)</span><b>{W.w}–{W.l}{W.t ? `–${W.t}` : ''}</b><span>Points without him (hypothetical)</span><b>{whole(W.pts)} ({margin(W.pts - tw.reduce((t, x) => t + x.team, 0))})</b></>}
      </div>
      <h2 className="ww-h">League ranking ({season})</h2>
      <div className="card nm-lgl">{league.map((x, i) => <div key={x.t.rosterId} className={`nm-lg ${x.t.rosterId === rosterId ? 'me' : ''}`}><span><b>{i + 1}. {teamPeopleLabel(x.t.people)}</b><small>Top 5: {pct(x.top5)} · {x.rs[0] ? playerName(players, x.rs[0].pid) : ''}</small></span><span /><em>{pct(x.top3)}</em></div>)}</div>
      <p className="small muted">Top-3 share: the three highest-scoring starters’ points as a share of all team points (regular season and playoffs).</p>
    </>
  );
}

function Boards({ rows, players }: { rows: CarryRow[]; players: Pl }) {
  const pick = <T,>(xs: T[], f: (x: T) => number) => [...xs].sort((a, b) => f(b) - f(a)).slice(0, 5);
  const weekRows = rows.flatMap((r) => r.weeks.map((w) => ({ r, w })));
  const teams = new Map<string, { people: string[]; season: string; pts: number[]; tot: number }>();
  for (const r of rows) { const k = `${r.season}|${r.rosterId}`; const t = teams.get(k) ?? { people: r.people, season: r.season, pts: [], tot: 0 }; t.pts.push(r.pts); teams.set(k, t); }
  for (const [k, t] of teams) { const [s, rid] = k.split('|'); t.tot = teamWeeks(rows, s, Number(rid)).reduce((a, x) => a + x.team, 0); }
  const conc = [...teams.values()].filter((t) => t.tot).map((t) => ({ ...t, c: t.pts.sort((a, b) => b - a).slice(0, 3).reduce((a, b) => a + b, 0) / t.tot }));
  return (
    <>
      <h2 className="ww-h">All-time leaderboards</h2>
      <Board title="Greatest carry seasons" items={pick(rows, (r) => r.index).map((r) => ({ k: r.pid + r.season + r.rosterId, main: playerName(players, r.pid), sub: `${r.season} · ${teamPeopleLabel(r.people)} · ${pct(r.share)} of points`, v: String(r.index) }))} />
      <Board title="Most valuable playoff games" items={pick(weekRows.filter((x) => x.w.type === 'playoff' && x.w.won), (x) => x.w.pts - x.w.repl).map(({ r, w }) => ({ k: r.pid + w.season + w.week, main: playerName(players, r.pid), sub: `${w.season} Wk ${w.week} · ${teamPeopleLabel(r.people)} won ${scorePair(w.team, w.opp)}`, v: `+${whole(w.pts - w.repl)}` }))} />
      <Board title="Most wins saved" items={pick(rows, (r) => r.flipsBench).filter((r) => r.flipsBench > 0).map((r) => ({ k: r.pid + r.season + r.rosterId, main: playerName(players, r.pid), sub: `${r.season} · ${teamPeopleLabel(r.people)}`, v: `${r.flipsBench}` }))} />
      <Board title="Biggest share of one week" items={pick(weekRows.filter((x) => x.w.team > 0), (x) => x.w.pts / x.w.team).map(({ r, w }) => ({ k: r.pid + w.season + w.week, main: playerName(players, r.pid), sub: `${w.season} Wk ${w.week} · ${whole(w.pts)} of ${whole(w.team)}`, v: pct(w.pts / w.team) }))} />
      <Board title="Most dependent franchises" items={pick(conc, (t) => t.c).map((t) => ({ k: t.season + t.people.join(), main: teamPeopleLabel(t.people), sub: `${t.season} · top 3 starters`, v: pct(t.c) }))} />
      <Board title="Most balanced franchises" items={pick(conc, (t) => -t.c).map((t) => ({ k: t.season + t.people.join(), main: teamPeopleLabel(t.people), sub: `${t.season} · top 3 starters`, v: pct(t.c) }))} />
    </>
  );
}

function How() {
  return (
    <div className="card sc-how">
      <h3>Carry Index (0–100)</h3>
      <p>For every player with 4+ starts for a team in a season, each part below is turned into a percentile among all such players that season (0 = lowest, 1 = highest), then weighted:</p>
      <ul>{CARRY_PARTS.map(([l, w]) => <li key={l}><b>{l}</b> — {Math.round(w * 100)}%</li>)}</ul>
      <ul>
        <li><b>Share of team points:</b> his points ÷ the team’s points in the weeks he started.</li>
        <li><b>Points over the best bench option:</b> each week, his points minus the best bench player who could legally fill his slot (replacement difficulty).</li>
        <li><b>Positional scarcity:</b> his points per start minus the average starter at his position that season.</li>
        <li><b>Games decided:</b> wins that become losses with the best bench player in his spot, per start.</li>
        <li><b>Close games:</b> his share in games decided by under 10 points.</li>
        <li><b>Consistency:</b> lower week-to-week swings (coefficient of variation) rank higher.</li>
        <li><b>Playoffs:</b> his share in playoff games.</li>
      </ul>
      <p>Parts with no data (no playoff games, say) are left out and the other weights scale up. Regular season and playoffs count; consolation games don’t. “Remove him” results are hypothetical and never touch official results.</p>
    </div>
  );
}

const Board = ({ title, items }: { title: string; items: { k: string; main: string; sub: string; v: string }[] }) => <><h3 className="ci-bh">{title}</h3><div className="card nm-lgl">{items.length ? items.map((x) => <div key={x.k} className="nm-lg"><span><b>{x.main}</b><small>{x.sub}</small></span><span /><em>{x.v}</em></div>) : <div className="nm-lg"><span>Nobody yet</span></div>}</div></>;
