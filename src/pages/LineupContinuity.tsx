import { liveParams } from '../lib/query';
// Lineup continuity: how steady each team's starting lineup was. Week-to-week changes (and why), the core
// players who started most, longest starting streaks, and the league ranked from steadiest to busiest.
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAll, usePlayers } from './exploreData';
import { useLeague } from '../lib/context';
import { useMyPerson } from '../lib/gameday';
import { useAsync } from '../lib/hooks';
import { sleeper } from '../lib/sleeper';
import { playerName, playerPositions } from '../lib/allData';
import { teamPeopleLabel } from '../lib/model';
import { continuity, teamWeeks, type CChange, type CResult } from '../lib/continuity';
import { usePageTab, useParamKey, useResetParams } from '../components/nav';
import { DataStatus } from '../components/ui';
import { Skeleton } from '../components/kit';
import { rate, whole } from '../lib/format';

const SLOT: Record<string, string> = { SUPER_FLEX: 'SFLEX', REC_FLEX: 'WR/TE', WRRB_FLEX: 'W/R', FLEX: 'FLEX' };
const REASON: Record<NonNullable<CChange['reason']>, string> = { bye: 'on bye', left: 'left the roster', bench: 'benched', zero: 'didn’t score (bye, injury or inactive)', new: 'added to the lineup' };
const n1 = (x: number) => rate(x);

export default function LineupContinuity() {
  const all = useAll();
  const players = usePlayers();
  const { current } = useLeague();
  const [me] = useMyPerson();
  const [sp, setSp] = useSearchParams();
  // own filter names on Team analytics, which hosts several pages (season and team stay shared)
  const K = useParamKey(); const reset = useResetParams(K);
  const [tab, bar] = usePageTab([{ key: 'weekly', label: 'Weekly changes' }, { key: 'core', label: 'Core players' }, { key: 'ranks', label: 'League ranks' }]);
  const set = (k: string, v: string | null) => setSp((p) => { const n = liveParams(p); if (v == null) n.delete(K(k)); else n.set(K(k), v); return n; }, { replace: true });
  const seasons = (all.data?.seasons ?? []).filter((s) => Object.values(all.data!.raw[s.season]?.raw ?? {}).some((ms) => ms.some((m) => (m.starters ?? []).length)));
  const season = sp.get(K('season')) ?? seasons[0]?.season ?? '';
  const sd = seasons.find((s) => s.season === season);
  const raw = all.data?.raw[season]?.raw ?? {};
  const isCur = current.data?.season === season;
  const played = useMemo(() => (all.data ? [...new Set(all.data.games.filter((g) => g.season === season && g.type === 'regular').flatMap((g) => g.weeks))].sort((a, b) => a - b) : []), [all.data, season]);
  const lastW = played[played.length - 1] ?? 0;
  const upTo = Math.min(Number(sp.get(K('upto')) ?? lastW), lastW);
  const weeks = played.filter((w) => w <= upTo);
  const pos = sp.get(K('pos')) ?? '';
  const slots = (sd?.league.roster_positions ?? []).filter((s) => !['BN', 'IR', 'TAXI'].includes(s));
  const { results, byeOf } = useSeasonContinuity(sd, raw, weeks, isCur, players.data, pos);
  if (!all.data) return <><Head /><DataStatus states={[all]} /><Skeleton rows={4} h={60} /></>;
  if (!sd || !results) return <><Head /><div className="card empty">Sleeper hasn’t sent any lineups yet.</div></>;
  const team = sd.teams.find((t) => t.rosterId === Number(sp.get(K('team')))) ?? sd.teams.find((t) => me && t.people.includes(me)) ?? sd.teams[0];
  const R = results.get(team.rosterId)!;
  return (
    <>
      <Head />
      <DataStatus states={[all, players]} />
      {bar}
      <div className="pp-sel">
        <select aria-label="Season" value={season} onChange={(e) => reset({ season: e.target.value, tab, upto: null, team: null, pos: null, wk: null })}>{seasons.map((s) => <option key={s.season} value={s.season}>Season {s.season}</option>)}</select>
        <select aria-label="Weeks" value={upTo} onChange={(e) => set('upto', e.target.value)}>{[...played].reverse().map((w) => <option key={w} value={w}>Weeks 1–{w}</option>)}</select>
        {tab !== 'ranks' && <select aria-label="Team" value={team.rosterId} onChange={(e) => set('team', e.target.value)}>{sd.teams.map((t) => <option key={t.rosterId} value={t.rosterId}>{teamPeopleLabel(t.people)}</option>)}</select>}
        <select aria-label="Position" value={pos} onChange={(e) => set('pos', e.target.value || null)}><option value="">All positions</option>{['QB', 'RB', 'WR', 'TE', 'K', 'DEF'].map((p) => <option key={p}>{p}</option>)}</select>
      </div>
      {!R.weeks.length ? <div className="card empty">No lineups for {teamPeopleLabel(team.people)} in these weeks.</div> : <>
        {tab === 'weekly' && <Weekly R={R} players={players.data} slots={slots} sel={Number(sp.get(K('wk'))) || null} setSel={(w) => set('wk', String(w))} byeKnown={!!byeOf} />}
        {tab === 'core' && <Core R={R} players={players.data} />}
      </>}
      {tab === 'ranks' && <Ranks results={results} sd={sd} players={players.data} me={me} />}
      <p className="small muted">Counts only starting lineups (no bench, IR or taxi). {byeOf ? 'Byes use this season’s NFL schedule and each player’s current team.' : 'Byes can’t be told apart from injuries for past seasons, so those show as “didn’t score”.'}</p>
    </>
  );
}

/** Every team's lineup continuity for a season's weeks (the team page shows the same numbers). Bye weeks are
 *  known for the current season (from the NFL schedule). */
export function useSeasonContinuity(sd: import('../lib/model').SeasonData | undefined, raw: Record<number, import('../lib/sleeper').SMatchup[]>, weeks: number[], isCur: boolean, players: Record<string, import('../lib/sleeper').SPlayer> | undefined, pos = '') {
  const season = sd?.season ?? '';
  const sched = useAsync(() => (isCur && season ? sleeper.schedule(season).then((r) => r.data) : Promise.resolve(null)), [isCur, season]);
  const byeOf = useMemo(() => {
    const g = sched.data; if (!g?.length || !players) return undefined;
    const has = new Set(g.map((x) => `${x.week}|${x.home}`).concat(g.map((x) => `${x.week}|${x.away}`)));
    return (pid: string, w: number) => { const t = /^[A-Z]{2,3}$/.test(pid) ? pid : players[pid]?.team; return !!t && !has.has(`${w}|${t}`); };
  }, [sched.data, players]);
  const results = useMemo(() => {
    if (!sd) return null;
    const slots = (sd.league.roster_positions ?? []).filter((s) => !['BN', 'IR', 'TAXI'].includes(s));
    const posOf = (pid: string) => (/^[A-Z]{2,3}$/.test(pid) ? 'DEF' : playerPositions(players, pid)[0] ?? '');
    return new Map(sd.teams.map((t) => [t.rosterId, continuity(teamWeeks(raw, t.rosterId, weeks), slots, byeOf, pos ? (p) => posOf(p) === pos : undefined)]));
  }, [sd, raw, weeks.join(','), byeOf, pos, players]); // eslint-disable-line react-hooks/exhaustive-deps
  return { results, byeOf };
}

function Head() { return <div className="pagehead"><div><div className="eyebrow"><Link to="/teams?tab=power">League analytics</Link></div><h1>Lineup continuity</h1></div></div>; }
type Pl = Record<string, import('../lib/sleeper').SPlayer> | undefined;

function Weekly({ R, players, slots, sel, setSel, byeKnown }: { R: CResult; players: Pl; slots: string[]; sel: number | null; setSel: (w: number) => void; byeKnown: boolean }) {
  const [sort, setSort] = useState<'longest' | 'starts'>('longest');
  const [more, setMore] = useState(false);
  const [both, setBoth] = useState(false);
  const pair = R.pairs.find((p) => p.week === sel) ?? R.pairs[R.pairs.length - 1];
  const i = pair ? R.pairs.indexOf(pair) : -1;
  const streaks = [...R.streaks].sort((a, b) => (sort === 'longest' ? b.longest - a.longest || b.starts - a.starts : b.starts - a.starts || b.longest - a.longest));
  const week = pair ? R.weeks.find((w) => w.week === pair.week)! : null;
  const counts = pair ? pair.changes.reduce<Record<string, number>>((m, c) => { if (c.reason) m[c.reason] = (m[c.reason] ?? 0) + 1; return m; }, {}) : {};
  return (
    <>
      <h2 className="ww-h">How steady was the lineup?</h2>
      <div className="lk-cards"><div><span>Different starters</span><b>{R.unique}</b></div><div><span>Every-week starters</span><b>{R.everyWeek.length}</b></div><div><span>Returning per week</span><b>{R.avgReturning == null ? '—' : n1(R.avgReturning)}</b></div></div>
      {pair && week && <>
        <div className="sob-h"><h2 className="ww-h">Week {pair.week} vs Week {pair.prev}</h2><span className="lc-nav"><button disabled={i <= 0} onClick={() => setSel(R.pairs[i - 1].week)} aria-label="Earlier week">‹</button><button disabled={i >= R.pairs.length - 1} onClick={() => setSel(R.pairs[i + 1].week)} aria-label="Later week">›</button></span></div>
        <div className="lc-boxes" aria-label={`${pair.returned.length} returned, ${pair.changes.length} changed`}>{week.starters.map((p, k) => p ? <i key={k} title={`${SLOT[slots[k]] ?? slots[k]}: ${playerName(players, p)}`} className={pair.returned.includes(p) ? 'kept' : 'new'} /> : null)}</div>
        <p className="lc-cap">{pair.returned.length} returned · {pair.changes.length} change{pair.changes.length === 1 ? '' : 's'}</p>
        {pair.changes.length > 0 && <div className="card lc-ch">
          <div className="lc-row hd"><span>Slot</span><span>Week {pair.prev}</span><span>Week {pair.week}</span></div>
          {pair.changes.map((c, k) => (
            <div key={k} className="lc-row"><b>{SLOT[c.slot] ?? c.slot}</b><span>{c.out ? <><Link to={`/explore/player/${c.out}`}>{playerName(players, c.out)}</Link><small>{c.reason ? REASON[c.reason] : ''}{c.reason === 'bench' && c.outPts != null ? ` (scored ${whole(c.outPts)} on the bench)` : ''}</small></> : '—'}</span><span>{c.in ? <Link to={`/explore/player/${c.in}`}>{playerName(players, c.in)}</Link> : '—'}</span></div>
          ))}
          <p className="sob-say">{[counts.bye && `${counts.bye} on bye`, counts.zero && `${counts.zero} didn’t score`, counts.left && `${counts.left} left the roster`, counts.bench && `${counts.bench} benched`, counts.new && `${counts.new} added`].filter(Boolean).join(' · ')}{!byeKnown && counts.zero ? '. “Didn’t score” can mean a bye, an injury or a healthy scratch.' : '.'}</p>
        </div>}
        <button className="linkish" onClick={() => setBoth(!both)}>{both ? 'Hide' : 'Compare'} both lineups ›</button>
        {both && (() => { const prev = R.weeks.find((w) => w.week === pair.prev)!; return (
          <div className="card lc-ch">
            <div className="lc-row hd"><span>Slot</span><span>Week {pair.prev}</span><span>Week {pair.week}</span></div>
            {slots.map((sl, k) => { const a = prev.starters[k], b = week.starters[k]; return (
              <div key={k} className={`lc-row ${a !== b ? 'chg' : ''}`}><b>{SLOT[sl] ?? sl}</b><span>{a ? <>{playerName(players, a)}<small>{whole(prev.pp[a] ?? 0)} pts</small></> : '—'}</span><span>{b ? <>{playerName(players, b)}<small>{whole(week.pp[b] ?? 0)} pts</small></> : '—'}</span></div>); })}
            <div className="lc-row"><b>Total</b><span><b>{whole(prev.starters.reduce((t, p) => t + (p ? prev.pp[p] ?? 0 : 0), 0))}</b></span><span><b>{whole(week.starters.reduce((t, p) => t + (p ? week.pp[p] ?? 0 : 0), 0))}</b></span></div>
          </div>); })()}
      </>}
      <div className="sob-h"><h2 className="ww-h">Longest starting streaks</h2><select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value as 'longest' | 'starts')}><option value="longest">Sort by streak</option><option value="starts">Sort by starts</option></select></div>
      <div className="card nm-lgl">{streaks.slice(0, more ? 99 : 5).map((s) => (
        <Link key={s.pid} to={`/explore/player/${s.pid}`} className="nm-lg"><span><b>{playerName(players, s.pid)}</b><small>{s.longest > 1 ? `Weeks ${s.from}–${s.to}` : `Week ${s.from}`}{s.current === R.weeks.length || s.current === s.longest && s.to === R.weeks[R.weeks.length - 1].week ? ' · active' : ''}</small></span><span className="small">{s.starts} start{s.starts === 1 ? '' : 's'}</span><em>{s.longest} wk{s.longest === 1 ? '' : 's'}</em></Link>
      ))}</div>
      {streaks.length > 5 && <button className="linkish" onClick={() => setMore(!more)}>{more ? 'Show fewer' : `See all ${streaks.length} starters ›`}</button>}
    </>
  );
}

function Core({ R, players }: { R: CResult; players: Pl }) {
  const n = R.weeks.length;
  const rows = [...R.streaks].sort((a, b) => b.starts - a.starts || b.longest - a.longest);
  const core = rows.filter((s) => s.starts / n >= 0.75);
  return (
    <>
      <h2 className="ww-h">The core</h2>
      <p className="sob-say">{core.length} player{core.length === 1 ? '' : 's'} started at least three of every four weeks. {R.everyWeek.length ? `${R.everyWeek.map((p) => playerName(players, p)).join(', ')} never missed a start.` : 'Nobody started every week.'}</p>
      <div className="card bye-bars">{rows.map((s) => (
        <div key={s.pid} className={`bye-row ${s.starts / n >= 0.75 ? 'core' : ''}`}><span><Link to={`/explore/player/${s.pid}`}>{playerName(players, s.pid)}</Link></span><span className="bye-trk"><i style={{ width: `${(s.starts / n) * 100}%` }} /></span><b>{s.starts} of {n}</b></div>
      ))}</div>
    </>
  );
}

function Ranks({ results, sd, players, me }: { results: Map<number, CResult>; sd: import('../lib/model').SeasonData; players: Pl; me: string | null }) {
  const [by, setBy] = useState<'ret' | 'unique' | 'every'>('ret');
  const rows = sd.teams.map((t) => ({ t, R: results.get(t.rosterId)! })).filter((x) => x.R.weeks.length).sort((a, b) => by === 'ret' ? (b.R.avgReturning ?? -1) - (a.R.avgReturning ?? -1) : by === 'unique' ? a.R.unique - b.R.unique : b.R.everyWeek.length - a.R.everyWeek.length);
  return (
    <>
      <div className="sob-h"><h2 className="ww-h">Steadiest to busiest</h2><select aria-label="Rank by" value={by} onChange={(e) => setBy(e.target.value as 'ret' | 'unique' | 'every')}><option value="ret">By returning per week</option><option value="unique">By fewest different starters</option><option value="every">By every-week starters</option></select></div>
      <div className="card sob-table" role="table">
        <div className="sob-row hd lc5" role="row"><span>#</span><span>Team</span><span>Back / wk</span><span>Different</span><span>Every wk</span></div>
        {rows.map(({ t, R }, i) => (
          <Link key={t.rosterId} to={`?tab=weekly&team=${t.rosterId}&season=${sd.season}`} role="row" className={`sob-row lc5 ${me && t.people.includes(me) ? 'sel' : ''}`}><span>{i + 1}</span><span><b>{teamPeopleLabel(t.people)}</b><small>{R.streaks[0] ? `Longest: ${playerName(players, R.streaks[0].pid)} ${R.streaks[0].longest} wks` : ''}</small></span><span>{R.avgReturning == null ? '—' : n1(R.avgReturning)}</span><span>{R.unique}</span><span>{R.everyWeek.length}</span></Link>
        ))}
      </div>
    </>
  );
}
