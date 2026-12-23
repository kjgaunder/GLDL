import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api, backendReady, clientId, db, type Ballot } from '../lib/backend';
import { useAuth, OFFICE } from '../lib/auth';
import { useAsync } from '../lib/hooks';
import { useLeague } from '../lib/context';
import { fmtDate, fmtTime } from '../lib/time';
import { SignInLink, realError } from '../components/ui';
import { PEOPLE } from '../data/league';

export function useUpcomingSeason() {
  const { current } = useLeague();
  const l = current.data?.league;
  if (!l) return '2027';
  return l.status === 'pre_draft' || l.status === 'drafting' ? l.season : String(Number(l.season) + 1);
}

export function NotConnected({ what }: { what: string }) {
  return (
    <div className="notice info">
      <b>{what} needs the league database, which isn’t connected on this copy of the site.</b> Once the Commissioner’s free Supabase project is set up (see the README), this page works for everyone with the link. Nothing here is simulated.
    </div>
  );
}
const Err = ({ e }: { e?: string | Error }) => (e ? <div className="notice" role="alert">{typeof e === 'string' ? e : e.message}</div> : null);
function Busy({ onClick, children, cls = 'chip', disabled }: { onClick: () => Promise<unknown>; children: ReactNode; cls?: string; disabled?: boolean }) {
  const [busy, setBusy] = useState(false);
  return <button className={cls} disabled={busy || disabled} onClick={async () => { setBusy(true); try { await onClick(); } finally { setBusy(false); } }}>{busy ? '…' : children}</button>;
}

// ---------- sign in ----------
/** The sign-in page. `?next=` is where you came from: signing in takes you back there. `inline` is the same form inside
 *  a manager-only page, which opens by itself once you're in. */
export function SignIn({ inline }: { inline?: boolean } = {}) {
  const { session, member, signOut, ready, memberReady, error } = useAuth();
  const [mode, setMode] = useState<'in' | 'join'>('in');
  const [sp] = useSearchParams(); const go = useNavigate();
  const next = sp.get('next'), back = next && /^\/(?!\/|signin)/.test(next) ? next : null;
  const done = !inline && !!back && !!session && !!member;
  useEffect(() => { if (done) go(back!, { replace: true }); }, [done, back, go]);
  if (!backendReady) return <><div className="pagehead"><div><h1>Manager sign-in</h1></div></div><NotConnected what="Signing in" /></>;
  const H = inline ? 'h2' : 'h1';
  return (
    <>
      <div className="pagehead"><div><H>{session && !member && memberReady ? 'Finish joining' : mode === 'join' && !session ? 'Create your account' : 'Manager sign-in'}</H>{!inline && !session && <p className="muted" style={{ margin: '4px 0 0' }}>For the league’s managers: votes, proposals, the annual meeting, weekly picks and your account. You don’t need an account to look around.</p>}</div></div>
      {!ready || (session && !memberReady) ? <div className="empty">…</div> : session && member ? (
        <div className="card pad">
          <h3>{member.display_name}</h3><div className="muted">{member.official_rank ? OFFICE[member.official_rank] : 'Owner'} · {member.email}</div>
          <Err e={error} />
          <div className="chips" style={{ marginTop: 12 }}>
            <Link className="chip" to="/">Home</Link><Link className="chip" to="/account">My account</Link><Link className="chip" to="/draft?tab=keepers">Keepers</Link><Link className="chip" to="/meeting">Annual meeting</Link>
            {member.official_rank && <Link className="chip on" to="/official">Official panel</Link>}
            <button className="chip" onClick={signOut}>Sign out</button>
          </div>
        </div>
      ) : session ? <JoinForm signedIn /> : (
        <>
          <div className="chips" role="tablist" style={{ marginBottom: 10 }}>
            <button role="tab" aria-selected={mode === 'in'} className={`chip ${mode === 'in' ? 'on' : ''}`} onClick={() => setMode('in')}>Sign in</button>
            <button role="tab" aria-selected={mode === 'join'} className={`chip ${mode === 'join' ? 'on' : ''}`} onClick={() => setMode('join')}>First time? Create account</button>
          </div>
          {mode === 'in' ? <SignInForm onJoin={() => setMode('join')} /> : <JoinForm />}
        </>
      )}
    </>
  );
}

function SignInForm({ onJoin }: { onJoin: () => void }) {
  const [email, setEmail] = useState(''), [pw, setPw] = useState('');
  const [err, setErr] = useState<string>(), [busy, setBusy] = useState(false);
  const send = async (e: FormEvent) => {
    e.preventDefault(); setErr(undefined); setBusy(true);
    let error: { message: string } | null;
    try { ({ error } = await (await db()).auth.signInWithPassword({ email: email.trim(), password: pw })); } catch (x) { error = { message: (x as Error).message }; }
    setBusy(false);
    if (error) setErr(/invalid/i.test(error.message) ? 'Email or password doesn’t match. First time here? Create your account instead.' : error.message);
  };
  return (
    <form className="card pad" onSubmit={send}>
      <label className="fld">Email<input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
      <label className="fld">Password<input type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} required /></label>
      <div className="chips" style={{ marginTop: 10 }}><button className="chip on" type="submit" disabled={busy || !email.includes('@') || !pw}>{busy ? 'Signing in…' : 'Sign in'}</button><button type="button" className="linkbtn" onClick={onJoin}>Create an account</button></div>
      <Err e={err} />
      <ForgotPassword initialEmail={email} />
    </form>
  );
}

/** Use a one-time code from a League Official to choose a new password. */
function ForgotPassword({ initialEmail }: { initialEmail: string }) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState(initialEmail), [code, setCode] = useState(''), [pw, setPw] = useState(''), [pw2, setPw2] = useState('');
  const [msg, setMsg] = useState<{ ok?: string; err?: string }>({}), [busy, setBusy] = useState(false);
  if (!open) return <p className="muted" style={{ fontSize: 12.5, marginBottom: 0 }}>Forgot your password? <button type="button" className="linkbtn" onClick={() => { setEmail(initialEmail); setOpen(true); }}>Use a reset code</button>. Ask a League Official for one first.</p>;
  const go = async () => {
    setBusy(true); setMsg({});
    try {
      const ok = await api.redeemReset(email.trim(), code.trim(), pw);
      if (!ok) throw new Error('That email or code isn’t right.');
      setMsg({ ok: 'Password changed. Sign in with your new password above.' }); setCode(''); setPw(''); setPw2('');
    } catch (e) { setMsg({ err: (e as Error).message }); } finally { setBusy(false); }
  };
  return (
    <div className="notice info" style={{ marginTop: 12 }}>
      <b>Reset your password</b>
      <label className="fld">Email<input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
      <label className="fld">Reset code from an official<input type="text" autoComplete="one-time-code" autoCapitalize="characters" value={code} onChange={(e) => setCode(e.target.value)} /></label>
      <label className="fld">New password <span className="muted">(8+ characters)</span><input type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} /></label>
      <label className="fld">Type it again<input type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} />{pw2 && pw !== pw2 && <span className="bad" style={{ fontSize: 12 }}>Passwords don’t match</span>}</label>
      <div className="chips" style={{ marginTop: 8 }}><button type="button" className="chip on" disabled={busy || !email.includes('@') || code.trim().length < 6 || pw.length < 8 || pw !== pw2} onClick={go}>{busy ? 'Saving…' : 'Set new password'}</button><button type="button" className="chip" onClick={() => setOpen(false)}>Cancel</button></div>
      {msg.ok && <div className="notice info" role="status" style={{ marginTop: 6 }}>{msg.ok}</div>}
      {msg.err && <div className="notice" role="alert" style={{ marginTop: 6 }}>{msg.err}</div>}
    </div>
  );
}

/** Create an account (email + your own password), then enter the league code and pick your name. */
function JoinForm({ signedIn }: { signedIn?: boolean }) {
  const { reload, signOut, session } = useAuth();
  const spots = useAsync(() => api.openSpots(), []);
  // If the list can't load, still offer every owner; the server checks the name when joining.
  const names = spots.data ?? PEOPLE.filter((p) => !p.former).map((p) => ({ person_id: p.id, display_name: p.name, team_id: '' })).sort((a, b) => a.display_name.localeCompare(b.display_name));
  const [email, setEmail] = useState(''), [pw, setPw] = useState(''), [pw2, setPw2] = useState('');
  const [code, setCode] = useState(''), [person, setPerson] = useState('');
  const [err, setErr] = useState<string>(), [busy, setBusy] = useState(false);
  const ok = (signedIn || (email.includes('@') && pw.length >= 8 && pw === pw2)) && code.trim().length >= 6 && !!person;
  const send = async (e: FormEvent) => {
    e.preventDefault(); setErr(undefined); setBusy(true);
    try {
      if (!signedIn) {
        const { data, error } = await (await db()).auth.signUp({ email: email.trim(), password: pw });
        if (error) throw new Error(/registered|exists/i.test(error.message) ? 'That email already has an account. Sign in instead.' : error.message);
        if (!data.session) throw new Error('Your account was made, but Supabase is asking for email confirmation. A League Official needs to turn off “Confirm email” in Supabase → Authentication.');
      }
      const m = await api.claim(code.trim(), person);
      if (!m || !(m as { id?: string }).id) throw new Error('That league code isn’t right. Check the message from your Commissioner.');
      reload();
    } catch (x) { setErr((x as Error).message); spots.refresh(); } finally { setBusy(false); }
  };
  return (
    <form className="card pad" onSubmit={send}>
      {signedIn ? <p style={{ marginTop: 0 }}>Signed in as <b>{session?.user.email}</b>. Enter the league code and pick your name to finish.</p>
        : <p style={{ marginTop: 0 }}>For the league’s owners. Use any email and make up your own password. You’ll need the league code from the Commissioner.</p>}
      {!signedIn && <>
        <label className="fld">Email<input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
        <label className="fld">Make a password <span className="muted">(8+ characters)</span><input type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} required minLength={8} /></label>
        <label className="fld">Type it again<input type="password" autoComplete="new-password" value={pw2} onChange={(e) => setPw2(e.target.value)} required />{pw2 && pw !== pw2 && <span className="bad" style={{ fontSize: 12 }}>Passwords don’t match</span>}</label>
      </>}
      <label className="fld">League code<input type="text" autoComplete="off" autoCapitalize="none" value={code} onChange={(e) => setCode(e.target.value)} required /></label>
      <label className="fld">Who are you?
        <select value={person} onChange={(e) => setPerson(e.target.value)} required>
          <option value="">Pick your name…</option>
          {names.map((p) => <option key={p.person_id} value={p.person_id}>{p.display_name}</option>)}
        </select>
        {spots.error && <span className="muted" style={{ fontSize: 12 }}>Couldn’t check which names are taken ({spots.error.message}). Pick yours anyway.</span>}
        {spots.data && !spots.data.length && <span className="muted" style={{ fontSize: 12 }}>Every owner already has an account. Ask a League Official if yours was claimed by mistake.</span>}
      </label>
      <div className="chips" style={{ marginTop: 10 }}><button className="chip on" type="submit" disabled={busy || !ok}>{busy ? 'Joining…' : signedIn ? 'Finish joining' : 'Create account'}</button>{signedIn && <button type="button" className="chip" onClick={signOut}>Use a different account</button>}</div>
      <Err e={err} />
    </form>
  );
}

// ---------- proposals ----------
/** The rule-change process (A4) in five steps, with the current one highlighted. */
export function ProcessStrip({ step }: { step: number }) {
  // each step opens its part of the Annual meeting page
  const steps: [string, string, string?][] = [['Suggest', 'Managers send proposals by Aug 1', '/meeting?tab=proposals'], ['Posted', 'Rule proposals go to the group chat Aug 4', '/meeting?tab=proposals'], ['Presented', 'Each one is discussed at the meeting', '/meeting?tab=meeting'], ['Vote', 'One vote per team; 6 of 10 passes', '/meeting?tab=votes'], ['Result', 'Passed rules apply next season', '/meeting?tab=votes']];
  return (
    <ol className="proc" aria-label="How a rule change works">
      {steps.map(([t, d, to], i) => (
        <li key={t} className={i + 1 < step ? 'done' : i + 1 === step ? 'now' : ''}>
          <Link to={to ?? '#'}><b>{i + 1 < step ? '✓' : i + 1}</b><span><strong>{t}</strong><em>{d}</em></span></Link>
        </li>
      ))}
    </ol>
  );
}

export function Proposals() {
  const season = useUpcomingSeason();
  const { member } = useAuth();
  const list = useAsync(() => (backendReady ? api.proposals(season) : Promise.resolve([])), [season, member?.id]);
  const win = useAsync(() => (backendReady ? api.windows() : Promise.resolve([])), []);
  const w = win.data?.find((x) => x.season === season);
  const closed = w ? new Date() > new Date(w.deadline) : false;
  const rules = (list.data ?? []).filter((p) => p.kind === 'rule' && p.source === 'official');
  const pub = (list.data ?? []).filter((p) => p.source === 'public');
  const mine = (list.data ?? []).filter((p) => p.mine);
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow">A4 · {season} meeting</div><h1>Proposals</h1></div></div>
      <ProcessStrip step={closed ? 2 : 1} />
      <p className="small" style={{ marginTop: 0 }}><b>What you can do here:</b> managers send official rule proposals (any number) and one punishment idea. Anyone can also send an unofficial suggestion. Voting happens under <Link to="/meeting?tab=votes">Votes & results</Link>.</p>
      {!backendReady && <NotConnected what="Proposals" />}
      {w && <div className="status" style={{ marginBottom: 10 }}>Deadline {fmtDate(new Date(w.deadline), { weekday: 'short', month: 'short', day: 'numeric' })} at {fmtTime(new Date(w.deadline))} ET{w.tentative ? ' (tentative)' : ''} · posted {fmtDate(new Date(w.posted_at), { month: 'short', day: 'numeric' })} · {closed ? 'closed' : 'open'}</div>}
      <div className="grid g2">
        <div>
          <section>
            <div className="sechead"><h2>Rule proposals</h2><span className="eyebrow">From managers</span></div>
            {rules.length ? rules.map((p) => <div key={p.id} className="card pad" style={{ marginBottom: 8 }}><div className="what">{p.title}</div>{p.body && <p style={{ margin: '6px 0', fontSize: 14 }}>{p.body}</p>}<div className="muted" style={{ fontSize: 12.5 }}>{p.author}{p.mine ? ' · yours' : ''}</div></div>) : <div className="card empty">{backendReady ? `Rule proposals appear here once posted${w ? ` on ${fmtDate(new Date(w.posted_at), { month: 'short', day: 'numeric' })}` : ''}.` : 'None to show.'}</div>}
          </section>
          <section>
            <div className="sechead"><h2>Public suggestions</h2><span className="tag tent"> unverified</span></div>
            <p className="muted" style={{ fontSize: 13, marginTop: 0 }}>Anyone can suggest a rule change or punishment idea. Suggestions are moderated before they appear and never become ballot items on their own; only managers submit official proposals.</p>
            {pub.map((p) => <div key={p.id} className="card pad" style={{ marginBottom: 8 }}><div className="what">{p.title} <span className="tag"> {p.kind}</span><span className="tag tent"> unverified</span></div>{p.body && <p style={{ margin: '6px 0', fontSize: 14 }}>{p.body}</p>}<div className="muted" style={{ fontSize: 12.5 }}>{p.author}</div></div>)}
          </section>
        </div>
        <aside className="grid" style={{ alignContent: 'start' }}>
          {member && <ManagerForm season={season} closed={closed} onDone={() => list.refresh()} hasPunishment={mine.some((p) => p.kind === 'punishment')} />}
          {member && mine.length > 0 && (
            <section className="card pad"><h3>Your submissions</h3>{mine.map((p) => <div key={p.id} className="ev"><div><div className="what">{p.title}</div><div className="muted" style={{ fontSize: 12.5 }}>{p.kind === 'punishment' ? 'Punishment · hidden from other owners until the meeting reveal' : 'Rule'}</div></div>{!closed && <Busy onClick={() => api.withdrawProposal(p.id).then(() => list.refresh())}>Withdraw</Busy>}</div>)}</section>
          )}
          {backendReady && <PublicForm season={season} />}
          {!member && backendReady && <div className="card pad" style={{ fontSize: 14 }}>Managers: <Link to="/signin">sign in</Link> to send official proposals (any number of rule proposals, one punishment).</div>}
        </aside>
      </div>
      <Err e={realError(list)} />
    </>
  );
}

function ManagerForm({ season, closed, onDone, hasPunishment }: { season: string; closed: boolean; onDone: () => void; hasPunishment: boolean }) {
  const [kind, setKind] = useState<'rule' | 'punishment'>('rule');
  const [title, setTitle] = useState(''); const [body, setBody] = useState('');
  const [err, setErr] = useState<string>(); const [ok, setOk] = useState<string>();
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErr(undefined); setOk(undefined);
    try { await api.submitProposal(season, kind, title, body); setTitle(''); setBody(''); setOk(kind === 'punishment' ? 'Punishment proposal sent. Only officials and you can see it until the meeting reveal.' : 'Rule proposal sent.'); onDone(); }
    catch (x) { setErr((x as Error).message); }
  };
  return (
    <form className="card pad" onSubmit={submit}>
      <h3>Official manager submission</h3>
      {closed ? <div className="muted" style={{ fontSize: 14 }}>The deadline has passed. Late submissions are excluded (A4).</div> : (
        <>
          <div className="chips" role="radiogroup" aria-label="Kind" style={{ margin: '8px 0' }}>
            <button type="button" role="radio" aria-checked={kind === 'rule'} className={`chip ${kind === 'rule' ? 'on' : ''}`} onClick={() => setKind('rule')}>Rule</button>
            <button type="button" role="radio" aria-checked={kind === 'punishment'} className={`chip ${kind === 'punishment' ? 'on' : ''}`} onClick={() => setKind('punishment')} disabled={hasPunishment}>Punishment{hasPunishment ? ' (sent)' : ''}</button>
          </div>
          <input id="pt" type="text" aria-label="Title" placeholder="Title" value={title} onChange={(e) => setTitle(e.target.value)} style={{ width: '100%' }} maxLength={140} />
          <textarea id="pb" aria-label="Details" placeholder="Details (optional)" value={body} onChange={(e) => setBody(e.target.value)} rows={4} style={{ width: '100%', marginTop: 8, font: 'inherit', padding: 8, borderRadius: 6, border: '1px solid var(--line)' }} maxLength={4000} />
          <button className="chip on" type="submit" disabled={title.trim().length < 3} style={{ marginTop: 8 }}>Send to the Commissioner</button>
          {kind === 'punishment' && <p className="muted" style={{ fontSize: 12.5 }}>One per manager. Previously used punishments can’t repeat (B3).</p>}
        </>
      )}
      {ok && <div className="notice info" style={{ marginTop: 8 }}>{ok}</div>}
      <Err e={err} />
    </form>
  );
}

function PublicForm({ season }: { season: string }) {
  const started = useMemo(() => Date.now(), []);
  const [kind, setKind] = useState('rule'); const [title, setTitle] = useState(''); const [body, setBody] = useState(''); const [name, setName] = useState(''); const [hp, setHp] = useState('');
  const [err, setErr] = useState<string>(); const [ok, setOk] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setErr(undefined);
    try { await api.submitPublic(season, kind, title, body, name, hp, Date.now() - started, clientId()); setOk(true); setTitle(''); setBody(''); }
    catch (x) { setErr((x as Error).message); }
  };
  return (
    <form className="card pad" onSubmit={submit}>
      <h3>Suggest something</h3>
      <p className="muted" style={{ fontSize: 13, marginTop: 4 }}>No account needed. Shown as unverified after a League Official approves it.</p>
      <select aria-label="Kind" value={kind} onChange={(e) => setKind(e.target.value)}><option value="rule">Rule idea</option><option value="punishment">Punishment idea</option></select>
      <input type="text" aria-label="Suggestion" placeholder="Your suggestion" value={title} onChange={(e) => setTitle(e.target.value)} style={{ width: '100%', marginTop: 8 }} maxLength={140} />
      <textarea aria-label="Details" placeholder="Details (optional)" value={body} onChange={(e) => setBody(e.target.value)} rows={3} style={{ width: '100%', marginTop: 8, font: 'inherit', padding: 8, borderRadius: 6, border: '1px solid var(--line)' }} maxLength={2000} />
      <input type="text" aria-label="Your name (optional)" placeholder="Your name (optional)" value={name} onChange={(e) => setName(e.target.value)} style={{ width: '100%', marginTop: 8 }} maxLength={60} />
      <div aria-hidden="true" style={{ position: 'absolute', left: -9999 }}><label>Leave empty<input tabIndex={-1} autoComplete="off" value={hp} onChange={(e) => setHp(e.target.value)} /></label></div>
      <button className="chip on" type="submit" disabled={title.trim().length < 3} style={{ marginTop: 8 }}>Send suggestion</button>
      {ok && <div className="notice info" style={{ marginTop: 8 }}>Thanks. It will appear once approved.</div>}
      <Err e={err} />
    </form>
  );
}

// ---------- voting ----------
export function Vote() {
  const season = useUpcomingSeason();
  const { member } = useAuth();
  const b = useAsync(() => (backendReady ? api.ballots(season) : Promise.resolve([] as Ballot[])), [season, member?.id], { visibleMs: 10000 });
  const [err, setErr] = useState<string>();
  const open = (b.data ?? []).filter((x) => x.status === 'open' || x.status === 'advance');
  const closed = (b.data ?? []).filter((x) => x.status === 'closed');
  const cast = async (id: string, c: 'a' | 'b') => { setErr(undefined); try { await api.vote(id, c); b.refresh(); } catch (x) { setErr((x as Error).message); } };
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow">A4 · one vote per team</div><h1>Votes</h1></div></div>
      <ProcessStrip step={open.length ? 4 : closed.length ? 5 : 3} />
      <p className="small" style={{ marginTop: 0 }}><b>What you can do here:</b> vote on open ballots (one per team, totals hidden until it closes) and see every result. Want to suggest a change? Use <Link to="/meeting?tab=proposals">Proposals</Link>.</p>
      {!backendReady ? <NotConnected what="Voting" /> : !member && <div className="notice info">Voting is for managers. <SignInLink />. Results below are public once a vote closes.</div>}
      <Err e={err} />
      {member && (
        <section>
          <div className="sechead"><h2>Open now</h2><span className="eyebrow">{member.team_id === 'curtis-josiah' ? 'Shared team: one ballot for Curtis and Josiah' : 'Your team’s ballot'}</span></div>
          {open.length ? open.map((x) => (
            <div key={x.id} className="card pad" style={{ marginBottom: 10 }}>
              <div className="what">{x.title}{x.status === 'advance' && <span className="tag tent"> advance voting</span>}</div>
              {x.description && <p style={{ fontSize: 14, margin: '6px 0' }}>{x.description}</p>}
              {x.text_vote ? <div className="muted" style={{ fontSize: 13 }}>An official records this vote.</div>
                : x.my_team_voted ? <div className="notice info" style={{ marginTop: 6 }}>Your team has voted. Totals stay hidden until the vote closes.</div>
                : <div className="chips" style={{ marginTop: 8 }}><Busy cls="chip on" onClick={() => cast(x.id, 'a')}>{x.option_a}</Busy><Busy cls="chip" onClick={() => cast(x.id, 'b')}>{x.option_b}</Busy></div>}
              <div className="status" style={{ marginTop: 6 }}>{x.teams_voted} of 10 teams have voted</div>
            </div>
          )) : <div className="card empty">No votes are open.</div>}
        </section>
      )}
      <section>
        <div className="sechead"><h2>Results</h2></div>
        {closed.length ? closed.map((x) => <ResultCard key={x.id} b={x} />) : <div className="card empty">No closed votes yet.</div>}
      </section>
      <details className="card pad" style={{ marginTop: 12 }}>
        <summary style={{ cursor: 'pointer', fontWeight: 700 }}>How ballot privacy works</summary>
        <ul style={{ fontSize: 14, paddingLeft: 18 }}>
          <li>Who voted and what they chose are stored in separate tables with no shared team, member or timestamp. Officials can see which teams have voted, never their choices.</li>
          <li>Totals are hidden until an official closes the vote; then only the aggregate is shown.</li>
          <li>A rule passes with six of ten Pass votes. A 5–5 tie between two options is settled by a coin flip drawn on the server and recorded with the result.</li>
          <li>Limits: someone with full database administrator access could, in principle, infer order from storage internals or logs. Votes handed to an official in person and recorded by them are known to that official.</li>
        </ul>
      </details>
    </>
  );
}

export function ResultCard({ b }: { b: Ballot }) {
  const r = b.result!;
  const verdict = b.kind === 'pass_fail' ? (r.outcome === 'passed' ? 'Passed' : 'Failed') : r.outcome === 'a' ? b.option_a : r.outcome === 'b' ? b.option_b : 'No option reached six votes';
  return (
    <div className="card pad" style={{ marginBottom: 8 }}>
      <div className="what">{b.title}</div>
      <div style={{ display: 'flex', gap: 14, alignItems: 'baseline', flexWrap: 'wrap', marginTop: 4 }}>
        <b style={{ fontFamily: 'var(--head)', fontSize: 24, color: r.outcome === 'failed' || r.outcome === 'no_decision' ? 'var(--red-ink)' : 'var(--ok-ink)' }}>{verdict}</b>
        <span className="mono">{b.option_a} {r.a} · {b.option_b} {r.b}</span>
        {r.coin_flip && <span className="tag tent"> 5–5: coin flip</span>}
      </div>
    </div>
  );
}
