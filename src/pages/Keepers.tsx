import { PLink } from '../components/nav';
import { Fragment, useEffect, useMemo, useState } from 'react';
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

export const MAX_KEEPERS = 20;
const POS_LIMIT: Record<string, number> = { QB: 5, K: 3, DEF: 3 };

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

/** Keeper tracker. Cuts happen in Sleeper (D2), so nothing is submitted here: the page shows where every roster stands
 *  against the 20-player limit, who looks like a keeper by long-term value, and who is on the bubble. */
export default function Keepers() {
  const { current } = useLeague();
  const players = usePlayers();
  const V = useValues();
  const season = useUpcomingSeason();
  const cur = current.data;
  const [open, setOpen] = useState<number | null>(null);
  const dl = new Date(`${season}-06-30T23:59:00-04:00`);
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow">{season} keepers · <RuleLinks text="D2" /></div><h1>Keeper tracker</h1></div><DataStatus states={[current, players]} /></div>
      <section className="hero rise">
        <div className="eyebrow">Cut-down deadline</div>
        <div style={{ fontFamily: 'var(--head)', fontStyle: 'italic', fontWeight: 700, fontSize: 24 }}>{fmtDate(dl)} at 11:59 PM ET</div>
        {Date.now() < dl.getTime() && <Countdown to={dl} />}
        <p style={{ margin: '8px 0 0', opacity: .85, fontSize: 14 }}>Cut down to {MAX_KEEPERS} in Sleeper (at most 5 QBs, 3 kickers, 3 defenses). This page just tracks it.</p>
      </section>
      {!cur || !players.data ? <Skeleton rows={8} /> : (
        <div className="tbl-wrap card"><table className="tbl">
          <thead><tr><th>Team</th><th className="num">On roster</th><th className="num">To cut</th><th>Bubble (likely 18–22 by long-term value)</th><th /></tr></thead>
          <tbody>{cur.teams.map((t) => {
            const ids = rosterOf(cur, t);
            const ranked = [...ids].sort((a, b) => (V.vals?.get(b)?.dyn ?? 0) - (V.vals?.get(a)?.dyn ?? 0));
            const w = keeperWarnings(ids.length > MAX_KEEPERS ? ranked.slice(0, MAX_KEEPERS) : ids, ids, players.data, (id) => playerName(players.data, id)).filter((x) => !x.startsWith('No longer'));
            const cut = Math.max(0, ids.length - MAX_KEEPERS);
            return (<Fragment key={t.rosterId}>
              <tr>
                <td className="mgr"><span className="who"><TeamBadge people={t.people} size="sm" />{teamPeopleLabel(t.people)}</span></td>
                <td className="num">{ids.length}</td>
                <td className="num">{cut ? <b className="down">{cut}</b> : <span className="up">✓</span>}</td>
                <td className="small">{V.vals ? ranked.slice(17, 22).map((id) => playerName(players.data, id)).join(', ') : <span className="muted">needs player values</span>}{w.length > 0 && <div className="down">{w.join(' ')}</div>}</td>
                <td><button className="chip" onClick={() => setOpen(open === t.rosterId ? null : t.rosterId)}>{open === t.rosterId ? 'Hide' : 'Roster'}</button></td>
              </tr>
              {open === t.rosterId && <tr><td colSpan={5}><ol className="small keep-list">{ranked.map((id, k) => <li key={id} className={k >= MAX_KEEPERS ? 'muted' : ''}><PLink pid={id} players={players.data} /> <span className="muted">{playerPositions(players.data, id)[0]}{V.vals?.get(id) ? ` · ${Math.round(V.vals.get(id)!.dyn).toLocaleString()}` : ''}</span>{k === MAX_KEEPERS - 1 && <hr />}</li>)}</ol></td></tr>}
            </Fragment>);
          })}</tbody>
        </table></div>
      )}
      <p className="muted small">Order is by long-term value, so it’s a guess at who each team keeps, not their real choice. Rosters update from Sleeper.</p>
    </>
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
                <td className="mgr">{teamPeopleLabel(t.people)}</td>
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
