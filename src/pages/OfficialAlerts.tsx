// Official panel → Phone alerts: the one-time setup that lets the league send alerts to owners' phones, and a look
// at how they're going. The private alert key is made here in this browser and goes only into Supabase's secrets;
// the site keeps just the public half.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, type PushOverview } from '../lib/backend';
import { useAuth } from '../lib/auth';
import { relTime } from '../lib/time';
import senderCode from '../../supabase/functions/gldl-push/index.ts?raw';

const b64u = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const KIND: Record<string, string> = { announcement: 'Announcement', matchup: 'Lead change', picks: 'Picks reminder', test: 'Test' };

function Copy({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return <button type="button" className="chip" onClick={() => { void navigator.clipboard?.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 1800); }, () => prompt('Copy this:', text)); }}>{done ? 'Copied' : label}</button>;
}
const Secret = ({ name, value }: { name: string; value: string }) => <div className="al-secret"><code className="al-name">{name}</code><code className="al-val">{value}</code><Copy text={value} /></div>;

export default function OfficialAlerts() {
  const { member } = useAuth();
  const [keys, setKeys] = useState<{ publicKey: string; privateKey: string; shared: string } | null>(null);
  const [existing, setExisting] = useState<string | null | undefined>(undefined);
  const [subject, setSubject] = useState(`mailto:${member?.email ?? ''}`);
  const [url, setUrl] = useState(`${String(import.meta.env.VITE_SUPABASE_URL ?? 'https://YOUR-PROJECT.supabase.co').trim().replace(/\/+$/, '')}/functions/v1/gldl-push`);
  const [shared, setShared] = useState('');
  const [ov, setOv] = useState<PushOverview | null>(null);
  const [msg, setMsg] = useState<{ ok?: string; err?: string }>({});
  const [busy, setBusy] = useState(false);
  const loadOv = () => { api.pushOverview().then(setOv, (e: Error) => setMsg({ err: /does not exist|schema cache/i.test(e.message) ? 'Run the database update (update 8) in Supabase first.' : e.message })); };
  useEffect(() => { api.settings().then((s) => setExisting((s.find((x) => x.key === 'push_public_key')?.value as string | undefined) ?? null), () => setExisting(null)); loadOv(); }, []);
  const run = async (p: () => Promise<string>) => { setBusy(true); setMsg({}); try { setMsg({ ok: await p() }); loadOv(); } catch (e) { setMsg({ err: (e as Error).message }); } setBusy(false); };
  const make = () => run(async () => {
    if (existing && !confirm('New keys turn off alerts on every device that has them on, and owners would need to turn them on again. Make new keys?')) return 'Kept the current keys.';
    const kp = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    const publicKey = b64u(await crypto.subtle.exportKey('raw', kp.publicKey));
    const privateKey = (await crypto.subtle.exportKey('jwk', kp.privateKey)).d!;
    const sharedKey = b64u(crypto.getRandomValues(new Uint8Array(24)));
    await api.setSetting('push_public_key', publicKey);
    setKeys({ publicKey, privateKey, shared: sharedKey }); setShared(sharedKey); setExisting(publicKey);
    return 'New keys made. The public key is saved for the site; copy the rest into Supabase now (step 2), because the private key isn’t kept anywhere else.';
  });
  return (
    <>
      <section className="card pad" style={{ marginBottom: 12 }}>
        <h3>Phone alerts</h3>
        <p style={{ fontSize: 14, marginTop: 0 }}>Owners choose their own alerts on <Link to="/app">Phone app and alerts</Link>: lead changes in their GLDL LIVE matchup, the weekly picks reminder and league announcements. The league sends them through a small sender in Supabase (free), set up once in four steps.</p>
        {ov && <div className="al-ov"><span><b>{ov.devices}</b> device{ov.devices === 1 ? '' : 's'}</span><span><b>{ov.owners}</b> owner{ov.owners === 1 ? '' : 's'}</span><span>Sender: <b>{ov.sender_url ? 'connected' : 'not connected'}</b></span>{ov.waiting > 0 && <span><b>{ov.waiting}</b> waiting</span>}</div>}
        {msg.ok && <div className="notice info" role="status">{msg.ok}</div>}
        {msg.err && <div className="notice" role="status">{msg.err}</div>}
      </section>
      <section className="card pad al-step" style={{ marginBottom: 12 }}>
        <h3>1. Make the alert keys</h3>
        <p className="small">{existing ? 'The league already has alert keys. Make new ones only if the private key was lost or shared.' : 'This makes the league’s pair of alert keys in this browser. The site keeps the public half; the private half goes only into Supabase.'}</p>
        <label className="small">Contact for the push services <input value={subject} onChange={(e) => setSubject(e.target.value)} style={{ width: '100%' }} /></label>
        <div className="chips" style={{ marginTop: 8 }}><button className="chip on" disabled={busy || !/^mailto:.+@.+/.test(subject)} onClick={() => void make()}>{existing ? 'Make new keys' : 'Make the keys'}</button></div>
      </section>
      <section className="card pad al-step" style={{ marginBottom: 12 }}>
        <h3>2. Add the sender in Supabase</h3>
        <ol className="al-list">
          <li>In Supabase, open <b>Edge Functions</b> and choose <b>Deploy a new function</b> → <b>Via Editor</b>.</li>
          <li>Name it <code>gldl-push</code>, delete the sample code, paste the sender code, and choose <b>Deploy function</b>. <Copy text={senderCode} label="Copy the sender code" /></li>
          <li>On the function’s <b>Details</b> tab, turn off <b>JWT verification</b> (“Verify JWT”) and save. The database calls it with its own key instead.</li>
          <li>Open <b>Edge Functions → Secrets</b> and add these four:</li>
        </ol>
        {keys ? <div className="al-secrets">
          <Secret name="VAPID_PUBLIC_KEY" value={keys.publicKey} />
          <Secret name="VAPID_PRIVATE_KEY" value={keys.privateKey} />
          <Secret name="VAPID_SUBJECT" value={subject} />
          <Secret name="GLDL_PUSH_KEY" value={keys.shared} />
        </div> : <p className="muted small">The values show here right after you make the keys in step 1. (If you left this page since then, make new keys and use those.)</p>}
      </section>
      <section className="card pad al-step" style={{ marginBottom: 12 }}>
        <h3>3. Connect the database to the sender</h3>
        <label className="small">Sender address <input value={url} onChange={(e) => setUrl(e.target.value.trim())} style={{ width: '100%' }} /></label>
        <label className="small">GLDL_PUSH_KEY (the same value as in step 2) <input value={shared} onChange={(e) => setShared(e.target.value.trim())} style={{ width: '100%' }} /></label>
        <div className="chips" style={{ marginTop: 8 }}><button className="chip on" disabled={busy || shared.length < 24} onClick={() => void run(async () => { await api.setPushTarget(url, shared); return 'Connected. Now turn alerts on for your own phone and send a test (step 4).'; })}>Connect</button></div>
      </section>
      <section className="card pad al-step" style={{ marginBottom: 12 }}>
        <h3>4. Try it</h3>
        <p className="small" style={{ marginBottom: 0 }}>On your phone, open <Link to="/app">Phone app and alerts</Link> (on iPhone, from the GLDL icon on your Home Screen), turn alerts on and send a test. If nothing arrives, check the function’s <b>Logs</b> in Supabase.</p>
      </section>
      {ov && ov.recent.length > 0 && <section className="card pad" style={{ marginBottom: 12 }}>
        <h3>Recent alerts</h3>
        <table className="tbl"><thead><tr><th>When</th><th>Kind</th><th>Alert</th><th>Result</th></tr></thead>
          <tbody>{ov.recent.map((r, i) => <tr key={i}><td>{relTime(new Date(), new Date(r.created_at))}</td><td>{KIND[r.kind] ?? r.kind}</td><td>{r.title}</td><td>{r.result ? `${r.result.sent} delivered${r.result.failed ? `, ${r.result.failed} failed` : ''}` : r.sent_at ? 'Sending…' : 'Waiting for the sender'}</td></tr>)}</tbody></table>
      </section>}
    </>
  );
}
