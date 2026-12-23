import { liveParams } from '../lib/query';
// Auto-sub review (Kickoff planner): past weeks where a starter didn't play and an eligible bench player could
// have stepped in (missed saves), auto-subs spotted in GLDL LIVE's saved lineups, and league totals.
// Sleeper doesn't share which auto-subs were set, so saves are inferred and labeled that way.
import { useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAll, usePlayers } from './exploreData';
import { useWeekStats } from './statsData';
import { useAsync } from '../lib/hooks';
import { backendReady, db } from '../lib/backend';
import { useLeague } from '../lib/context';
import { playerName, playerPositions } from '../lib/allData';
import { personName, shortTeam, type Game } from '../lib/model';
import { benchFor } from '../lib/carry';
import { Skeleton } from '../components/kit';
import { margin, whole } from '../lib/format';
import type { SMatchup } from '../lib/sleeper';

export interface Missed { season: string; week: number; rid: number; people: string[]; out: string; sub: string; subPts: number; team: number; opp: number; flips: boolean }
/** Starters with no game (gp 0 or no stat line) and 0 points, and the best eligible bench player who did play. */
export function missedSaves(games: Game[], raw: Record<number, SMatchup[]>, stats: Map<number, Map<string, Record<string, number>>>, slots: string[], posOf: (p: string) => string[]): Missed[] {
  const out: Missed[] = [];
  const st = slots.filter((s) => !['BN', 'IR', 'TAXI'].includes(s));
  for (const g of games) {
    if (!g.final || g.weeks.length !== 1) continue;
    const w = g.weeks[0]; const S = stats.get(w); if (!S?.size) continue;
    for (const [me, op] of [[g.a, g.b], [g.b, g.a]]) {
      const m = raw[w]?.find((x) => x.roster_id === me.rosterId); if (!m?.starters) continue;
      const used: string[] = [];
      m.starters.forEach((p, i) => {
        if (!p || p === '0') return;
        const line = S.get(p); const didnt = (!line || (line.gp ?? 0) === 0) && (m.players_points?.[p] ?? 0) === 0;
        if (!didnt || /^[A-Z]{2,3}$/.test(p)) return;
        const played = { ...m, players: (m.players ?? []).filter((x) => (S.get(x)?.gp ?? 0) > 0) };
        const b = benchFor(played, st[i] ?? '', posOf, used);
        if (!b.who || b.pts <= 0) return;
        used.push(b.who);
        out.push({ season: g.season, week: w, rid: me.rosterId, people: me.people, out: p, sub: b.who, subPts: b.pts, team: me.points, opp: op.points, flips: me.points < op.points && me.points + b.pts > op.points });
      });
    }
  }
  return out;
}

interface Row { taken_at: string; body: { r: number; s: string[]; pp: Record<string, number> }[] }
/** Starters that changed between the first and last GLDL LIVE snapshot of each week (likely auto-subs or late swaps). */
async function liveSwaps(leagueId: string, weeks: number[]) {
  if (!backendReady) return null;
  const sb = await db();
  const out: { week: number; r: number; out: string; in: string; pts: number }[] = [];
  for (const w of weeks) {
    const [a, b] = await Promise.all([sb.from('live_snapshots').select('taken_at, body').eq('league_id', leagueId).eq('week', w).order('taken_at').limit(1), sb.from('live_snapshots').select('taken_at, body').eq('league_id', leagueId).eq('week', w).order('taken_at', { ascending: false }).limit(1)]);
    const f = (a.data as Row[] | null)?.[0], l = (b.data as Row[] | null)?.[0]; if (!f || !l) continue;
    for (const t of l.body) { const s0 = f.body.find((x) => x.r === t.r)?.s ?? []; const gone = s0.filter((p) => !t.s.includes(p)), added = t.s.filter((p) => !s0.includes(p)); gone.forEach((p, i) => { if (added[i]) out.push({ week: w, r: t.r, out: p, in: added[i], pts: t.pp[added[i]] ?? 0 }); }); }
  }
  return out;
}

export function AutoSubHistory({ mode }: { mode: 'saves' | 'totals' }) {
  const all = useAll();
  const players = usePlayers();
  const { current } = useLeague();
  const [sp, setSp] = useSearchParams();
  const seasons = (all.data?.seasons ?? []).filter((s) => all.data!.games.some((g) => g.season === s.season && g.final));
  const season = sp.get('as') ?? seasons[0]?.season ?? '';
  const sd = seasons.find((s) => s.season === season);
  const games = useMemo(() => (all.data ? all.data.games.filter((g) => g.season === season && g.final && g.type !== 'consolation') : []), [all.data, season]);
  const weeks = [...new Set(games.flatMap((g) => g.weeks))].sort((a, b) => a - b);
  const S = useWeekStats(season, weeks);
  const isCur = current.data?.season === season;
  const swaps = useAsync(() => (isCur && current.data ? liveSwaps(current.data.leagueId, weeks) : Promise.resolve(null)), [isCur, current.data?.leagueId, weeks.join()]);
  const posOf = (p: string) => (/^[A-Z]{2,3}$/.test(p) ? ['DEF'] : playerPositions(players.data, p));
  const missed = useMemo(() => (S.data && sd && players.data ? missedSaves(games, all.data!.raw[season]?.raw ?? {}, S.data.stats, sd.league.roster_positions ?? [], posOf) : null), [S.data, sd, players.data, games]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!sd) return <Skeleton rows={2} h={50} />;
  const nm = (rid: number) => shortTeam(sd.teams.find((t) => t.rosterId === rid)?.people ?? []);
  const who = sp.get('who') ?? '';
  const sel = (m: { people?: string[]; rid?: number; r?: number }) => !who || (m.people ?? sd.teams.find((t) => t.rosterId === (m.rid ?? m.r))?.people ?? []).includes(who);
  const people = [...new Set(sd.teams.flatMap((t) => t.people))];
  const set = (k: string, v: string | null) => setSp((p) => { const n = liveParams(p); if (v == null) n.delete(k); else n.set(k, v); return n; }, { replace: true });
  const likely = (swaps.data ?? []).filter((x) => { const st = S.data?.stats.get(x.week)?.get(x.out); return (!st || (st.gp ?? 0) === 0); });
  return (
    <>
      <div className="pp-sel">
        <select aria-label="Season" value={season} onChange={(e) => set('as', e.target.value)}>{seasons.map((s) => <option key={s.season} value={s.season}>Season {s.season}</option>)}</select>
        {mode === 'saves' && <select aria-label="Manager" value={who} onChange={(e) => set('who', e.target.value || null)}><option value="">All managers</option>{people.map((p) => <option key={p} value={p}>{personName(p)}</option>)}</select>}
      </div>
      {!missed ? <Skeleton rows={3} h={50} /> : mode === 'saves' ? <>
        <h2 className="ww-h">Missed saves</h2>
        <p className="small">A starter didn’t play and scored 0 while an eligible bench player who did play scored points. An auto-sub (or a manual swap) would have saved them.</p>
        {!missed.filter(sel).length ? <div className="card empty">No missed saves for these filters.</div> : <div className="card nm-lgl">{missed.filter(sel).sort((a, b) => Number(b.flips) - Number(a.flips) || b.subPts - a.subPts).map((m) => <div key={`${m.week}${m.rid}${m.out}`} className="nm-lg"><span><b>Wk {m.week} · {nm(m.rid)}</b><small>{playerName(players.data, m.out)} didn’t play · {playerName(players.data, m.sub)} scored {whole(m.subPts)} on the bench{m.flips ? ` · would have won (${margin(m.team + m.subPts - m.opp)})` : ''}</small></span><span /><em className={m.flips ? 'down' : ''}>{whole(m.subPts)}</em></div>)}</div>}
        <h2 className="ww-h">Auto-subs spotted in GLDL LIVE</h2>
        {!isCur ? <div className="card empty">GLDL LIVE saves lineups starting with the {current.data?.season} season.</div> : swaps.loading ? <Skeleton rows={1} h={40} /> : swaps.data == null ? <div className="card empty">This copy of the site isn’t connected to the league database, so saved lineups can’t be read.</div> : !likely.length ? <div className="card empty">No starter was swapped out during games after being ruled out.</div> :
          <div className="card nm-lgl">{likely.filter(sel).map((x) => <div key={`${x.week}${x.r}${x.out}`} className="nm-lg"><span><b>Wk {x.week} · {nm(x.r)}</b><small>{playerName(players.data, x.out)} out → {playerName(players.data, x.in)} in (likely an auto-sub)</small></span><span /><em className="up">{whole(x.pts)}</em></div>)}</div>}
      </> : <>
        <h2 className="ww-h">League totals · {season}</h2>
        <div className="card sob-table" role="table">
          <div className="sob-row hd td5" role="row"><span>Manager</span><span>Missed</span><span>Points</span><span>Losses</span></div>
          {sd.teams.map((t) => { const m = missed.filter((x) => x.rid === t.rosterId); return { t, n: m.length, pts: m.reduce((s, x) => s + x.subPts, 0), l: m.filter((x) => x.flips).length, saves: likely.filter((x) => x.r === t.rosterId).length }; }).sort((a, b) => b.pts - a.pts).map((x) => <div key={x.t.rosterId} role="row" className="sob-row td5"><span><b>{shortTeam(x.t.people)}</b>{isCur && swaps.data ? <small>{x.saves} likely auto-sub{x.saves === 1 ? '' : 's'}</small> : null}</span><span>{x.n}</span><span>{whole(x.pts)}</span><span>{x.l}</span></div>)}
        </div>
        <p className="small muted">“Losses” are games the missed save would have won. The rulebook allows two auto-subs a week (D4).</p>
      </>}
      {S.data?.missing.length ? <p className="small muted">No Sleeper stats for week {S.data.missing.join(', ')}.</p> : null}
    </>
  );
}
