// Phone app and alerts (Dec 2026): put GLDL on a home screen like an app, and choose which alerts this device gets.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, backendReady, type PushPrefs, type PushStatus } from '../lib/backend';
import { useAuth } from '../lib/auth';
import { useLeague } from '../lib/context';
import { currentSubscription, isIOS, isStandalone, pushSupported, subscribe, useInstall } from '../lib/pwa';
import { relTime } from '../lib/time';
import { isFixtureMode } from '../lib/fixtures';

export default function AppPage() {
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow">You and the site</div><h1>Phone app and alerts</h1></div></div>
      <p className="purpose">Put GLDL on your home screen so it opens like an app, and choose which alerts this phone or computer gets.</p>
      <Install />
      <Alerts />
      <section className="card pad" style={{ marginTop: 12 }}>
        <h3>While GLDL LIVE is open</h3>
        <p style={{ fontSize: 14, margin: 0 }}>GLDL LIVE can also alert you about touchdowns, big plays and red-zone trips by your starters while the page is open. Turn those on in <Link to="/live?tab=mine">GLDL LIVE → My matchup</Link>.</p>
      </section>
    </>
  );
}

function Install() {
  const { standalone, installedNow, ios, canPrompt, install } = useInstall();
  return (
    <section className="card pad app-card">
      <img src={`${import.meta.env.BASE_URL}icons/icon-192.png`} alt="" width={64} height={64} className="app-icon" />
      <div>
        <h3>The GLDL app</h3>
        {standalone || installedNow ? <p className="app-ok">You’re using the installed app on this device.</p>
          : canPrompt ? <><p>Install GLDL on this device. It opens from your home screen in its own window, without the browser bars.</p><button className="chip on" onClick={() => void install()}>Install the GLDL app</button></>
          : ios ? <ol className="app-steps"><li>Open this page in <b>Safari</b>.</li><li>Tap the <b>Share</b> button (the square with an arrow).</li><li>Choose <b>Add to Home Screen</b>, then <b>Add</b>.</li></ol>
          : <p>In Chrome or Edge, use the install button in the address bar or the menu’s <b>Install GLDL</b>. On Android, open the menu and choose <b>Add to Home screen</b> or <b>Install app</b>.</p>}
        <p className="muted small" style={{ marginBottom: 0 }}>It’s the same site: nothing to download from an app store, and updates arrive on their own.</p>
      </div>
    </section>
  );
}

// Weekly picks are optional, so nobody is reminded about them: that alert is always saved as off (Kyle, Dec 23 2026).
const DEFAULT: PushPrefs = { announcements: true, matchup: true, picks: false };
const LABELS: [keyof PushPrefs, string, string][] = [
  ['matchup', 'Lead changes in my matchup', 'During GLDL LIVE, when you take or lose the lead (and if a stat correction flips a game).'],
  ['announcements', 'League announcements', 'When the League Officials post one.'],
];

function Alerts() {
  const { member } = useAuth();
  const { current } = useLeague();
  const [key, setKey] = useState<string | null | undefined>(undefined);
  const [endpoint, setEndpoint] = useState<string | null | undefined>(undefined);
  const [status, setStatus] = useState<PushStatus | null>(null);
  const [prefs, setPrefs] = useState<PushPrefs>(DEFAULT);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok?: string; err?: string }>({});
  const supported = pushSupported();
  const team = member && current.data ? current.data.teams.find((t) => t.people.includes(member.person_id as never)) : undefined;
  const leagueId = current.data?.leagueId ?? null;
  useEffect(() => {
    if (!backendReady || !member) return;
    api.settings().then((s) => setKey((s.find((x) => x.key === 'push_public_key')?.value as string | undefined) ?? null), () => setKey(null));
    void currentSubscription().then((sub) => setEndpoint(sub?.endpoint ?? null));
  }, [member?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!endpoint) { setStatus(null); return; }
    api.pushStatus(endpoint).then((s) => { setStatus(s); if (s) setPrefs({ ...s.prefs, picks: false }); }, () => setStatus(null));
  }, [endpoint]);
  const on = !!endpoint && !!status;
  const run = async (p: () => Promise<void>, ok?: string) => { setBusy(true); setMsg({}); try { await p(); if (ok) setMsg({ ok }); } catch (e) { setMsg({ err: (e as Error).message }); } setBusy(false); };
  const turnOn = () => run(async () => {
    const s = await subscribe(key!);
    await api.savePush(s.endpoint, s.p256dh, s.auth, prefs, leagueId, team?.rosterId ?? null);
    setEndpoint(s.endpoint); setStatus(await api.pushStatus(s.endpoint));
  }, 'Alerts are on for this device.');
  const savePrefs = (next: PushPrefs) => { setPrefs(next); if (!on) return; void run(async () => { const s = await subscribe(key!); await api.savePush(s.endpoint, s.p256dh, s.auth, next, leagueId, team?.rosterId ?? null); }); };
  // a device that signed up while the picks reminder existed: switch just that one off
  useEffect(() => { if (status?.prefs.picks && key && Notification.permission === 'granted') savePrefs({ ...status.prefs, picks: false }); }, [status, key]); // eslint-disable-line react-hooks/exhaustive-deps
  const turnOff = () => run(async () => { const sub = await currentSubscription(); if (sub) { await api.removePush(sub.endpoint).catch(() => {}); await sub.unsubscribe(); } setEndpoint(null); setStatus(null); }, 'Alerts are off for this device.');

  let body: React.ReactNode;
  if (isFixtureMode()) body = <p>Alerts work on the league site, not in this preview.</p>;
  else if (!backendReady) body = <p>Alerts need the league database, which isn’t connected here.</p>;
  else if (!supported) body = <p>{isIOS() ? 'On iPhone and iPad, alerts work in the installed app. Add GLDL to your Home Screen (above), open it from there, and come back to this page.' : 'This browser can’t get alerts. Chrome, Edge, Firefox and Safari can.'}</p>;
  else if (isIOS() && !isStandalone()) body = <p>On iPhone and iPad, alerts work in the installed app. Add GLDL to your Home Screen (above), open it from there, and come back to this page.</p>;
  else if (!member) body = <p><Link to="/signin">Sign in</Link> to turn on alerts. Each owner chooses alerts for their own devices.</p>;
  else if (key === undefined || endpoint === undefined) body = <p className="muted">Checking this device…</p>;
  else if (!key) body = <p>Alerts aren’t set up for the league yet. A League Official sets them up once in the Official panel → Phone alerts.</p>;
  else body = <>
    {Notification.permission === 'denied' && <div className="notice">Notifications are blocked for this site. Allow them in your browser’s site settings, then turn alerts on.</div>}
    <fieldset className="app-prefs" disabled={busy}>
      <legend className="sr-only">Which alerts</legend>
      {LABELS.map(([k, l, d]) => <label key={k}><input type="checkbox" checked={prefs[k]} onChange={(e) => savePrefs({ ...prefs, [k]: e.target.checked })} /> <span><b>{l}</b><small>{d}</small></span></label>)}
    </fieldset>
    {!team && <p className="muted small">Lead-change alerts follow your team in the current season; your account isn’t matched to a {current.data?.season ?? ''} team yet.</p>}
    <div className="chips" style={{ marginTop: 10 }}>
      {on ? <>
        <button className="chip on" disabled={busy} onClick={() => void run(() => api.pushTest(), 'Test sent. It should arrive in a few seconds.')}>Send a test alert</button>
        <button className="chip" disabled={busy} onClick={() => void turnOff()}>Turn off on this device</button>
      </> : <button className="chip on" disabled={busy} onClick={() => void turnOn()}>{busy ? 'Turning on…' : 'Turn on alerts for this device'}</button>}
    </div>
    {on && status && <p className="muted small" style={{ marginBottom: 0 }}>{status.last_ok_at ? `Last alert delivered ${relTime(new Date(), new Date(status.last_ok_at))}.` : 'No alerts delivered to this device yet.'}{!status.sender && ' The league’s alert sender isn’t connected yet, so alerts wait until an official finishes setup.'}</p>}
  </>;
  return (
    <section className="card pad" style={{ marginTop: 12 }}>
      <h3>Alerts on this device</h3>
      {body}
      {msg.ok && <div className="notice info" role="status" style={{ marginTop: 8 }}>{msg.ok}</div>}
      {msg.err && <div className="notice" role="status" style={{ marginTop: 8 }}>{msg.err}</div>}
    </section>
  );
}
