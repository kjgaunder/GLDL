// The 2021 season as a history-book page (4.3): the real results the league has on record, and beside them an
// estimate of what each roster scored, rebuilt from the July 2022 rosters and real 2021 NFL statistics (lib/season2021).
// Everything estimated says so. Nothing on this page counts toward records, career totals or all-time lists.
import { useMemo, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { useAll, useMoves, usePlayers } from './exploreData';
import { useAsync } from '../lib/hooks';
import { sleeper, TTL, type SStatLine } from '../lib/sleeper';
import { indexLines } from '../lib/scoring';
import { importRosters, rebuild2021 } from '../lib/season2021';
import { HISTORY } from '../data/history';
import { playerName, playerPositions } from '../lib/allData';
import { personName, teamPeopleLabel } from '../lib/model';
import { DataStatus } from '../components/ui';
import { Skeleton } from '../components/kit';
import { num, ordinal } from '../lib/format';

const WEEKS = Array.from({ length: 17 }, (_, i) => i + 1); // the 2021 title was played in weeks 16–17

/** The 2021 estimate, shown inside the 2021 season page of the history book (4.4; it was a page of its own in 4.3). */
export function Estimate2021() {
  const all = useAll(), moves = useMoves(all.data), players = usePlayers();
  const stats = useAsync(() => Promise.all(WEEKS.map((w) => sleeper.weekStats('2021', w, TTL.archive).then((r) => r.data ?? []).catch(() => [] as SStatLine[]))), []);
  const projs = useAsync(() => Promise.all(WEEKS.map((w) => sleeper.projections('2021', w).then((r) => r.data ?? []).catch(() => [] as SStatLine[]))), []);
  const [open, setOpen] = useState<number | null>(null);
  const H = HISTORY.find((h) => h.season === '2021');
  const s22 = all.data?.seasons.find((s) => s.season === '2022');
  const R = useMemo(() => {
    if (!s22 || !moves.data || !stats.data || !players.data) return null;
    const sc = s22.league.scoring_settings ?? {}, slots = s22.league.roster_positions ?? [];
    const by = importRosters(moves.data.events);
    if (!by.size) return null;
    const S = stats.data.map((l) => indexLines(l, sc)), P = (projs.data ?? []).map((l) => indexLines(l, sc));
    const has = stats.data.map((l) => l.length > 0);
    const posOf = (pid: string) => (/^[A-Z]{2,3}$/.test(pid) ? ['DEF'] : playerPositions(players.data, pid));
    return { has, ...rebuild2021({
      teams: s22.teams.filter((t) => by.has(t.rosterId)).map((t) => ({ rid: t.rosterId, people: t.people, players: by.get(t.rosterId)! })), slots, weeks: WEEKS.filter((w) => has[w - 1]),
      pts: (w, pid) => S[w - 1]?.get(pid)?.pts ?? null, proj: (w, pid) => P[w - 1]?.get(pid)?.pts ?? null, posOf,
    }) };
  }, [s22, moves.data, stats.data, projs.data, players.data]);
  const nm = (pid: string) => playerName(players.data, pid);
  const finish = (people: string[]) => {
    if (!H) return null; const mine = (ps: string[]) => ps.some((p) => people.includes(p));
    if (H.champions.some((c) => mine(c.people))) return 'Champion';
    if (H.runnerUp && mine(H.runnerUp.people)) return 'Runner-up';
    const row = H.standings.find((s) => mine(s.people));
    return row ? (row.rank ? `Finished ${ordinal(row.rank)}` : 'Finished in the top four') : null;
  };
  return (
    <>
      <DataStatus states={[all, players]} />
      <section>
        <div className="sechead"><h2>What each roster scored</h2><span className="tag est-tag">Estimate, not a record</span></div>
        <div className="notice info small">
          <b>This part is an estimate.</b> <b>Real:</b> each team’s roster as the commissioner set it when the league moved to Sleeper on July 5, 2022 (the players were first loaded onto the wrong teams and then moved to the right ones; the corrected rosters are used), and what every player scored in each 2021 NFL game. <b>Guessed:</b> who started (the highest projected player at each spot that week, or the one who had been scoring most where no projection exists), that rosters never changed during the season, and that the 2022 scoring rules applied. <b>Not here at all:</b> who played whom. There are no games, wins or losses, and none of this counts toward any record.
        </div>
        {R && !R.has.some(Boolean) ? <div className="card empty">Sleeper’s 2021 statistics didn’t load, so there is nothing to estimate from right now. The real results above don’t depend on them.</div> : !R ? (stats.loading || moves.loading || all.loading ? <Skeleton rows={4} h={70} /> : <div className="card empty">The 2021 statistics or the 2022 rosters didn’t load from Sleeper, so the estimate can’t be built right now.</div>) : <>
          {R.teams.map((t, i) => { const f = finish(t.people), o = open === t.rid; return (
            <div key={t.rid} className="card pad" style={{ marginTop: 8 }}>
              <button className="ro-p-h" onClick={() => setOpen(o ? null : t.rid)} aria-expanded={o} style={{ width: '100%' }}><span style={{ textAlign: 'left' }}><b>{i + 1}. {teamPeopleLabel(t.people)}</b><small style={{ display: 'block' }} className="muted">{f ? `Really: ${f.toLowerCase()}` : `No 2021 finish on record for ${t.people.map(personName).join(' & ')}`}</small></span><span style={{ textAlign: 'right' }}><b>≈{num(t.total)}</b><small style={{ display: 'block' }} className="muted">≈{num(t.avg)} a week</small></span></button>
              <p className="small" style={{ margin: '6px 0 0' }}>{t.size} players on the roster. Most points as a starter: {t.top.map((x) => `${nm(x.pid)} ≈${num(x.pts)}`).join(', ') || 'nobody'}.</p>
              {o && <div className="tbl-wrap" style={{ marginTop: 8 }}><table className="tbl"><thead><tr><th>Week</th><th className="num">Est. points</th><th>Starters chosen by</th><th>Top starter</th></tr></thead><tbody>{t.weeks.map((w) => { const best = [...w.starters].sort((a, b) => b.pts - a.pts)[0]; return <tr key={w.w}><td>{w.w}</td><td className="num">≈{num(w.total)}</td><td>{w.by === 'projection' ? 'projection' : 'recent form'}</td><td>{best?.pid ? `${nm(best.pid)} ${num(best.pts)}` : '—'}</td></tr>; })}</tbody></table></div>}
            </div>); })}
          <p className="muted small">Ordered by estimated points, which is not how the season finished: {R.byProjection ? `starters came from projections in ${R.byProjection} week${R.byProjection === 1 ? '' : 's'}` : 'Sleeper has no 2021 projections'}{R.byForm ? `${R.byProjection ? ' and' : ', so starters came'} from recent form in ${R.byForm}` : ''}.{R.skipped.length ? ` Week${R.skipped.length === 1 ? '' : 's'} ${R.skipped.join(', ')} left out: there was nothing to choose starters by.` : ''}{R.has.some((x) => !x) ? ' Some weeks had no statistics from Sleeper and are missing.' : ''} A roster that looks strong here may have finished low, and the other way round.</p>
        </>}
      </section>
      <p className="small muted">If the league’s old 2021 page still exists, its real schedule and scores would replace this estimate.</p>
    </>
  );
}

/** The old address of the 2021 page: it lives in the history book now. */
export default function Season2021() { return <Navigate to="/explore/season/2021" replace />; }
