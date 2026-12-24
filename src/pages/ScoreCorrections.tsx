import { liveParams } from '../lib/query';
// Score corrections: what changed after a week's games were over (stat corrections), from GLDL LIVE's
// saved score snapshots and Sleeper's current numbers; close games a small correction could flip; how it works.
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAll, usePlayers } from './exploreData';
import { useLeague } from '../lib/context';
import { useAsync } from '../lib/hooks';
import { backendReady, db } from '../lib/backend';
import { playerName, playerPositions } from '../lib/allData';
import { shortTeam, teamPeopleLabel, type Game, type SeasonData } from '../lib/model';
import { corrections, cutoffAfter, likelyStat, statLine, type Corrections, type Final, type MChange, type PChange } from '../lib/corrections';
import { units, countFor } from '../lib/needToWin';
import type { Snap } from '../lib/live';
import { sleeper, type SMatchup } from '../lib/sleeper';
import { gameHref } from '../lib/games';
import { usePageTab, useResetParams } from '../components/nav';
import { DataStatus, matchupLink } from '../components/ui';
import { Skeleton } from '../components/kit';
import { margin, vsScore } from '../lib/format';

const TZ = 'America/Detroit';
const when = (ts: number | null) => (ts == null ? 'Sleeper now (after the last saved check)' : new Date(ts).toLocaleString('en-US', { timeZone: TZ, weekday: 'long', hour: 'numeric', minute: '2-digit' }));
const finalsOf = (ms: SMatchup[] | undefined): Final[] | null => (ms?.length ? ms.map((m) => ({ r: m.roster_id, p: m.custom_points ?? m.points ?? 0, pp: m.players_points ?? {} })) : null);

interface Row { taken_at: string; body: { r: number; m: number | null; p: number; s: string[]; pp: Record<string, number> }[] }
const fromRow = (x: Row): Snap => ({ ts: Date.parse(x.taken_at), teams: x.body.map((t) => ({ r: t.r, m: t.m, p: Number(t.p) || 0, s: t.s ?? [], pp: t.pp ?? {} })) });

/** Only the snapshots the comparison needs: the last one before the Tuesday cutoff and everything after it. */
async function loadWeek(leagueId: string, week: number): Promise<Snap[]> {
  if (!backendReady) throw new Error('offline');
  const sb = await db();
  const t = await sb.from('live_snapshots').select('taken_at').eq('league_id', leagueId).eq('week', week).order('taken_at').limit(5000);
  if (t.error) throw t.error;
  const times = (t.data as { taken_at: string }[]).map((x) => x.taken_at);
  if (!times.length) return [];
  const cutoff = new Date(cutoffAfter(Date.parse(times[0]))).toISOString();
  const [a, b] = await Promise.all([
    sb.from('live_snapshots').select('taken_at, body').eq('league_id', leagueId).eq('week', week).lt('taken_at', cutoff).order('taken_at', { ascending: false }).limit(1),
    sb.from('live_snapshots').select('taken_at, body').eq('league_id', leagueId).eq('week', week).gte('taken_at', cutoff).order('taken_at').limit(500),
  ]);
  if (a.error || b.error) throw a.error ?? b.error;
  if (!a.data?.length) return []; // nothing saved before the cutoff: no baseline to compare with
  // keep the very first snapshot too, so the cutoff is worked out the same way here
  const first = { ts: Date.parse(times[0]), teams: [] } as Snap;
  const list = [...(a.data as Row[]).map(fromRow), ...(b.data as Row[]).map(fromRow)];
  return list.length && list[0].ts > first.ts ? [first, ...list] : list;
}

export default function ScoreCorrections() {
  const all = useAll();
  const players = usePlayers();
  const { current, week: nowWeek } = useLeague();
  const [sp, setSp] = useSearchParams();
  const [tab, bar] = usePageTab([{ key: 'log', label: 'Change log' }, { key: 'close', label: 'Close games' }, { key: 'how', label: 'How it works' }]);
  // a new season starts this part's filters over; on the Scores page the other parts keep their place
  const reset = useResetParams();
  const set = (k: string, v: string | null) => setSp((p) => { const n = liveParams(p); if (v == null) n.delete(k); else n.set(k, v); return n; }, { replace: true });
  const cur = current.data;
  const seasons = all.data?.seasons ?? [];
  const season = sp.get('season') ?? cur?.season ?? seasons[0]?.season ?? '';
  const sd = seasons.find((s) => s.season === season) ?? (cur?.season === season ? cur : undefined);
  const isCur = !!cur && season === cur.season;
  const doneWeeks = useMemo(() => (all.data ? [...new Set(all.data.games.filter((g) => g.season === season && g.final).flatMap((g) => g.weeks))].sort((a, b) => a - b) : []), [all.data, season]);
  const whole = sp.get('week') === 'all'; // 4.3: every week of the season in one list
  const week = whole ? 0 : Number(sp.get('week') ?? doneWeeks[doneWeeks.length - 1] ?? 0);
  const ms = all.data?.raw[season]?.raw[week];
  const snaps = useAsync(async () => {
    if (!isCur || !cur || !week || tab !== 'log') return null;
    return loadWeek(cur.leagueId, week);
  }, [isCur, cur?.leagueId, week, tab]);
  const stats = useAsync(() => (tab === 'log' && week && season ? sleeper.weekStats(season, week, 30 * 60_000).then((r) => new Map((r.data ?? []).map((x) => [x.player_id, x.stats]))) : Promise.resolve(null)), [tab, week, season]);
  const C = useMemo<Corrections | null>(() => (snaps.data ? corrections(snaps.data, finalsOf(ms), Date.now()) : null), [snaps.data, ms]);
  if (!all.data || !sd) return <><Head /><DataStatus states={[all]} /><Skeleton rows={4} h={60} /></>;
  return (
    <>
      <Head />
      <DataStatus states={[all, players]} />
      {bar}
      {tab !== 'how' && <div className="pp-sel">
        <select aria-label="Season" value={season} onChange={(e) => reset({ season: e.target.value, tab, week: null, team: null, pos: null, under: null })}>{seasons.map((s) => <option key={s.season} value={s.season}>Season {s.season}</option>)}</select>
        {tab === 'log' && <select aria-label="Week" value={whole ? 'all' : week} onChange={(e) => set('week', e.target.value)}><option value="all">Whole season</option>{[...doneWeeks].reverse().map((w) => <option key={w} value={w}>Week {w}</option>)}</select>}
        <select aria-label="Team" value={sp.get('team') ?? ''} onChange={(e) => set('team', e.target.value || null)}><option value="">Everyone</option>{sd.teams.map((t) => <option key={t.rosterId} value={t.rosterId}>{teamPeopleLabel(t.people)}</option>)}</select>
        {tab === 'log' && <select aria-label="Position" value={sp.get('pos') ?? ''} onChange={(e) => set('pos', e.target.value || null)}><option value="">All positions</option>{['QB', 'RB', 'WR', 'TE', 'K', 'DEF'].map((p) => <option key={p}>{p}</option>)}</select>}
      </div>}
      {tab === 'log' && whole && (!isCur || !cur ? <Log sd={sd} isCur={isCur} week={doneWeeks[0] ?? 0} nowWeek={nowWeek} C={null} stats={null} loading={false} error={null} players={players.data} team={sp.get('team')} pos={sp.get('pos')} /> : <>
        {[...doneWeeks].reverse().map((w) => <WeekLog key={w} sd={sd} leagueId={cur.leagueId} week={w} nowWeek={nowWeek} ms={all.data!.raw[season]?.raw[w]} players={players.data} team={sp.get('team')} pos={sp.get('pos')} />)}
        <p className="muted small">Only weeks with saved scores are listed. The site began saving scores during games on Dec 21, 2026, so earlier weeks have nothing to compare against.</p>
      </>)}
      {tab === 'log' && !whole && <Log sd={sd} isCur={isCur} week={week} nowWeek={nowWeek} C={C} stats={stats.data ?? null} loading={snaps.loading} error={snaps.error} players={players.data} team={sp.get('team')} pos={sp.get('pos')} />}
      {tab === 'close' && <Close sd={sd} games={all.data.games.filter((g) => g.season === season && g.final)} team={sp.get('team')} th={Number(sp.get('under') ?? 2)} setTh={(v) => set('under', String(v))} />}
      {tab === 'how' && <How />}
    </>
  );
}

/** One week inside the whole-season list: loads its own saved scores, and stays out of the way when there are none. */
function WeekLog({ sd, leagueId, week, nowWeek, ms, players, team, pos }: { sd: SeasonData; leagueId: string; week: number; nowWeek: number; ms: Parameters<typeof finalsOf>[0]; players: Pl; team: string | null; pos: string | null }) {
  const snaps = useAsync(() => loadWeek(leagueId, week), [leagueId, week]);
  const stats = useAsync(() => sleeper.weekStats(sd.season, week, 30 * 60_000).then((r) => new Map((r.data ?? []).map((x) => [x.player_id, x.stats]))), [sd.season, week]);
  const C = useMemo<Corrections | null>(() => (snaps.data ? corrections(snaps.data, finalsOf(ms), Date.now()) : null), [snaps.data, ms]);
  if (snaps.loading || snaps.error || !C || !C.ready) return null;
  return <section className="cor-week"><h3 className="ta-h">Week {week}</h3><Log sd={sd} isCur week={week} nowWeek={nowWeek} C={C} stats={stats.data ?? null} loading={false} error={null} players={players} team={team} pos={pos} /></section>;
}

function Head() { return <div className="pagehead"><div><div className="eyebrow"><Link to="/scores">League scoring</Link></div><h1>Score corrections</h1></div></div>; }
type Pl = Record<string, import('../lib/sleeper').SPlayer> | undefined;
const posOf = (players: Pl, pid: string) => (/^[A-Z]{2,3}$/.test(pid) ? 'DEF' : playerPositions(players, pid)[0] ?? '');

function Log({ sd, isCur, week, nowWeek, C, stats, loading, error, players, team, pos }: { sd: SeasonData; isCur: boolean; week: number; nowWeek: number; C: Corrections | null; stats: Map<string, Record<string, number>> | null; loading: boolean; error: unknown; players: Pl; team: string | null; pos: string | null }) {
  if (!isCur) return <div className="card empty">GLDL LIVE saves scores during games starting with the {sd.season === '2026' ? 'current' : 'newest'} season, so changes after the final whistle can’t be shown for {sd.season}. Close games works for every season.</div>;
  if (!week) return <div className="card empty">No finished weeks yet this season.</div>;
  if (loading) return <Skeleton rows={3} h={70} />;
  if (error) return <div className="card empty">Saved scores from GLDL LIVE didn’t load. {String((error as Error).message) === 'offline' ? 'This copy of the site isn’t connected to the league database.' : 'Try again in a minute.'}</div>;
  if (!C || !C.ready) {
    if (C && C.cutoff) return <div className="card empty">Week {week} isn’t over yet. Changes are tracked from Tuesday at 4 AM ET ({when(C.cutoff)}).</div>;
    return <div className="card empty">GLDL LIVE didn’t save any scores for Week {week}{week >= nowWeek ? ' yet' : ''}, so there’s nothing to compare.</div>;
  }
  const keep = (c: PChange) => (!team || String(c.r) === team) && (!pos || posOf(players, c.pid) === pos);
  const ms = C.matchups.filter((m) => (!team || String(m.a) === team || String(m.b) === team) && (!pos || m.changes.some(keep)));
  const nChanges = C.changes.filter(keep).length;
  const name = (r: number) => teamPeopleLabel(sd.teams.find((t) => t.rosterId === r)?.people ?? []);
  const short = (r: number) => shortTeam(sd.teams.find((t) => t.rosterId === r)?.people ?? []);
  return (
    <>
      <h2 className="ww-h">After the final whistle</h2>
      <div className="lk-cards"><div><b>{nChanges}</b><span>change{nChanges === 1 ? '' : 's'}</span></div><div><b>{ms.length}</b><span>matchup{ms.length === 1 ? '' : 's'}</span></div><div className={ms.some((m) => m.flipped) ? 'dn' : ''}><b>{ms.filter((m) => m.flipped).length}</b><span>winner{ms.filter((m) => m.flipped).length === 1 ? '' : 's'} changed</span></div></div>
      {!ms.length && <div className="card empty">No scores changed after Week {week}’s games{team || pos ? ' for this filter' : ''}. {C.checks ? `GLDL LIVE checked ${C.checks} more time${C.checks === 1 ? '' : 's'}.` : ''}</div>}
      <div className="sob-mgr">{ms.map((m, i) => <MCard key={m.m} m={m} stats={stats} name={name} short={short} players={players} sd={sd} week={week} keep={keep} open={i === 0} />)}</div>
      <p className="small muted">Compared with the last saved score before Tuesday 4 AM ET ({when(C.baselineTs)}). Times ET. <Link to="?tab=how">How updates are tracked ›</Link></p>
    </>
  );
}

function MCard({ m, stats, name, short, players, sd, week, keep, open: start }: { m: MChange; stats: Map<string, Record<string, number>> | null; name: (r: number) => string; short: (r: number) => string; players: Pl; sd: SeasonData; week: number; keep: (c: PChange) => boolean; open: boolean }) {
  const [open, setOpen] = useState(start);
  const [A, B] = [name(m.a), name(m.b)];
  const first = (s: string) => (s === A ? short(m.a) : s === B ? short(m.b) : s);
  const ch = m.changes.filter(keep);
  const before = m.base[0] - m.base[1], after = m.final[0] - m.final[1];
  const lead = (d: number) => (d === 0 ? 'A tie' : `${first(d > 0 ? A : B)}’s ${margin(Math.abs(d))}-point lead`);
  const sc = sd.league.scoring_settings ?? {};
  return (
    <div className={`card ${open ? 'open' : ''}`}>
      <button className="sob-mh" onClick={() => setOpen(!open)} aria-expanded={open}><b>{first(A)} vs {first(B)}</b>{m.flipped ? <span className="tag sc-flip"> Result flipped</span> : <span className="small">{ch.length} change{ch.length === 1 ? '' : 's'}</span>}<em>{open ? '▲' : '▼'}</em></button>
      {open && <div className="sob-mb">
        <div className="sc-tbl"><span className="hd">Manager</span><span className="hd">Monday</span><span className="hd">Final</span>
          {[[A, 0], [B, 1]].map(([n, i]) => { const k = i as 0 | 1, o = (1 - k) as 0 | 1; const won = m.final[k] > m.final[o]; return <span key={k} className="sc-r"><b>{n}</b><span>{vsScore(m.base[k], m.base[o])}</span><b className={won ? 'win' : ''}>{vsScore(m.final[k], m.final[o])}</b></span>; })}
        </div>
        <h4>What changed?</h4>
        <ol className="sc-tl">{ch.map((c, i) => { const d = c.after - c.before; const guess = likelyStat(d, posOf(players, c.pid), sc); return (
          <li key={i}><b>{when(c.ts)}</b><span><Link to={`/explore/player/${c.pid}`}>{playerName(players, c.pid)}</Link> ({short(c.r)}): {vsScore(c.before, c.after)} → {vsScore(c.after, c.before)} pts ({d > 0 ? '+' : '−'}{Math.abs(d).toFixed(2)}){guess ? ` · likely ${guess}` : ''}</span>{c.ts == null && statLine(stats?.get(c.pid)) && <small className="muted">Sleeper now: {statLine(stats?.get(c.pid))}</small>}</li>); })}</ol>
        {ch.some((c) => c.ts != null) && <p className="small muted">Stat lines now: {[...new Set(ch.map((c) => c.pid))].map((pid) => { const l = statLine(stats?.get(pid)); return l ? `${playerName(players, pid)} ${l}` : null; }).filter(Boolean).join('; ') || 'not loaded'}</p>}
        {m.flipped ? <p className="sob-say need">{lead(before)} became {after === 0 ? 'a tie' : `a ${margin(Math.abs(after))}-point ${after > 0 ? `win for ${first(A)}` : `win for ${first(B)}`}`}.</p>
          : <p className="small">Margin {margin(Math.abs(before))} → {margin(Math.abs(after))}. Same winner.</p>}
        <Link to={m.m != null ? matchupLink(sd.season, week, m.m) : '/scores'}>Box score ›</Link>
      </div>}
    </div>
  );
}

function Close({ sd, games, team, th, setTh }: { sd: SeasonData; games: Game[]; team: string | null; th: number; setTh: (v: number) => void }) {
  const close = games.filter((g) => (!team || String(g.a.rosterId) === team || String(g.b.rosterId) === team) && g.winner !== null && Math.abs(g.a.points - g.b.points) < th).sort((a, b) => Math.abs(a.a.points - a.b.points) - Math.abs(b.a.points - b.b.points));
  const us = units(sd.league.scoring_settings ?? {});
  const yd = us.find((u) => /yd/.test(u.key) && !/pass/.test(u.key)), rec = us.find((u) => u.key === 'rec');
  return (
    <>
      <div className="sob-h"><h2 className="ww-h">One correction away</h2><select aria-label="Margin" value={th} onChange={(e) => setTh(Number(e.target.value))}>{[0.5, 1, 2, 5].map((x) => <option key={x} value={x}>Under {x} points</option>)}</select></div>
      <p className="small muted">Games decided by less than {th} point{th === 1 ? '' : 's'} in {sd.season}, closest first, and the smallest stat change that would have flipped each one.</p>
      {!close.length && <div className="card empty">No games that close in {sd.season}{team ? ' for this team' : ''}.</div>}
      <div className="sob-mgr">{close.map((g) => { const d = Math.abs(g.a.points - g.b.points); const w = g.winner === 'a' ? g.a : g.b, l = g.winner === 'a' ? g.b : g.a; return (
        <Link key={g.id} to={gameHref(g)} className="card sc-close">
          <div><b>{teamPeopleLabel(w.people)}</b> beat <b>{teamPeopleLabel(l.people)}</b><div className="small">{g.type === 'regular' ? `Week ${g.weeks[0]}` : `${g.label} · Week ${g.weeks.join('–')}`} · {vsScore(w.points, l.points)}–{vsScore(l.points, w.points)}</div></div>
          <em>{margin(d)}{(yd || rec) && <small>{[yd && `${countFor(d + 0.001, yd)} yards`, rec && `${countFor(d + 0.001, rec)} catch${countFor(d + 0.001, rec) === 1 ? '' : 'es'}`].filter(Boolean).join(' or ')} would flip it</small>}</em>
        </Link>); })}</div>
    </>
  );
}

function How() {
  return (
    <div className="card sc-how">
      <h3>What counts as a correction</h3>
      <p>The NFL reviews stats after games, usually by Wednesday or Thursday, and Sleeper updates fantasy points to match. A matchup can change after everyone thought it was over.</p>
      <h3>How it’s tracked</h3>
      <ul>
        <li>During games, GLDL LIVE saves every new set of scores (about every 30 seconds while scores move).</li>
        <li>The score “after games” is the last one saved before Tuesday at 4 AM ET, after Monday night’s game.</li>
        <li>From Tuesday to Friday, GLDL LIVE checks last week’s scores once an hour between noon and 12:30 AM ET and saves any change, with the time it was seen.</li>
        <li>The last line in each list is Sleeper’s score right now, in case something changed after the last check.</li>
        <li>“Likely 2 fewer yards” is a guess from the size of the change and GLDL scoring. Sleeper doesn’t say which stat changed.</li>
      </ul>
      <h3>What it doesn’t change</h3>
      <p>Results here are whatever Sleeper shows now. The site never edits a score. If a correction flips a game, the standings, records and this page all follow Sleeper.</p>
      <p className="small muted">Weeks before GLDL LIVE was set up have no saved scores, so only Close games works for them.</p>
    </div>
  );
}
