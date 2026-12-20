import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, backendReady, teamIdFor, type KeeperRow } from '../lib/backend';
import { useAuth } from '../lib/auth';
import { useAsync } from '../lib/hooks';
import { useLeague } from '../lib/context';
import { usePlayers } from './exploreData';
import { playerName, playerPositions } from '../lib/allData';
import { teamPeopleLabel, type SeasonData, type Team } from '../lib/model';
import { fmtDate, fmtTime } from '../lib/time';
import { Countdown, DataStatus, RuleLinks } from '../components/ui';
import { Skeleton, TeamBadge } from '../components/kit';
import { NotConnected, useUpcomingSeason } from './Owners';
import type { SPlayer } from '../lib/sleeper';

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

/** Owner page: pick up to 20 keepers before the D2 deadline. */
export default function Keepers() {
  const { member } = useAuth();
  const K = useKeeperData();
  if (!backendReady) return <><div className="pagehead"><div><div className="eyebrow">D2</div><h1>Keepers</h1></div></div><NotConnected what="Keeper selection" /></>;
  const cur = K.cur;
  const myTeam = cur && member ? cur.teams.find((t) => teamIdFor(t.people) === member.team_id) : undefined;
  const dl = K.deadline.data ? new Date(K.deadline.data) : null;
  const closed = !!dl && Date.now() > dl.getTime();
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow">{K.season} keepers · <RuleLinks text="D2" /></div><h1>Keepers</h1></div><DataStatus states={K.states} /></div>
      <section className="hero rise">
        <div className="eyebrow">Deadline</div>
        <div style={{ fontFamily: 'var(--head)', fontStyle: 'italic', fontWeight: 700, fontSize: 24 }}>{dl ? `${fmtDate(dl)} at ${fmtTime(dl)} ET` : 'June 30 at 11:59 PM ET'}</div>
        {dl && !closed && <Countdown to={dl} />}
        <p style={{ margin: '8px 0 0', opacity: .85, fontSize: 14 }}>Keep up to {MAX_KEEPERS} players at any position, within the D1 limits (at most 5 QBs, 3 kickers and 3 defenses). Return IR players to your roster before cutting. Everyone else goes back into the player pool. You can change your picks until the deadline; other teams’ lists stay private until then.</p>
      </section>
      {!member ? <div className="card empty"><Link to="/signin">Sign in</Link> to pick your keepers.</div>
        : !cur || !K.players.data ? <Skeleton rows={8} />
        : !myTeam ? <div className="card empty">Couldn’t match your account to a team in Sleeper.</div>
        : <KeeperPicker cur={cur} team={myTeam} season={K.season} players={K.players.data} row={K.rows.data?.find((r) => r.mine)} closed={closed} onSaved={() => K.rows.refresh()} />}
      {closed && <AllKeepers cur={cur} rows={K.rows.data ?? []} players={K.players.data} />}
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

function AllKeepers({ cur, rows, players }: { cur?: SeasonData; rows: KeeperRow[]; players?: Record<string, SPlayer> }) {
  if (!cur) return null;
  return (
    <section>
      <div className="sechead"><h2>Every team’s keepers</h2></div>
      <div className="grid g2e">
        {cur.teams.map((t) => {
          const k = rows.find((r) => r.team_id === teamIdFor(t.people));
          return (
            <div key={t.key} className="card pad">
              <div className="who"><TeamBadge people={t.people} size="sm" /><b>{teamPeopleLabel(t.people)}</b><span className="tag">{k ? `${k.player_ids.length} kept · ${k.status}` : 'no list'}</span></div>
              <div style={{ fontSize: 13, marginTop: 6 }}>{k?.player_ids.map((id) => playerName(players, id)).join(', ') || <span className="muted">Nothing submitted.</span>}</div>
            </div>
          );
        })}
      </div>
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
