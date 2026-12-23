import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api, backendReady, type RetireRow } from '../lib/backend';
import { useAuth, OFFICE } from '../lib/auth';
import { useAsync } from '../lib/hooks';
import { fmtDate } from '../lib/time';
import { RuleLinks } from '../components/ui';
import { NotConnected } from './Owners';

const STATUS: Record<RetireRow['status'], string> = { pending: 'Waiting for officials', acknowledged: 'Officials are working on the handoff', completed: 'Handoff complete', declined: 'Declined by officials', withdrawn: 'Withdrawn' };

/** Member settings: account info and the Retire From League request. */
export default function Account() {
  const { member, session, signOut } = useAuth();
  const reqs = useAsync(() => (backendReady && member ? api.retireRequests() : Promise.resolve([] as RetireRow[])), [member?.id]);
  if (!backendReady) return <><div className="pagehead"><div><h1>My account</h1></div></div><NotConnected what="Account settings" /></>;
  if (!member) return <><div className="pagehead"><div><h1>My account</h1></div></div><div className="card empty"><Link to="/signin">Sign in</Link> to see your account.</div></>;
  const mine = (reqs.data ?? []).filter((r) => r.mine);
  const open = mine.find((r) => r.status === 'pending' || r.status === 'acknowledged');
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow">Settings</div><h1>My account</h1></div></div>
      <section className="card pad" style={{ marginBottom: 12 }}>
        <h3>{member.display_name}</h3>
        <div className="muted">{member.official_rank ? OFFICE[member.official_rank] : 'Owner'} · {session?.user.email ?? member.email}</div>
        <div className="chips" style={{ marginTop: 10 }}><Link className="chip" to="/draft?tab=keepers">Keepers</Link><Link className="chip" to="/meeting">Annual meeting</Link><button className="chip" onClick={signOut}>Sign out</button></div>
        <p style={{ fontSize: 14, margin: '10px 0 0' }}><Link to="/app">Phone app and alerts</Link>: put GLDL on your home screen and choose which alerts this device gets.</p>
        <p className="muted" style={{ fontSize: 12.5, marginBottom: 0 }}>Forgot your password later? Ask a League Official for a reset code, then use “Forgot your password?” on the sign-in page.</p>
      </section>
      <section className="card pad">
        <h3>Retire from the league</h3>
        <p style={{ fontSize: 14 }}>Leaving is allowed at any time under <RuleLinks text="A3" />. When possible, announce it on Draft Lottery Day or give a League Official at least two months’ notice before the next meeting. Sending a request only tells the officials. Your access, roster, picks and history stay exactly as they are until a replacement owner takes over, and your records and accomplishments are kept permanently. The replacement inherits the roster, draft picks and any trade obligations.</p>
        {open ? <OpenRequest r={open} onDone={() => reqs.refresh()} /> : <RetireForm onDone={() => reqs.refresh()} />}
        {mine.filter((r) => r !== open).length > 0 && <div style={{ marginTop: 10 }}><div className="eyebrow">Earlier requests</div>{mine.filter((r) => r !== open).map((r) => <div key={r.id} className="ev" style={{ fontSize: 13 }}><span>{fmtDate(new Date(r.created_at))}</span><span>{STATUS[r.status]}</span></div>)}</div>}
      </section>
    </>
  );
}

function OpenRequest({ r, onDone }: { r: RetireRow; onDone: () => void }) {
  const [err, setErr] = useState<string>();
  const [confirm, setConfirm] = useState(false);
  return (
    <div className="notice info">
      <b>Request sent {fmtDate(new Date(r.created_at))}</b> · {STATUS[r.status]}
      {r.effective && <div>Timing: {r.effective}</div>}
      {r.review_note && <div>Officials: {r.review_note}</div>}
      <div className="chips" style={{ marginTop: 8 }}>
        {!confirm ? <button className="chip" onClick={() => setConfirm(true)}>Withdraw request</button>
          : <><span>Withdraw it and stay in the league?</span><button className="chip on" onClick={async () => { try { await api.withdrawRetire(r.id); onDone(); } catch (e) { setErr((e as Error).message); } }}>Yes, withdraw</button><button className="chip" onClick={() => setConfirm(false)}>Cancel</button></>}
      </div>
      {err && <div className="notice" role="alert">{err}</div>}
    </div>
  );
}

function RetireForm({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState<'closed' | 'form' | 'review'>('closed');
  const [reason, setReason] = useState(''), [message, setMessage] = useState(''), [effective, setEffective] = useState('After the current season');
  const [err, setErr] = useState<string>(), [busy, setBusy] = useState(false);
  if (step === 'closed') return <button className="chip" onClick={() => setStep('form')}>Start a retirement request</button>;
  if (step === 'form') return (
    <div>
      <label className="fld">When would you like to step away?
        <select value={effective} onChange={(e) => setEffective(e.target.value)}>
          <option>After the current season</option><option>Before the next draft</option><option>Before the next meeting</option><option>As soon as a replacement is found</option>
        </select>
      </label>
      <label className="fld">Reason <span className="muted">(optional)</span><input type="text" maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} /></label>
      <label className="fld">Message to the officials <span className="muted">(optional)</span><textarea maxLength={2000} rows={4} value={message} onChange={(e) => setMessage(e.target.value)} style={{ width: '100%' }} /></label>
      <div className="chips" style={{ marginTop: 10 }}><button className="chip on" onClick={() => setStep('review')}>Review</button><button className="chip" onClick={() => setStep('closed')}>Cancel</button></div>
    </div>
  );
  return (
    <div className="notice">
      <b>Check before sending</b>
      <ul style={{ margin: '6px 0', paddingLeft: 18, fontSize: 14 }}>
        <li>Timing: {effective}</li>
        <li>Reason: {reason || <span className="muted">none given</span>}</li>
        <li>Message: {message || <span className="muted">none</span>}</li>
      </ul>
      <div style={{ fontSize: 13 }}>League Officials will see this in the Official panel. Nothing about your team changes until a handoff is completed, and you can withdraw it until then.</div>
      <div className="chips" style={{ marginTop: 8 }}>
        <button className="chip on" disabled={busy} onClick={async () => { setBusy(true); setErr(undefined); try { await api.requestRetire(reason, message, effective); onDone(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); } }}>Send to officials</button>
        <button className="chip" onClick={() => setStep('form')}>Edit</button>
      </div>
      {err && <div className="notice" role="alert">{err}</div>}
    </div>
  );
}

/** Official panel tab: review retirement requests. */
export function RetireAdmin() {
  const reqs = useAsync(() => api.retireRequests(), []);
  const [note, setNote] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string>();
  const act = async (id: string, status: string) => { setMsg(undefined); try { await api.reviewRetire(id, status, note[id] ?? ''); reqs.refresh(); setMsg('Saved'); } catch (e) { setMsg((e as Error).message); } };
  const list = reqs.data ?? [];
  return (
    <section className="card pad">
      <h3>Retirement requests</h3>
      <p className="muted" style={{ fontSize: 13, marginTop: 0 }}>Requests never change membership, rosters, picks or history on their own. Acknowledge one to tell the owner you’re handling it, then mark it complete once the replacement owner has taken over in Sleeper and on the site (free the name on the Members tab and give the new owner the league code).</p>
      {msg && <div className="notice info" role="status">{msg}</div>}
      {!list.length ? <div className="empty">No requests.</div> : list.map((r) => (
        <div key={r.id} className="ev" style={{ alignItems: 'flex-start' }}>
          <div style={{ flex: 1 }}>
            <div className="what">{r.member_name} <span className={`tag ${r.status === 'pending' ? 'live' : r.status === 'acknowledged' ? 'tent' : ''}`}> {STATUS[r.status]}</span></div>
            <div className="when">Sent {fmtDate(new Date(r.created_at))}{r.effective ? ` · ${r.effective}` : ''}</div>
            {r.reason && <div style={{ fontSize: 13 }}>Reason: {r.reason}</div>}
            {r.message && <div style={{ fontSize: 13 }}>“{r.message}”</div>}
            {r.review_note && <div className="muted" style={{ fontSize: 12.5 }}>Note: {r.review_note}</div>}
            {(r.status === 'pending' || r.status === 'acknowledged') && (
              <div className="chips" style={{ marginTop: 6 }}>
                <input type="text" aria-label="Note to the owner" placeholder="Note to the owner" value={note[r.id] ?? ''} onChange={(e) => setNote({ ...note, [r.id]: e.target.value })} style={{ flex: '1 1 200px' }} />
                {r.status === 'pending' && <button className="chip" onClick={() => act(r.id, 'acknowledged')}>Acknowledge</button>}
                <button className="chip on" onClick={() => act(r.id, 'completed')}>Mark handoff complete</button>
                <button className="chip" onClick={() => act(r.id, 'declined')}>Decline</button>
              </div>
            )}
          </div>
        </div>
      ))}
    </section>
  );
}
