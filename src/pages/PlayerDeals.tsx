// Player profile: trade deals from the site's Trade finder, and the GLDL history summary.
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useFinder, startersOf } from './TradeFinder';
import { packageValue } from './TradeLab';
import { findPackages, needsOf, NEED_SLOTS, type FAsset } from '../lib/tradeFinder';
import { useMyPerson } from '../lib/gameday';
import type { AllData } from '../lib/allData';
import type { MoveEvent, WeekRoster } from '../lib/moves';
import { teamPeopleLabel, type Team } from '../lib/model';
import { whole } from '../lib/format';
import { Skeleton } from '../components/kit';

const calcLink = (me: number, them: number, get: string[], give: string[]) => `/trade-lab?teams=${me},${them}&m=${[...get.map((id) => `${id}~${me}`), ...give.map((id) => `${id}~${them}`)].join(',')}`;

/** Points per game of a simple best lineup (QB 2, RB 3, WR 4, TE 2: the spots a GLDL lineup really uses). */
export function lineupPpg(ids: string[], info: (id: string) => { pos?: string; ppg: number } | undefined) {
  let t = 0;
  for (const [pos, n] of Object.entries(NEED_SLOTS)) t += ids.map(info).filter((x) => x?.pos === pos).map((x) => x!.ppg).sort((a, b) => b - a).slice(0, n).reduce((a, b) => a + b, 0);
  return t;
}

/** Contend now / Balanced / Rebuild, from how much of a package is picks and how much helps this season. */
export function dealStyle(assets: FAsset[]): ['contend' | 'balanced' | 'rebuild', string] {
  const tot = assets.reduce((t, a) => t + a.value, 0) || 1;
  const picks = assets.filter((a) => a.kind === 'pick').reduce((t, a) => t + a.value, 0) / tot;
  const win = assets.reduce((t, a) => t + (a.win ?? 0), 0) / tot;
  if (picks >= 0.6) return ['rebuild', 'Rebuild'];
  if (picks <= 0.2 && win >= 0.9) return ['contend', 'Contend now'];
  return ['balanced', 'Balanced'];
}

export function PlayerDeals({ pid, owner, all }: { pid: string; owner?: Team; all?: AllData }) {
  const { A, teams, strengths } = useFinder();
  const [me] = useMyPerson();
  const cur = all?.seasons[0];
  const myRid = cur?.teams.find((t) => me && t.people.includes(me))?.rosterId;
  const name = (rid: number) => { const t = cur?.teams.find((x) => x.rosterId === rid); return t ? teamPeopleLabel(t.people) : `Team ${rid}`; };
  const id = `player:${pid}`;
  const deals = useMemo(() => {
    if (!owner) return [];
    const target = teams.get(owner.rosterId)?.find((a) => a.id === id); if (!target) return [];
    const needs = needsOf(strengths.get(owner.rosterId), 2);
    const out: { from: number; assets: FAsset[]; value: number; diff: number }[] = [];
    for (const [rid, list] of teams) {
      if (rid === owner.rosterId) continue;
      const pk = findPackages(target.value, list, (v) => packageValue(v), { needs, exclude: startersOf(list), max: 1 })[0];
      if (pk) out.push({ from: rid, ...pk });
    }
    // one of each style where possible, the viewer's own offer first
    const styled = out.map((d) => ({ ...d, style: dealStyle(d.assets) })).sort((a, b) => (a.from === myRid ? -1 : b.from === myRid ? 1 : Math.abs(a.diff) - Math.abs(b.diff)));
    const pick: typeof styled = [];
    for (const s of ['contend', 'balanced', 'rebuild']) { const d = styled.find((x) => x.style[0] === s && !pick.includes(x)); if (d) pick.push(d); }
    const mine = styled.find((x) => x.from === myRid); if (mine && !pick.includes(mine)) pick.unshift(mine);
    return pick.slice(0, 4);
  }, [owner, teams, strengths, id, myRid]);
  if (!owner) return <div className="card empty">He isn’t on a GLDL roster, so there’s no one to trade with. <Link to="/free-agents">Free agents ›</Link></div>;
  if (A.loading && !teams.size) return <Skeleton rows={2} h={90} />;
  const target = teams.get(owner.rosterId)?.find((a) => a.id === id);
  if (!target) return <div className="card empty">He has no trade value yet, so the Trade finder can’t build offers.</div>;
  // who replaces him on his current team
  const own = teams.get(owner.rosterId) ?? [];
  const next = own.filter((a) => a.kind === 'player' && a.pos === target.pos && a.id !== id).sort((a, b) => (b.win ?? 0) - (a.win ?? 0))[0];
  const yours = owner.rosterId === myRid;
  const info = (aid: string) => { const v = A.vals?.get(aid.slice(7)); return v ? { pos: v.pos, ppg: v.ppg } : undefined; };
  const ownIds = own.filter((a) => a.kind === 'player').map((a) => a.id);
  const before = lineupPpg(ownIds, info);
  const change = (assets: FAsset[]) => lineupPpg([...ownIds.filter((x) => x !== id), ...assets.filter((a) => a.kind === 'player').map((a) => a.id)], info) - before;
  return (
    <>
      <div className="send-bar"><span>{yours ? 'You send' : `${name(owner.rosterId)} sends`}</span><b>{target.label}</b><em>value {whole(target.value)}</em></div>
      <section>
        <div className="sechead"><h2>{yours ? 'What you could get back' : 'What it could take'}</h2></div>
        {deals.length ? deals.map((d) => (
          <div key={d.from} className={`deal card pad deal-${d.style[0]}`}>
            <div className="deal-top"><span className="deal-kind">{d.style[1]}</span>{(() => { const c = change(d.assets); return <span className={`ppg-chip ${c >= 0 ? 'up' : 'dn'}`} title={`Change to ${name(owner.rosterId)}'s starting lineup points per game (estimate)`}>{c >= 0 ? '+' : '−'}{Math.abs(c).toFixed(1)} PPG</span>; })()}</div>
            <div className="small muted">from {d.from === myRid ? 'your team' : name(d.from)}</div>
            <div className="deal-assets">{d.assets.map((a) => a.label).join(' + ')}</div>
            <div className="small">Package {whole(d.value)} · {Math.abs(d.diff) < 1 ? 'even' : d.diff > 0 ? `${whole(d.diff)} more than him` : `${whole(-d.diff)} less than him`}{' · '}<Link to={calcLink(d.from, owner.rosterId, [id], d.assets.map((a) => a.id))}>Open in calculator ›</Link></div>
          </div>
        )) : <div className="card empty">No team has a fair package of up to three pieces without using its starters.</div>}
        <div className="small muted">From the Trade finder: real rosters and values (RosterAudit-based), each team’s starters left out. Not offers anyone has made. PPG: estimated change to {yours ? 'your' : `${name(owner.rosterId)}’s`} starting lineup from this season’s points per game.</div>
      </section>
      <section className="card pad call">
        <h3>Before you accept</h3>
        <p>{next ? <>If {name(owner.rosterId)} trades him, their next {target.pos} is <Link to={`/explore/player/${next.id.slice(7)}`}>{next.label}</Link>.</> : `${name(owner.rosterId)} has no other ${target.pos} on the roster.`}</p>
        <p>Check whose picks are in the deal and where those teams sit in the standings: an early first is worth far more than a late one.</p>
      </section>
      <div className="p-actions"><Link className="btn ghost" to={`/trade-finder?want=${id}`}>Trade finder</Link><Link className="btn" to={calcLink(myRid ?? owner.rosterId, owner.rosterId, [id], [])}>Open trade calculator ›</Link></div>
    </>
  );
}

/** Owners, trades, how he arrived, points by manager and his best GLDL start. */
export function HistorySummary({ pid, events, wr, all }: { pid: string; events: MoveEvent[]; wr: WeekRoster[]; all?: AllData }) {
  const ownerOf = (season: string, roster: number) => all?.seasons.find((s) => s.season === season)?.teams.find((t) => t.rosterId === roster);
  const managers = new Map<string, { starts: number; pts: number }>();
  let best: { pts: number; season: string; week: number; roster: number } | null = null;
  for (const w of wr) {
    if (!w.starters.includes(pid)) continue;
    const t = ownerOf(w.season, w.roster); const k = t ? teamPeopleLabel(t.people) : `Team ${w.roster}`;
    const pts = w.pp[pid] ?? 0; const m = managers.get(k) ?? { starts: 0, pts: 0 }; m.starts++; m.pts += pts; managers.set(k, m);
    if (!best || pts > best.pts) best = { pts, season: w.season, week: w.week, roster: w.roster };
  }
  const rows = [...managers.entries()].sort((a, b) => b[1].pts - a[1].pts);
  const total = rows.reduce((t, [, m]) => t + m.pts, 0);
  const owners = new Set(events.flatMap((e) => e.legs.filter((l) => l.asset === `player:${pid}` && l.to != null).map((l) => { const t = ownerOf(e.season, l.to!); return t ? t.people.join('+') : `${e.season}:${l.to}`; })));
  const trades = events.filter((e) => e.kind === 'trade').length;
  const dr = events.find((e) => e.kind === 'draft');
  const COLORS = ['#007eae', '#10243a', '#ffbc43', '#f36032', '#8cc3cc', '#c93624'];
  return (
    <>
      <section className="card pad"><div className="tw-grid">
        <div><b>{owners.size || '—'}</b><span>GLDL owner{owners.size === 1 ? '' : 's'}</span></div>
        <div><b>{trades}</b><span>Trade{trades === 1 ? '' : 's'}</span></div>
        <div><b>{dr?.draft ? `${dr.draft.round}.${String(dr.draft.slot).padStart(2, '0')}` : '—'}</b><span>{dr?.draft ? `${dr.season} rookie pick` : 'Not a GLDL rookie pick'}</span></div>
      </div></section>
      {rows.length > 0 && <section>
        <div className="sechead"><h2>Points by manager</h2><span className="eyebrow">Starts only</span></div>
        <div className="card" style={{ overflowX: 'auto' }}><table className="tbl missed"><thead><tr><th>Manager</th><th className="num">Starts</th><th className="num">Points</th><th className="num">PPG</th></tr></thead>
          <tbody>{rows.map(([k, m], i) => <tr key={k}><td><span className="edge"><i style={{ background: COLORS[i % COLORS.length] }} />{k}</span></td><td className="num">{m.starts}</td><td className="num">{whole(m.pts)}</td><td className="num">{m.starts ? whole(m.pts / m.starts) : '—'}</td></tr>)}</tbody></table></div>
        {rows.length > 1 && total > 0 && <><div className="h2h-strip">{rows.map(([k, m], i) => <i key={k} style={{ flex: m.pts, background: COLORS[i % COLORS.length] }} title={`${k}: ${Math.round((m.pts / total) * 100)}%`} />)}</div>
          <div className="small muted">{rows[0][0]} got {Math.round((rows[0][1].pts / total) * 100)}% of his {whole(total)} GLDL starting points.</div></>}
      </section>}
      {best && best.pts > 0 && <section className="card pad call"><h3>Best GLDL start</h3><p>{whole(best.pts)} points for {(() => { const t = ownerOf(best.season, best.roster); return t ? teamPeopleLabel(t.people) : `Team ${best.roster}`; })()} · {best.season} Week {best.week}</p></section>}
    </>
  );
}
