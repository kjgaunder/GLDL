// Trade block pieces shown outside the Trade block page (Dec 2026): a team's block on its team page, and an
// "On the trade block" chip on a player's page. Both read the shared block list (one load for the whole site).
import { Link } from 'react-router-dom';
import type { Team } from '../lib/model';
import { teamIdFor } from '../lib/backend';
import { useTradeBlocks } from '../lib/useTradeBlocks';
import { playerName } from '../lib/allData';
import { usePlayers } from '../pages/exploreData';
import { useLeague } from '../lib/context';
import { fmtDate } from '../lib/time';

/** The players on a team's block that are still on its roster (a traded or dropped player falls off by itself). */
export function stillOffered(offering: string[], roster: Set<string>) { return offering.filter((pid) => roster.has(pid)); }

export function rosterSet(cur: { rosters: { roster_id: number; players?: string[] | null; reserve?: string[] | null; taxi?: string[] | null }[] }, rid: number) {
  const r = cur.rosters.find((x) => x.roster_id === rid);
  return new Set([...(r?.players ?? []), ...(r?.reserve ?? []), ...(r?.taxi ?? [])]);
}

export function TeamBlockCard({ t }: { t: Team }) {
  const { rows } = useTradeBlocks();
  const { current } = useLeague();
  const players = usePlayers();
  const cur = current.data;
  const b = rows.find((r) => r.team_id === teamIdFor(t.people));
  if (!b || !cur) return null;
  const offered = stillOffered(b.offering, rosterSet(cur, t.rosterId)), kept = stillOffered(b.keeping ?? [], rosterSet(cur, t.rosterId));
  if (!offered.length && !kept.length && !b.wants.length && !b.picks && !b.note) return null;
  return (
    <section className="card pad tb-mini">
      <div className="ms-head"><h3>{offered.length || b.wants.length || b.picks ? 'On the trade block' : 'Trade block'}</h3><Link className="eyebrow" to={`/trade-center?tab=block#block-${b.team_id}`}>Trade block ›</Link></div>
      {offered.length > 0 && <p className="small" style={{ margin: '4px 0' }}><b>Would move:</b> {offered.map((pid, i) => <span key={pid}>{i ? ', ' : ''}<Link to={`/explore/player/${pid}`}>{playerName(players.data, pid)}</Link></span>)}</p>}
      {kept.length > 0 && <p className="small" style={{ margin: '4px 0' }}><b>Not for trade:</b> {kept.map((pid, i) => <span key={pid}>{i ? ', ' : ''}<Link to={`/explore/player/${pid}`}>{playerName(players.data, pid)}</Link></span>)}</p>}
      {(b.wants.length > 0 || b.picks) && <p className="small" style={{ margin: '4px 0' }}><b>Looking for:</b> {[...b.wants, ...(b.picks ? ['open to moving picks'] : [])].join(', ')}</p>}
      {b.note && <p className="small tb-note">“{b.note}”</p>}
      <div className="small muted">Listed by the team, updated {fmtDate(new Date(b.updated_at), { month: 'short', day: 'numeric' })}.</div>
    </section>
  );
}

/** Is this player on his own team's block? (team by roster id; the block names the team) */
export function useOnBlock(teams: Team[] | undefined) {
  const { rows } = useTradeBlocks();
  return (rid: number, pid: string) => { const t = teams?.find((x) => x.rosterId === rid); return !!t && rows.some((r) => r.team_id === teamIdFor(t.people) && r.offering.includes(pid)); };
}

/** Has his own team marked this player not for trade? (team by roster id) */
export function useKept(teams: Team[] | undefined) {
  const { rows } = useTradeBlocks();
  return (rid: number, pid: string) => { const t = teams?.find((x) => x.rosterId === rid); return !!t && rows.some((r) => r.team_id === teamIdFor(t.people) && (r.keeping ?? []).includes(pid)); };
}
/** Every player some team has marked not for trade, by roster id: what the trade finder steers around. */
export function useKeptSets(teams: Team[] | undefined): Map<number, Set<string>> {
  const { rows } = useTradeBlocks(); const out = new Map<number, Set<string>>();
  for (const t of teams ?? []) { const b = rows.find((r) => r.team_id === teamIdFor(t.people)); if (b?.keeping?.length) out.set(t.rosterId, new Set(b.keeping)); }
  return out;
}

export function BlockChip({ pid, owner }: { pid: string; owner?: Team }) {
  const { rows } = useTradeBlocks();
  if (!owner) return null;
  const id = teamIdFor(owner.people);
  const b = rows.find((r) => r.team_id === id && r.offering.includes(pid));
  if (b) return <Link className="p-chip tb-chip" to={`/trade-center?tab=block#block-${id}`}>On the trade block</Link>;
  return rows.some((r) => r.team_id === id && (r.keeping ?? []).includes(pid)) ? <Link className="p-chip tb-chip keep" to={`/trade-center?tab=block#block-${id}`}>Not for trade</Link> : null;
}
