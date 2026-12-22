// A player's NFL games in the GLDL playoff weeks, with how many points each opponent gives up to his position.
import { useLeague } from '../lib/context';
import { useAsync } from '../lib/hooks';
import { sleeper } from '../lib/sleeper';
import { usePlayers } from '../pages/exploreData';
import { useUsage } from '../pages/usageData';
import { whole } from '../lib/format';

export function PlayoffSchedule({ pid, compact }: { pid: string; compact?: boolean }) {
  const { current, week } = useLeague();
  const players = usePlayers();
  const cur = current.data;
  const season = cur?.season ?? '';
  const start = cur?.league.settings.playoff_week_start || 15;
  const weeks = [start, start + 1, start + 2];
  const isDef = /^[A-Z]{2,3}$/.test(pid);
  const team = isDef ? pid : players.data?.[pid]?.team ?? null;
  const pos = isDef ? 'DEF' : players.data?.[pid]?.position ?? '';
  const sched = useAsync(() => (season ? sleeper.schedule(season, 6 * 3_600_000).then((r) => r.data ?? []) : Promise.resolve([])), [season]);
  const U = useUsage(season, Math.max(1, Math.min(18, week > 0 && week < 99 ? week : 18)), !!season && ['QB', 'RB', 'WR', 'TE'].includes(pos));
  if (!cur || !team || !sched.data?.length || week > start + 2) return null;
  const rows = weeks.map((w) => { const g = sched.data!.find((x) => x.week === w && (x.home === team || x.away === team)); return { w, opp: g ? (g.home === team ? g.away : g.home) : null, home: g ? g.home === team : null, any: sched.data!.some((x) => x.week === w) }; });
  if (rows.every((r) => !r.any)) return null;
  const A = U.data?.allowed;
  const cells = rows.map((r) => {
    const rk = r.opp && A ? A.rank(r.opp, pos) : null; const v = r.opp ? A?.avg.get(r.opp)?.get(pos) : undefined;
    const tone = rk == null ? '' : rk <= Math.ceil(A!.teams / 3) ? 'good' : rk > A!.teams - Math.ceil(A!.teams / 3) ? 'bad' : '';
    return <div key={r.w} className={`po-sched ${tone}`}><span className="small muted">Week {r.w}</span><b>{!r.any ? '—' : r.opp ? `${r.home ? 'vs' : '@'} ${r.opp}` : 'BYE'}</b>{rk != null && v != null && <span className="small">{whole(v)} to {pos}s · #{rk}</span>}</div>;
  });
  if (compact) return <div><div className="ww-sub">GLDL playoff weeks</div><div className="po-row">{cells}</div></div>;
  return (
    <section className="card pad">
      <h3 style={{ marginTop: 0 }}>Fantasy playoff schedule</h3>
      <div className="po-row">{cells}</div>
      <div className="small muted">His NFL games in the GLDL playoff weeks ({start}–{start + 2}). {['QB', 'RB', 'WR', 'TE'].includes(pos) ? `Under each: the fantasy points per game that defense has allowed to ${pos}s this season (GLDL scoring) and its rank, #1 giving up the most. Green is one of the easier third, red the toughest third.` : ''} Past results, not a forecast.</div>
    </section>
  );
}
