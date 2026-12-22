import { PlayerRow, usePageTab, PLink } from '../components/nav';
import { useMyPerson } from '../lib/gameday';
import { whole } from '../lib/format';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, backendReady, teamIdFor, type KeeperRow } from '../lib/backend';
import { useAsync } from '../lib/hooks';
import { useLeague } from '../lib/context';
import { usePlayers } from './exploreData';
import { playerName, playerPositions } from '../lib/allData';
import { teamPeopleLabel, type SeasonData, type Team } from '../lib/model';
import { fmtDate, fmtTime } from '../lib/time';
import { Countdown, DataStatus, RuleLinks } from '../components/ui';
import { Skeleton, TeamBadge } from '../components/kit';
import { useUpcomingSeason } from './Owners';
import type { SPlayer } from '../lib/sleeper';
import { useValues } from './valueData';

import { MAX_KEEPERS } from '../lib/keeperRules';
import { D1 } from '../lib/rosterAudit';
export { MAX_KEEPERS };
// the D1 position limits, from the one place they're defined
const POS_LIMIT: Record<string, number> = { QB: D1.QB, K: D1.K, DEF: D1.DEF };

/** Warnings for a keeper list, checked against the team's current Sleeper roster. */
export function keeperWarnings(ids: string[], roster: string[], players: Record<string, SPlayer> | undefined, name: (id: string) => string = (x) => x): string[] {
  const out: string[] = [];
  if (ids.length > MAX_KEEPERS) out.push(`${ids.length} keepers picked; D2 allows ${MAX_KEEPERS}.`);
  const dup = ids.filter((id, i) => ids.indexOf(id) !== i);
  if (dup.length) out.push(`Listed twice: ${[...new Set(dup)].map(name).join(', ')}.`);
  const gone = ids.filter((id) => !roster.includes(id));
  if (gone.length) out.push(`No longer on this team in Sleeper: ${gone.map(name).join(', ')}.`);
  for (const [pos, lim] of Object.entries(POS_LIMIT)) {
    const n = ids.filter((id) => (players?.[id]?.position ?? (/^[A-Z]{2,3}$/.test(id) ? 'DEF' : '')) === pos).length;
    if (n > lim) out.push(`${n} ${pos === 'DEF' ? 'defenses' : pos === 'K' ? 'kickers' : 'QBs'} kept; D1 allows ${lim}.`);
  }
  return out;
}

export function rosterOf(cur: SeasonData, t: Team) {
  const r = cur.rosters.find((x) => x.roster_id === t.rosterId);
  return [...new Set([...(r?.players ?? []), ...(r?.reserve ?? []), ...(r?.taxi ?? [])])];
}

function useKeeperData() {
  const { current } = useLeague();
  const season = useUpcomingSeason();
  const players = usePlayers();
  const deadline = useAsync(() => (backendReady ? api.keeperDeadline(season) : Promise.resolve(`${season}-06-30T23:59:00-04:00`)), [season]);
  const rows = useAsync(() => (backendReady ? api.keepers(season) : Promise.resolve([] as KeeperRow[])), [season]);
  return { cur: current.data, season, players, deadline, rows, states: [current, players, rows] };
}

/** Suggested keepers for one roster: the best MAX_KEEPERS by long-term value within the QB limit. Kickers and
 *  defenses are rated on their own scale, so they are never auto-kept; teams re-add them in the draft or free agency. */
export function suggestKeepers(ids: string[], dyn: (id: string) => number, pos: (id: string) => string, keepSpecialists = false) {
  const ranked = [...ids].sort((a, b) => dyn(b) - dyn(a));
  const keep: string[] = []; const n: Record<string, number> = {};
  for (const id of ranked) {
    const p = pos(id);
    if (!keepSpecialists && (p === 'K' || p === 'DEF')) continue;
    if (keep.length >= MAX_KEEPERS) break;
    if (POS_LIMIT[p] && (n[p] ?? 0) >= POS_LIMIT[p]) continue;
    keep.push(id); n[p] = (n[p] ?? 0) + 1;
  }
  return { ranked, keep, cut: ranked.filter((id) => !keep.includes(id)) };
}

/** Keeper tracker. Cuts happen in Sleeper (D2), so nothing is submitted here: the page shows where every roster stands
 *  against the 20-player limit, suggested keepers by long-term value, and who is likely to be cut league-wide. */
export default function Keepers() {
  const { current } = useLeague();
  const players = usePlayers();
  const V = useValues();
  const season = useUpcomingSeason();
  const cur = current.data;
  const [tab, bar] = usePageTab([{ key: 'plan', label: 'Plan my keepers' }, { key: 'teams', label: 'Every team' }, { key: 'pool', label: 'Likely cuts' }]);
  const dl = new Date(`${season}-06-30T23:59:00-04:00`);
  const pos = (id: string) => V.vals?.get(id)?.pos ?? playerPositions(players.data, id)[0] ?? (/^[A-Z]{2,3}$/.test(id) ? 'DEF' : '?');
  const dyn = (id: string) => V.vals?.get(id)?.dyn ?? 0;
  const plans = useMemo(() => (cur ? cur.teams.map((t) => { const ids = rosterOf(cur, t); return { t, ids, ...suggestKeepers(ids, dyn, pos) }; }) : []), [cur, V.vals, players.data]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow">{season} keepers · <RuleLinks text="D2" /></div><h1>Keepers</h1></div><DataStatus states={[current, players]} /></div>
      <section className="hero rise">
        <div className="eyebrow">Cut-down deadline</div>
        <div style={{ fontFamily: 'var(--head)', fontStyle: 'italic', fontWeight: 700, fontSize: 24 }}>{fmtDate(dl)} at 11:59 PM ET</div>
        {Date.now() < dl.getTime() && <Countdown to={dl} />}
        <p style={{ margin: '8px 0 0', opacity: .85, fontSize: 14 }}>Bring IR players back, then cut down to {MAX_KEEPERS} in Sleeper (at most 5 QBs, 3 kickers, 3 defenses). This page helps you plan; it doesn't change Sleeper.</p>
      </section>
      {bar}
      {!cur || !players.data ? <Skeleton rows={8} /> : !V.vals ? <div className="card empty">{V.loading ? 'Player values are loading…' : 'Player values are not available right now.'}</div> : <>
        {tab === 'plan' && <KeeperPlanner cur={cur} plans={plans} players={players.data} pos={pos} dyn={dyn} />}
        {tab === 'teams' && <KeeperTeams plans={plans} players={players.data} dyn={dyn} pos={pos} />}
        {tab === 'pool' && <CutPool plans={plans} players={players.data} dyn={dyn} pos={pos} />}
      </>}
      <p className="muted small">Suggestions rank players by long-term value (the site's estimate), so they're a guess at what each team keeps, not their real choice. Kickers and defenses aren't auto-kept because they're rated on their own scale and easy to re-add.</p>
    </>
  );
}

type Plan = { t: Team; ids: string[]; ranked: string[]; keep: string[]; cut: string[] };
type Fns = { players: Record<string, SPlayer>; pos: (id: string) => string; dyn: (id: string) => number };

function KeeperPlanner({ cur, plans, players, pos, dyn }: { cur: SeasonData; plans: Plan[] } & Fns) {
  const [me, setMe] = useMyPerson();
  const [pick, setPick] = useState<number | null>(null);
  const mine = cur.teams.find((t) => me && t.people.includes(me as never));
  const rid = pick ?? mine?.rosterId ?? cur.teams[0].rosterId;
  const plan = plans.find((p) => p.t.rosterId === rid)!;
  const key = `gldl.keepplan.${rid}`;
  const [over, setOver] = useState<Record<string, boolean>>({});
  useEffect(() => { try { setOver(JSON.parse(localStorage.getItem(key) ?? '{}')); } catch { setOver({}); } }, [key]);
  const save = (o: Record<string, boolean>) => { setOver(o); try { localStorage.setItem(key, JSON.stringify(o)); } catch { /* blocked */ } };
  const kept = plan.ranked.filter((id) => over[id] ?? plan.keep.includes(id));
  const warn = keeperWarnings(kept, plan.ids, players, (id) => playerName(players, id));
  const tot = kept.reduce((s, id) => s + dyn(id), 0);
  const sugTot = plan.keep.reduce((s, id) => s + dyn(id), 0);
  const order = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'];
  const mix = order.map((p) => [p, kept.filter((id) => pos(id) === p).length] as const).filter(([, n]) => n);
  const lastKeep = plan.keep[plan.keep.length - 1], firstCut = plan.cut.find((id) => !['K', 'DEF'].includes(pos(id)));
  return (
    <section>
      <div className="chips" style={{ alignItems: 'center', marginBottom: 8 }}>
        <select aria-label="Team" value={rid} onChange={(e) => { const r = Number(e.target.value); setPick(r); const t = cur.teams.find((x) => x.rosterId === r); if (!me && t) setMe(t.people[0]); }}>{cur.teams.map((t) => <option key={t.rosterId} value={t.rosterId}>{teamPeopleLabel(t.people)}</option>)}</select>
        {Object.keys(over).length > 0 && <button className="chip" onClick={() => save({})}>Reset to suggestion</button>}
      </div>
      <div className="stat">
        <div><b>{plan.ids.length}</b><span>On roster now</span></div>
        <div><b className={kept.length > MAX_KEEPERS ? 'down' : ''}>{kept.length}/{MAX_KEEPERS}</b><span>Keeping</span></div>
        <div><b>{Math.max(0, plan.ids.length - kept.length)}</b><span>To cut</span></div>
        <div><b>{whole(tot)}</b><span>{Object.keys(over).length ? `Kept value (suggested ${whole(sugTot)})` : 'Kept value'}</span></div>
      </div>
      {mix.length > 0 && <div className="kp-mix">{mix.map(([p, n]) => <span key={p} className={`pos ${p}`} style={{ flex: n }}>{p} {n}</span>)}</div>}
      {warn.length > 0 && <div className="notice" style={{ marginTop: 6 }}>{warn.join(' ')}</div>}
      {lastKeep && firstCut && <p className="small">Toughest call: <b><PLink pid={lastKeep} players={players} /></b> ({whole(dyn(lastKeep))}) is the last one kept and <b><PLink pid={firstCut} players={players} /></b> ({whole(dyn(firstCut))}) the first one out.</p>}
      {!plan.ranked.length ? <div className="card empty">Sleeper shows no players on this roster right now, so there is nothing to plan yet.</div> : <div className="kp-list card">
        {plan.ranked.map((id, i) => {
          const on = over[id] ?? plan.keep.includes(id); const p = pos(id);
          return (
            <label key={id} className={`kp-row ${on ? 'on' : ''}`}>
              <input type="checkbox" checked={on} onChange={() => save({ ...over, [id]: !on })} />
              <span className="mono small muted">{i + 1}</span>
              <span className={`pos ${p}`}>{p}</span>
              <span className="kp-name"><Link to={`/explore/player/${id}`} onClick={(e) => e.stopPropagation()}>{playerName(players, id)}</Link><span className="muted small">{players[id]?.team ?? 'FA'}{players[id]?.age ? ` · ${players[id].age}` : ''}{over[id] != null ? ' · your change' : ''}</span></span>
              <span className="mono small">{p === 'K' || p === 'DEF' ? 'own scale' : whole(dyn(id))}</span>
            </label>
          );
        })}
      </div>}
      <p className="muted small">Tick or untick to plan your own list. Changes stay on this device only.</p>
    </section>
  );
}

function KeeperTeams({ plans, players, dyn, pos }: { plans: Plan[] } & Fns) {
  const [open, setOpen] = useState<number | null>(null);
  const rows = plans.map((p) => ({ ...p, kv: p.keep.reduce((s, id) => s + dyn(id), 0), cv: p.cut.filter((id) => !['K', 'DEF'].includes(pos(id))).reduce((s, id) => s + dyn(id), 0) })).sort((a, b) => b.kv - a.kv);
  const max = Math.max(1, ...rows.map((r) => r.kv + r.cv));
  return (
    <section>
      <div className="lo-legend"><span><i style={{ background: 'var(--blue-2)' }} />Value kept (best 20)</span><span><i style={{ background: 'var(--red)' }} />Value cut</span></div>
      <div className="card pad">
        {rows.map((r, i) => (
          <div key={r.t.rosterId}>
            <button className="cap-row" onClick={() => setOpen(open === r.t.rosterId ? null : r.t.rosterId)} aria-expanded={open === r.t.rosterId}>
              <span className="rk mono">{i + 1}</span>
              <span className="cap-name"><b>{teamPeopleLabel(r.t.people)}</b><span className="muted small">{r.ids.length} on roster · {Math.max(0, r.ids.length - MAX_KEEPERS)} must go</span></span>
              <span className="cap-bar"><i style={{ width: `${(r.kv / max) * 100}%`, background: 'var(--blue-2)' }} /><i style={{ width: `${(r.cv / max) * 100}%`, background: 'var(--red)' }} /></span>
              <b className="mono">{whole(r.kv)}</b>
            </button>
            {open === r.t.rosterId && (
              <div className="cap-list small">
                <div><b>Likely cuts:</b> {r.cut.length ? r.cut.map((id, k) => <span key={id}>{k > 0 && ', '}<Link to={`/explore/player/${id}`}>{playerName(players, id)}</Link> <span className="muted">({pos(id)})</span></span>) : 'none'}</div>
                <div style={{ marginTop: 4 }}><b>Bubble:</b> {r.keep.slice(-3).map((id) => playerName(players, id)).join(', ')}</div>
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

function CutPool({ plans, players, dyn, pos }: { plans: Plan[] } & Fns) {
  const [f, setF] = useState('ALL');
  const pool = plans.flatMap((p) => p.cut.map((id) => ({ id, t: p.t }))).filter((x) => !['K', 'DEF'].includes(pos(x.id)) && (f === 'ALL' || pos(x.id) === f)).sort((a, b) => dyn(b.id) - dyn(a.id)).slice(0, 25);
  return (
    <section>
      <p className="small" style={{ marginTop: 0 }}>Players each team would likely cut if they keep their best 20. Released players join the draft pool (G3), so this is an early look at who could be available.</p>
      <div className="chips" style={{ marginBottom: 6 }}>{['ALL', 'QB', 'RB', 'WR', 'TE'].map((p) => <button key={p} className={`chip ${f === p ? 'on' : ''}`} onClick={() => setF(p)}>{p === 'ALL' ? 'All' : p}</button>)}</div>
      <div className="card">{pool.length ? pool.map((x, i) => <PlayerRow key={x.id} pid={x.id} name={playerName(players, x.id)} pos={pos(x.id)} sub={<>{i + 1}. {players[x.id]?.team ?? 'FA'} · likely cut by {teamPeopleLabel(x.t.people)}</>} value={whole(dyn(x.id))} valueLabel="long term" />) : <div className="empty">No likely cuts at this position.</div>}</div>
    </section>
  );
}

export function KeeperPicker({ cur, team, season, players, row, closed, onSaved, official }: { cur: SeasonData; team: Team; season: string; players: Record<string, SPlayer>; row?: KeeperRow; closed: boolean; onSaved: () => void; official?: boolean }) {
  const roster = useMemo(() => rosterOf(cur, team), [cur, team]);
  const [sel, setSel] = useState<string[]>(row?.player_ids ?? []);
  const [msg, setMsg] = useState<{ ok?: string; err?: string }>({});
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState(row?.official_note ?? '');
  useEffect(() => { setSel(row?.player_ids ?? []); }, [row?.player_ids]);
  const nm = (id: string) => playerName(players, id);
  const warnings = keeperWarnings(sel, roster, players, nm);
  const locked = !official && (closed || row?.status === 'final');
  const toggle = (id: string) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const save = async (submit: boolean, status?: 'draft' | 'submitted' | 'final') => {
    setBusy(true); setMsg({});
    try {
      if (official) await api.officialKeepers(season, teamIdFor(team.people), sel, status ?? 'submitted', note);
      else await api.saveKeepers(season, sel, submit);
      setMsg({ ok: official ? `Saved as ${status}.` : submit ? 'Submitted. You can still change it until the deadline.' : 'Draft saved. It isn’t submitted yet.' });
      onSaved();
    } catch (e) { setMsg({ err: (e as Error).message }); } finally { setBusy(false); }
  };
  const order = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'];
  const sorted = [...roster].sort((a, b) => order.indexOf(playerPositions(players, a)[0] ?? 'Z') - order.indexOf(playerPositions(players, b)[0] ?? 'Z') || nm(a).localeCompare(nm(b)));
  const r = cur.rosters.find((x) => x.roster_id === team.rosterId);
  return (
    <section className="card pad">
      <div className="sechead" style={{ margin: '0 0 6px' }}>
        <span className="who"><TeamBadge people={team.people} size="sm" /><b>{team.teamName}</b></span>
        <span className="mono">{sel.length}/{MAX_KEEPERS} kept · {Math.max(0, MAX_KEEPERS - sel.length)} open · {roster.length - sel.length} to cut</span>
      </div>
      <div className="status">{row ? `Status: ${row.status === 'final' ? 'finalized by an official' : row.status}${row.submitted_at ? ` · submitted ${fmtDate(new Date(row.submitted_at))}` : ''}` : 'Not started'}</div>
      {row?.official_note && <div className="notice info" style={{ marginTop: 6 }}>Official note: {row.official_note}</div>}
      {warnings.length > 0 && <div className="notice" style={{ marginTop: 6 }}><ul style={{ margin: 0, paddingLeft: 18 }}>{warnings.map((w, i) => <li key={i}>{w}</li>)}</ul></div>}
      <div className="keeper-grid">
        {sorted.map((id) => {
          const pos = playerPositions(players, id)[0] ?? '?';
          const on = sel.includes(id);
          return (
            <label key={id} className={`asset ${on ? 'on' : ''}`}>
              <input type="checkbox" checked={on} disabled={locked || (!on && sel.length >= MAX_KEEPERS)} onChange={() => toggle(id)} />
              <span style={{ flex: 1, minWidth: 0 }}><span className={`pos ${pos}`}>{pos}</span> {nm(id)}
                <span className="muted" style={{ display: 'block', fontSize: 11 }}>{players[id]?.team ?? 'FA'}{players[id]?.age ? ` · ${players[id].age}` : ''}{(r?.reserve ?? []).includes(id) ? ' · on IR' : ''}{(r?.taxi ?? []).includes(id) ? ' · taxi' : ''}</span></span>
            </label>
          );
        })}
      </div>
      {official && <input type="text" aria-label="Official note" placeholder="Note to the team (optional)" value={note} onChange={(e) => setNote(e.target.value)} style={{ width: '100%', marginTop: 8 }} />}
      <div className="chips" style={{ marginTop: 10 }}>
        {official ? <>
          <button className="chip" disabled={busy} onClick={() => save(true, 'submitted')}>Save as submitted</button>
          <button className="chip on" disabled={busy || sel.length > MAX_KEEPERS} onClick={() => save(true, 'final')}>Finalize</button>
          <button className="chip" disabled={busy} onClick={() => save(false, 'draft')}>Reopen as draft</button>
        </> : !locked && <>
          <button className="chip" disabled={busy} onClick={() => save(false)}>Save draft</button>
          <button className="chip on" disabled={busy || sel.length === 0 || sel.length > MAX_KEEPERS} onClick={() => save(true)}>Submit keepers</button>
        </>}
      </div>
      {msg.ok && <div className="notice info" role="status" style={{ marginTop: 8 }}>{msg.ok}</div>}
      {msg.err && <div className="notice" role="alert" style={{ marginTop: 8 }}>{msg.err}</div>}
      {locked && !official && <p className="muted" style={{ fontSize: 13 }}>{row?.status === 'final' ? 'A League Official finalized your keepers.' : 'The deadline has passed. Ask the Commissioner about changes.'}</p>}
    </section>
  );
}

/** Official panel tab: every team's status, warnings, and an editor. */
export function KeepersAdmin() {
  const K = useKeeperData();
  const [open, setOpen] = useState<string | null>(null);
  const cur = K.cur;
  if (!cur || !K.players.data) return <Skeleton rows={6} />;
  const dl = K.deadline.data ? new Date(K.deadline.data) : null;
  return (
    <>
      <section className="card pad" style={{ marginBottom: 12 }}>
        <h3>{K.season} keepers</h3>
        <p className="muted" style={{ fontSize: 13, marginTop: 0 }}>Deadline {dl ? `${fmtDate(dl)} at ${fmtTime(dl)} ET` : 'June 30 at 11:59 PM ET'} (change it on the Dates tab with the keeper cut date). Owners pick on the <Link to="/keepers">Keepers page</Link>. Officials can edit any list and finalize it; finalized lists are locked for the owner. Warnings compare each list with the current Sleeper roster.</p>
        <div className="tbl-wrap"><table className="tbl">
          <thead><tr><th>Team</th><th>Status</th><th className="num">Kept</th><th>Warnings</th><th /></tr></thead>
          <tbody>{cur.teams.map((t) => {
            const k = K.rows.data?.find((r) => r.team_id === teamIdFor(t.people));
            const w = k ? keeperWarnings(k.player_ids, rosterOf(cur, t), K.players.data, (id) => playerName(K.players.data, id)) : [];
            return (
              <tr key={t.key}>
                <td className="mgr"><Link to={`/team/${cur.season}/${t.rosterId}`} style={{ color: 'inherit' }}>{teamPeopleLabel(t.people)}</Link></td>
                <td>{k ? <span className={`tag ${k.status === 'final' ? 'conf' : k.status === 'submitted' ? '' : 'tent'}`}>{k.status}</span> : <span className="tag tent">not started</span>}</td>
                <td className="num">{k?.player_ids.length ?? 0}/{MAX_KEEPERS}</td>
                <td style={{ fontSize: 12.5 }}>{w.length ? w.join(' ') : <span className="muted">none</span>}</td>
                <td><button className="chip" onClick={() => setOpen(open === t.key ? null : t.key)}>{open === t.key ? 'Close' : 'Edit'}</button></td>
              </tr>
            );
          })}</tbody>
        </table></div>
      </section>
      {open && (() => { const t = cur.teams.find((x) => x.key === open)!; return <KeeperPicker cur={cur} team={t} season={K.season} players={K.players.data!} row={K.rows.data?.find((r) => r.team_id === teamIdFor(t.people))} closed={false} onSaved={() => K.rows.refresh()} official />; })()}
    </>
  );
}
