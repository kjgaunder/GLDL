// Player game log: points against projection week by week, the latest real stat line, and NFL teams by season.
import { useState } from 'react';
import { useUrlSeason } from '../components/nav';
import { useLeague } from '../lib/context';
import { useAsync } from '../lib/hooks';
import { sleeper, type SStatLine } from '../lib/sleeper';
import { fantasyPoints } from '../lib/scoring';
import { margin, whole } from '../lib/format';
import { showProj } from '../components/prefs';
import { Skeleton } from '../components/kit';
import { ShareCard } from '../components/ShareCard';
import { PlayoffSchedule } from '../components/PlayoffSchedule';

type Weekly = Record<string, SStatLine | null> | null | undefined;
const isTeamId = (pid: string) => /^[A-Z]{2,3}$/.test(pid);
const signed = (x: number) => `${x >= 0 ? '+' : '−'}${margin(Math.abs(x))}`;

export interface LogRow { w: number; opp?: string; team?: string; pts: number; proj: number | null; line: SStatLine }

export function logRows(stats: Weekly, proj: Weekly, sc: Record<string, number>): LogRow[] {
  const out: LogRow[] = [];
  for (let w = 1; w <= 18; w++) {
    const line = stats?.[String(w)]; if (!line || !line.stats || !Object.keys(line.stats).length) continue;
    const pl = proj?.[String(w)];
    out.push({ w, opp: line.opponent, team: line.team, pts: fantasyPoints(line.stats, sc), proj: pl?.stats ? fantasyPoints(pl.stats, sc) : null, line });
  }
  return out;
}

/** Points from one part of the game (keys starting with a prefix), under the league's scoring. */
export function partPoints(stats: Record<string, number>, sc: Record<string, number>, prefix: string) {
  return fantasyPoints(stats, Object.fromEntries(Object.entries(sc).filter(([k]) => k.startsWith(prefix))));
}

export function GameLog({ pid }: { pid: string }) {
  const { current } = useLeague();
  const cur = current.data;
  const last = cur ? Number(cur.season) : 2026;
  const seasons = Array.from({ length: last - 2021 }, (_, i) => String(last - i));
  const [season, setSeason] = useUrlSeason(String(last), seasons);
  const [range, setRange] = useState<'last5' | 'season'>('last5');
  const sc = cur?.league.scoring_settings ?? {};
  const st = useAsync(() => (isTeamId(pid) ? Promise.resolve(null) : sleeper.playerWeekly(pid, season).then((r) => r.data)), [pid, season]);
  const pr = useAsync(() => (isTeamId(pid) ? Promise.resolve(null) : sleeper.playerWeeklyProj(pid, season).then((r) => r.data).catch(() => null)), [pid, season]);
  if (isTeamId(pid)) return null;
  const all = logRows(st.data, pr.data, sc);
  const rows = range === 'last5' ? all.slice(-5) : all;
  const projOk = showProj() && rows.some((r) => r.proj != null);
  const withP = rows.filter((r) => r.proj != null);
  const ppg = rows.length ? rows.reduce((t, r) => t + r.pts, 0) / rows.length : null;
  const max = Math.max(10, ...rows.map((r) => Math.max(r.pts, projOk ? r.proj ?? 0 : 0)));
  const latest = all[all.length - 1];
  return (
    <>
      <section className="card pad">
        <div className="ms-head"><h3>Game log</h3>
          <span className="chips">
            <select aria-label="Season" data-page-season="" value={season} onChange={(e) => setSeason(e.target.value)}>{seasons.map((x) => <option key={x}>{x}</option>)}</select>
            <select aria-label="Games shown" value={range} onChange={(e) => setRange(e.target.value as 'last5' | 'season')}><option value="last5">Last 5</option><option value="season">Whole season</option></select>
          </span>
        </div>
        {st.loading && !st.data ? <Skeleton rows={2} h={80} /> : !rows.length ? <div className="empty">No games with stats in {season}.</div> : <>
          <div className="tw-grid" style={{ margin: '8px 0 12px' }}>
            <div><b>{ppg == null ? '—' : whole(ppg)}</b><span>Points per game</span></div>
            <div><b>{rows.filter((r) => r.pts >= 20).length}/{rows.length}</b><span>20+ point games</span></div>
            {projOk && <div><b>{withP.filter((r) => r.pts > r.proj!).length}/{withP.length}</b><span>Beat projection</span></div>}
          </div>
          <h3 style={{ margin: '4px 0' }}>{projOk ? 'Points vs projection' : 'Points by week'}</h3>
          <div className="gl-bars" role="img" aria-label={`Points by week in ${season}`}>
            {rows.map((r) => {
              const cls = !projOk || r.proj == null ? '' : r.pts >= r.proj ? 'up' : 'dn';
              return (
                <div key={r.w} className="gl-col" title={`Week ${r.w}: ${whole(r.pts)}${r.proj != null && projOk ? `, projected ${whole(r.proj)}` : ''}`}>
                  <div className="gl-plot">
                    <i className={cls} style={{ height: `${(Math.max(0, r.pts) / max) * 100}%` }}><em>{whole(r.pts)}</em></i>
                    {projOk && r.proj != null && <u style={{ bottom: `${(r.proj / max) * 100}%` }} />}
                  </div>
                  <span>Wk {r.w}</span>
                </div>
              );
            })}
          </div>
          {projOk && <div className="dv-key small" style={{ marginTop: 4 }}><i className="up" />Above <i className="dn" />Below <b style={{ marginLeft: 10 }}>—</b> Projected</div>}
          <div style={{ overflowX: 'auto', marginTop: 10 }}>
            <table className="tbl missed">
              <thead><tr><th>Week</th><th>Opp</th><th className="num">Pts</th>{projOk && <><th className="num">Proj</th><th className="num">+/–</th></>}</tr></thead>
              <tbody>{[...rows].reverse().map((r) => <tr key={r.w}><td><b>{r.w}</b></td><td>{r.opp ? `vs ${r.opp}` : '—'}{r.team && <small>{r.team}</small>}</td><td className="num"><b>{whole(r.pts)}</b></td>{projOk && <><td className="num">{r.proj == null ? '—' : whole(r.proj)}</td><td className={`num ${r.proj == null ? '' : r.pts >= r.proj ? 'g' : 'r2'}`}><b>{r.proj == null ? '—' : signed(r.pts - r.proj)}</b></td></>}</tr>)}</tbody>
            </table>
          </div>
          <div className="small muted" style={{ marginTop: 6 }}>Every NFL game he played, scored with GLDL settings, whether or not he was in a GLDL lineup.{projOk ? ' Projections: RotoWire via Sleeper.' : ''}</div>
        </>}
      </section>
      {latest && <Breakdown r={latest} sc={sc} season={season} />}
      <ShareCard pid={pid} season={season} />
      {season === String(last) && <PlayoffSchedule pid={pid} />}
      <NflTeams pid={pid} seasons={seasons} />
    </>
  );
}

function Breakdown({ r, sc, season }: { r: LogRow; sc: Record<string, number>; season: string }) {
  const s = r.line.stats; const n = (k: string) => Math.round(s[k] ?? 0);
  const parts: [string, string, string[], number][] = [
    ['Passing', 'pass', [`${n('pass_cmp')}/${n('pass_att')}`, `${n('pass_yd')} yards`, `${n('pass_td')} TD`, `${n('pass_int')} INT`], n('pass_att')],
    ['Rushing', 'rush', [`${n('rush_att')} carries`, `${n('rush_yd')} yards`, `${n('rush_td')} TD`], n('rush_att')],
    ['Receiving', 'rec', [`${n('rec')}/${n('rec_tgt')} catches`, `${n('rec_yd')} yards`, `${n('rec_td')} TD`], n('rec_tgt') + n('rec')],
  ].filter((x) => (x[3] as number) > 0) as [string, string, string[], number][];
  if (!parts.length) return null;
  const pts = parts.map(([l, pre]) => [l, partPoints(s, sc, pre)] as const).sort((a, b) => b[1] - a[1]);
  const top = pts[0];
  return (
    <section className="card pad">
      <div className="ms-head"><h3>{season} Week {r.w} breakdown</h3>{r.opp && <span className="muted small">vs {r.opp}</span>}</div>
      {parts.map(([l, , cells]) => <div key={l} className="bd-row"><b>{l}</b>{cells.map((c) => <span key={c}>{c}</span>)}</div>)}
      {r.pts > 0 && top[1] > 0 && parts.length > 1 && <div className="bd-note">{top[0]} added {whole(top[1])} points, {Math.round((top[1] / r.pts) * 100)}% of his {whole(r.pts)}.</div>}
    </section>
  );
}

/** Which NFL team he played for, season by season, from the team on each weekly stat line. */
export function teamStints(weeks: Weekly): { team: string; from: number; to: number; games: number }[] {
  const out: { team: string; from: number; to: number; games: number }[] = [];
  for (let w = 1; w <= 18; w++) { const l = weeks?.[String(w)]; if (!l?.team || !l.stats || !Object.keys(l.stats).length) continue;
    const lastS = out[out.length - 1]; if (lastS && lastS.team === l.team) { lastS.to = w; lastS.games++; } else out.push({ team: l.team, from: w, to: w, games: 1 }); }
  return out;
}

function NflTeams({ pid, seasons }: { pid: string; seasons: string[] }) {
  const data = useAsync(() => Promise.all(seasons.map((s) => sleeper.playerWeekly(pid, s).then((r) => [s, r.data] as const).catch(() => [s, null] as const))), [pid, seasons.join()]);
  if (!data.data) return data.loading ? <Skeleton rows={1} h={60} /> : null;
  const rows = data.data.map(([s, w]) => [s, teamStints(w)] as const).filter(([, t]) => t.length);
  if (!rows.length) return null;
  return (
    <section className="card pad">
      <div className="ms-head"><h3>NFL teams by season</h3><span className="muted small">From his weekly stat lines</span></div>
      {rows.map(([s, t]) => <div key={s} className="bd-row"><b>{s}</b>{t.map((x) => <span key={x.team + x.from}><b>{x.team}</b> {x.from === x.to ? `Wk ${x.from}` : `Wk ${x.from}–${x.to}`} · {x.games} game{x.games > 1 ? 's' : ''}</span>)}</div>)}
    </section>
  );
}
