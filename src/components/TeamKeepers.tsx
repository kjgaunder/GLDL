// Keepers on the team page (Dec 2026): in the offseason, until the cut-down deadline, the team's likely keepers and
// likely cuts, ranked by long-term value the same way the Keeper tracker does. A guess, not the team's choice.
// When it shows: src/lib/keeperWindow.ts.
import { Link } from 'react-router-dom';
import type { SeasonData, Team } from '../lib/model';
import { MAX_KEEPERS, suggestKeepers } from '../lib/keeperRules';
import { playerName, playerPositions } from '../lib/allData';
import { useValues } from '../pages/valueData';
import { usePlayers } from '../pages/exploreData';
import { fmtDate, fmtTime } from '../lib/time';
import { whole } from '../lib/format';
import { Skeleton } from './kit';

export function TeamKeepers({ t, cur, deadline }: { t: Team; cur: SeasonData; deadline: string }) {
  const V = useValues();
  const players = usePlayers();
  if (!V.vals || !players.data) return V.loading || players.loading ? <Skeleton rows={3} /> : <div className="card empty">Keeper guesses need player values, which didn’t load.</div>;
  const r = cur.rosters.find((x) => x.roster_id === t.rosterId);
  const ids = [...new Set([...(r?.players ?? []), ...(r?.reserve ?? []), ...(r?.taxi ?? [])])];
  if (!ids.length) return <div className="card empty">The roster loads from Sleeper.</div>;
  const pos = (id: string) => V.vals!.get(id)?.pos ?? playerPositions(players.data, id)[0] ?? (/^[A-Z]{2,3}$/.test(id) ? 'DEF' : '?');
  const dyn = (id: string) => V.vals!.get(id)?.dyn ?? 0;
  const { keep, cut } = suggestKeepers(ids, dyn, pos);
  const must = Math.max(0, ids.length - MAX_KEEPERS);
  const d = new Date(deadline);
  // the same long-term value the Keeper tracker ranks by; kickers and defenses are rated on their own scale
  const row = (id: string) => {
    const p = pos(id), v = V.vals!.get(id);
    return <li key={id}><span className="tk-pos">{p}</span><Link to={`/explore/player/${id}`}>{playerName(players.data, id)}</Link><span className="tk-v">{p === 'K' || p === 'DEF' ? 'own scale' : v ? whole(v.dyn) : '—'}</span></li>;
  };
  return (
    <div className="tk">
      <p className="small" style={{ marginTop: 0 }}><b>{ids.length}</b> on the roster, IR and taxi included. Keep up to <b>{MAX_KEEPERS}</b> by {fmtDate(d)}, {fmtTime(d)} ET: {must ? <b className="down">{must} must go</b> : 'no cuts needed'}.</p>
      <div className="grid g2">
        <section><h3 className="tk-h">Likely keepers</h3><ol className="tk-list">{keep.map(row)}</ol></section>
        <section><h3 className="tk-h">Likely cuts</h3>{cut.length ? <ol className="tk-list">{cut.map(row)}</ol> : <p className="small muted">Nobody: the whole roster fits.</p>}</section>
      </div>
      <p className="small muted">A guess from long-term value, the site’s RosterAudit-based rating the Keeper tracker uses. Kickers and defenses are never auto-kept. The team makes the real choice in Sleeper. <Link to="/draft?tab=keepers">Plan it in the Keeper tracker ›</Link></p>
    </div>
  );
}
