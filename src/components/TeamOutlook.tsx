// Team hub "Outlook" tab: where a current team stands as a dynasty roster, and what to do about it.
// Built from the shared value model (estimates) and Sleeper rosters.
import { Link } from 'react-router-dom';
import { useFinder } from '../pages/TradeFinder';
import { NEED_SLOTS } from '../lib/tradeFinder';
import type { Team } from '../lib/model';
import { int, ordinal, whole } from '../lib/format';
import { Skeleton } from './kit';
import { useTeamRanks } from './teamRanks';
import { TeamPlan } from './TeamPlan';

const AGES: [string, (a: number) => boolean][] = [['24 & under', (a) => a <= 24], ['25–27', (a) => a >= 25 && a <= 27], ['28–30', (a) => a >= 28 && a <= 30], ['31+', (a) => a >= 31]];
const AGE_COLORS = ['#1f8a57', 'var(--blue-2)', 'var(--gold)', '#e0603a'];

export function TeamOutlook({ t }: { t: Team }) {
  const { A, teams } = useFinder();
  const { R } = useTeamRanks();
  const cur = A.cur;
  if (!cur || !A.vals || !teams.size) return A.loading ? <Skeleton rows={6} /> : <div className="card empty">The outlook needs player values, which didn't load.</div>;
  const row = R?.rows.find((x) => x.t.rosterId === t.rosterId);
  const pv = (teams.get(t.rosterId) ?? []).filter((a) => a.kind === 'pick').reduce((s, a) => s + a.value, 0);
  const players = (teams.get(t.rosterId) ?? []).filter((a) => a.kind === 'player' && a.pos !== 'K' && a.pos !== 'DEF');
  const ageVal = AGES.map(([, f]) => players.filter((a) => { const age = A.vals!.get(a.id.slice(7))?.age; return age != null && f(age); }).reduce((s, a) => s + a.value, 0));
  const ageTot = ageVal.reduce((s, v) => s + v, 0) || 1;
  const starters = Object.entries(NEED_SLOTS).flatMap(([pos, k]) => players.filter((a) => a.pos === pos).sort((a, b) => (b.win ?? 0) - (a.win ?? 0)).slice(0, k));
  const ages = starters.map((a) => A.vals!.get(a.id.slice(7))?.age).filter((x): x is number => x != null);
  const avgAge = ages.length ? ages.reduce((s, v) => s + v, 0) / ages.length : null;
  const best = [...players].sort((a, b) => b.value - a.value).slice(0, 3);
  return (
    <>
      <TeamPlan rid={t.rosterId} />
      <dl className="kvs to-kv">
        <div><dt>Long term</dt><dd>{row ? `${ordinal(row.rk.long)} of ${cur.teams.length}, going by the best 20 players` : '—'}</dd></div>
        <div><dt>Future picks</dt><dd>{row ? `${ordinal(row.rk.picks)} of ${cur.teams.length}, worth ${int(pv)}` : int(pv)}</dd></div>
        {avgAge != null && <div><dt>Age</dt><dd>The starters average {avgAge.toFixed(1)}</dd></div>}
      </dl>
      <section>
        <div className="sechead"><h2>Age profile</h2><span className="eyebrow">Share of roster value</span></div>
        <div className="card pad">
          <div className="rv-stack">{ageVal.map((v, i) => v > 0 && <span key={i} style={{ flex: v, background: AGE_COLORS[i] }}>{Math.round((v / ageTot) * 100)}%</span>)}</div>
          <div className="lo-legend" style={{ marginTop: 6 }}>{AGES.map(([l], i) => <span key={l}><i style={{ background: AGE_COLORS[i] }} />{l}</span>)}</div>
          {best.length > 0 && <p className="small" style={{ margin: 0 }}>Most valuable: {best.map((a, i) => <span key={a.id}>{i > 0 && ', '}<Link to={`/explore/player/${a.id.slice(7)}`}>{a.label}</Link> ({whole(a.value)})</span>)}.</p>}
        </div>
      </section>
    </>
  );
}
