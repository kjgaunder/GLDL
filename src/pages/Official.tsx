import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { api, backendReady, teamIdFor, type CalendarOverride } from '../lib/backend';
import { useAuth, OFFICE } from '../lib/auth';
import { useAsync } from '../lib/hooks';
import { useLeague } from '../lib/context';
import { EVENTS } from '../data/calendar';
import { OFFICIALS, personById } from '../data/league';
import { NotConnected, useUpcomingSeason } from './Owners';
import { useDraftData } from './Draft';
import { generateDivisional, mulberry32, teamBreakdown, validateDivisional, type Schedule } from '../lib/schedule';
import { standings } from '../lib/model';
import { teamLabelById } from '../lib/draftCenter';
import { fmtDate, fmtTime } from '../lib/time';
import { realError } from '../components/ui';

const TABS = ['Dates', 'Proposals & votes', 'Schedule', 'Lottery', 'Members', 'Settings'] as const;

function useAct() {
  const [msg, setMsg] = useState<{ ok?: string; err?: string }>({});
  const run = async (p: () => Promise<unknown>, ok: string, after?: () => void) => {
    setMsg({});
    try { await p(); setMsg({ ok }); after?.(); } catch (e) { setMsg({ err: (e as Error).message }); }
  };
  const view = (msg.ok || msg.err) ? <div className={`notice ${msg.ok ? 'info' : ''}`} role="status" style={{ margin: '8px 0' }}>{msg.ok ?? msg.err}</div> : null;
  return { run, view };
}
function Confirm({ label, warn, onYes, word }: { label: string; warn: string; onYes: () => void; word?: string }) {
  const [open, setOpen] = useState(false); const [typed, setTyped] = useState('');
  if (!open) return <button className="chip on" onClick={() => setOpen(true)}>{label}</button>;
  return (
    <div className="notice" style={{ marginTop: 6 }}>
      <div>{warn}</div>
      {word && <input type="text" aria-label={`Type ${word} to confirm`} placeholder={`Type ${word}`} value={typed} onChange={(e) => setTyped(e.target.value)} style={{ marginTop: 6 }} />}
      <div className="chips" style={{ marginTop: 6 }}><button className="chip on" disabled={!!word && typed !== word} onClick={() => { setOpen(false); setTyped(''); onYes(); }}>Confirm</button><button className="chip" onClick={() => setOpen(false)}>Cancel</button></div>
    </div>
  );
}
const Card = ({ title, children }: { title: string; children: ReactNode }) => <section className="card pad" style={{ marginBottom: 12 }}><h3>{title}</h3>{children}</section>;

export default function Official() {
  const { member, official, ready } = useAuth();
  const [tab, setTab] = useState<(typeof TABS)[number]>('Dates');
  if (!backendReady) return <><Head /><NotConnected what="The official panel" /></>;
  if (!ready) return <><Head /><div className="empty">…</div></>;
  if (!official) return <><Head /><div className="notice">League Officials only. {member ? 'Your account is an owner account.' : <Link to="/signin">Sign in</Link>}</div></>;
  return (
    <>
      <Head>{member && <span className="status">{member.display_name} · {OFFICE[member.official_rank!]}</span>}</Head>
      <div className="chips" role="tablist" style={{ marginBottom: 12 }}>{TABS.map((t) => <button key={t} role="tab" aria-selected={tab === t} className={`chip ${tab === t ? 'on' : ''}`} onClick={() => setTab(t)}>{t}</button>)}<Link className="chip" to="/meeting">Meeting mode ›</Link></div>
      {tab === 'Dates' && <Dates />}
      {tab === 'Proposals & votes' && <ProposalsVotes />}
      {tab === 'Schedule' && <ScheduleTab />}
      {tab === 'Lottery' && <LotteryTab />}
      {tab === 'Members' && <Members />}
      {tab === 'Settings' && <SettingsTab />}
      <p className="muted" style={{ fontSize: 12 }}>Every action here is checked on the server and logged. Nothing is ever written to Sleeper.</p>
    </>
  );
}
function Head({ children }: { children?: ReactNode }) { return <div className="pagehead"><div><div className="eyebrow">A1 · League Officials</div><h1>Official panel</h1></div>{children}</div>; }

// ---------- dates & announcements ----------
function Dates() {
  const season = useUpcomingSeason();
  const ov = useAsync(() => api.overrides(), []);
  const ann = useAsync(() => api.announcements(), []);
  const win = useAsync(() => api.windows(), []);
  const { run, view } = useAct();
  const w = win.data?.find((x) => x.season === season);
  const [wd, setWd] = useState<{ deadline: string; posted: string; meeting: string; tentative: boolean }>();
  const local = (iso?: string) => (iso ? new Date(iso).toISOString().slice(0, 16) : '');
  const [body, setBody] = useState(''); const [exp, setExp] = useState('');
  const [edit, setEdit] = useState<CalendarOverride | null>(null);
  return (
    <>
      {view}
      <Card title={`Proposal window · ${season} (A4)`}>
        {w && <p className="status">Deadline {fmtDate(new Date(w.deadline))} {fmtTime(new Date(w.deadline))} ET · posted {fmtDate(new Date(w.posted_at))} {fmtTime(new Date(w.posted_at))} · meeting {fmtDate(new Date(w.meeting_at))} {fmtTime(new Date(w.meeting_at))} {w.tentative ? '· tentative' : ''}</p>}
        <p className="muted" style={{ fontSize: 12.5 }}>Enter times in your device’s time zone (Eastern for the league).</p>
        <div className="chips" style={{ alignItems: 'center' }}>
          <label className="mono" style={{ fontSize: 12 }}>Deadline <input type="datetime-local" defaultValue={local(w?.deadline)} onChange={(e) => setWd({ ...(wd ?? { deadline: '', posted: local(w?.posted_at), meeting: local(w?.meeting_at), tentative: w?.tentative ?? true }), deadline: e.target.value })} /></label>
          <label className="mono" style={{ fontSize: 12 }}>Posted <input type="datetime-local" defaultValue={local(w?.posted_at)} onChange={(e) => setWd({ ...(wd ?? { deadline: local(w?.deadline), posted: '', meeting: local(w?.meeting_at), tentative: w?.tentative ?? true }), posted: e.target.value })} /></label>
          <label className="mono" style={{ fontSize: 12 }}>Meeting <input type="datetime-local" defaultValue={local(w?.meeting_at)} onChange={(e) => setWd({ ...(wd ?? { deadline: local(w?.deadline), posted: local(w?.posted_at), meeting: '', tentative: w?.tentative ?? true }), meeting: e.target.value })} /></label>
          <button className="chip on" disabled={!wd} onClick={() => wd && run(() => api.setWindow(season, new Date(wd.deadline).toISOString(), new Date(wd.posted).toISOString(), new Date(wd.meeting).toISOString(), wd.tentative), 'Window saved', () => win.refresh())}>Save window</button>
        </div>
      </Card>
      <Card title="Announcements">
        <textarea aria-label="Announcement" value={body} onChange={(e) => setBody(e.target.value)} rows={2} maxLength={600} placeholder="Shown on the home page" style={{ width: '100%', font: 'inherit', padding: 8, borderRadius: 6, border: '1px solid var(--line)' }} />
        <div className="chips" style={{ marginTop: 6, alignItems: 'center' }}><label className="mono" style={{ fontSize: 12 }}>Expires <input type="datetime-local" value={exp} onChange={(e) => setExp(e.target.value)} /></label>
          <button className="chip on" disabled={!body.trim()} onClick={() => run(() => api.announce(body, null, exp ? new Date(exp).toISOString() : null), 'Posted', () => { setBody(''); ann.refresh(); })}>Post</button></div>
        {(ann.data ?? []).map((a) => <div key={a.id} className="ev"><div style={{ fontSize: 14 }}>{a.body}<div className="when">{fmtDate(new Date(a.publish_at))}{a.expires_at ? ` → ${fmtDate(new Date(a.expires_at))}` : ''}</div></div><button className="chip" onClick={() => run(() => api.deleteAnnouncement(a.id), 'Removed', () => ann.refresh())}>Remove</button></div>)}
      </Card>
      <Card title="Calendar dates">
        <p className="muted" style={{ fontSize: 12.5, marginTop: 0 }}>Revise a date, its certainty or a note; the public calendar updates immediately. Never enter an exact kickoff you haven’t confirmed.</p>
        {EVENTS.map((e) => { const o = ov.data?.find((x) => x.event_id === e.id); return (
          <div key={e.id} className="ev">
            <div><div className="what" style={{ fontSize: 14 }}>{o?.title ?? e.title}{o && <span className="tag conf">edited</span>}{o?.hidden && <span className="tag">hidden</span>}</div><div className="when">{o?.date ?? e.date ?? (e.nfl ? `NFL Week ${e.nfl.week}` : e.label)} {o?.time ?? e.time ?? ''} · {o?.certainty ?? e.certainty}</div></div>
            <button className="chip" onClick={() => setEdit(o ?? { event_id: e.id, season: e.season, title: e.title, date: e.date ?? null, time: e.time ?? null, certainty: e.certainty, note: e.note ?? null, hidden: false })}>Edit</button>
          </div>); })}
        {edit && (
          <div className="card pad" style={{ marginTop: 8, background: 'var(--tint)' }}>
            <input type="text" aria-label="Title" value={edit.title ?? ''} onChange={(e) => setEdit({ ...edit, title: e.target.value })} style={{ width: '100%' }} />
            <div className="chips" style={{ marginTop: 6 }}>
              <input type="date" aria-label="Date" value={edit.date ?? ''} onChange={(e) => setEdit({ ...edit, date: e.target.value || null })} />
              <input type="time" aria-label="Time (ET)" value={edit.time?.slice(0, 5) ?? ''} onChange={(e) => setEdit({ ...edit, time: e.target.value || null })} />
              <select aria-label="Certainty" value={edit.certainty ?? 'tentative'} onChange={(e) => setEdit({ ...edit, certainty: e.target.value as CalendarOverride['certainty'] })}><option value="confirmed">Confirmed</option><option value="tentative">Tentative</option><option value="approximate">Approximate</option></select>
              <label className="mono" style={{ fontSize: 12 }}><input type="checkbox" checked={edit.hidden} onChange={(e) => setEdit({ ...edit, hidden: e.target.checked })} /> Hide</label>
            </div>
            <input type="text" aria-label="Note" placeholder="Note (optional)" value={edit.note ?? ''} onChange={(e) => setEdit({ ...edit, note: e.target.value || null })} style={{ width: '100%', marginTop: 6 }} />
            <div className="chips" style={{ marginTop: 6 }}><button className="chip on" onClick={() => run(() => api.upsertOverride(edit), 'Date saved', () => { setEdit(null); ov.refresh(); })}>Save</button><button className="chip" onClick={() => setEdit(null)}>Cancel</button></div>
          </div>
        )}
      </Card>
    </>
  );
}

// ---------- proposals, ballots ----------
function ProposalsVotes() {
  const season = useUpcomingSeason();
  const props = useAsync(() => api.proposals(season), [season]);
  const ballots = useAsync(() => api.ballots(season), [season], { visibleMs: 8000 });
  const { run, view } = useAct();
  const [nb, setNb] = useState({ title: '', description: '', kind: 'pass_fail', a: 'Pass', b: 'Fail', text: false });
  const [manual, setManual] = useState<{ item: string; team: string; choice: 'a' | 'b' } | null>(null);
  const { current } = useLeague();
  const teams = current.data?.teams ?? [];
  const pending = (props.data ?? []).filter((p) => p.source === 'public' && p.status === 'pending_moderation');
  const mgrRules = (props.data ?? []).filter((p) => p.source === 'official' && p.kind === 'rule');
  const mgrPun = (props.data ?? []).filter((p) => p.source === 'official' && p.kind === 'punishment');
  const groupText = mgrRules.map((p, i) => `${i + 1}. ${p.title}${p.body ? ` — ${p.body}` : ''} (${p.author})`).join('\n');
  return (
    <>
      {view}
      <Card title={`Moderation queue (${pending.length})`}>
        {pending.length ? pending.map((p) => <div key={p.id} className="ev"><div><div className="what">{p.title} <span className="tag">{p.kind}</span></div>{p.body && <div style={{ fontSize: 13 }}>{p.body}</div>}<div className="when">{p.author}</div></div><div className="chips"><button className="chip on" onClick={() => run(() => api.moderate(p.id, true), 'Published as unverified', () => props.refresh())}>Publish</button><button className="chip" onClick={() => run(() => api.moderate(p.id, false), 'Rejected', () => props.refresh())}>Reject</button></div></div>) : <div className="empty">Nothing waiting.</div>}
      </Card>
      <Card title={`Manager rule proposals (${mgrRules.length})`}>
        {mgrRules.map((p) => <div key={p.id} className="ev"><div><div className="what">{p.title}</div><div className="when">{p.author}</div></div><button className="chip" onClick={() => run(() => api.createBallot(season, p.title, p.body, 'pass_fail', 'Pass', 'Fail', p.id, false), 'Added to the ballot as a draft', () => ballots.refresh())}>Add to ballot</button></div>)}
        {mgrRules.length > 0 && <><p className="muted" style={{ fontSize: 12.5 }}>For the League Group Chat (A4, Aug 4 at 8 PM):</p><textarea readOnly value={groupText} rows={Math.min(8, mgrRules.length + 1)} style={{ width: '100%', font: '13px var(--mono)', padding: 8 }} aria-label="Group chat text" /><button className="chip" onClick={() => navigator.clipboard?.writeText(groupText).catch(() => {})}>Copy</button></>}
      </Card>
      <Card title={`Punishment proposals (${mgrPun.length}) · private until revealed`}>
        {mgrPun.map((p) => <div key={p.id} className="ev"><div><div className="what">{p.title}</div>{p.body && <div className="when">{p.body}</div>}</div></div>)}
        <p className="muted" style={{ fontSize: 12.5 }}>Reveal and run the three rounds from <Link to="/meeting">meeting mode</Link>.</p>
      </Card>
      <Card title="New ballot item">
        <input type="text" aria-label="Ballot title" placeholder="Title" value={nb.title} onChange={(e) => setNb({ ...nb, title: e.target.value })} style={{ width: '100%' }} />
        <div className="chips" style={{ marginTop: 6 }}>
          <select aria-label="Type" value={nb.kind} onChange={(e) => setNb({ ...nb, kind: e.target.value, a: e.target.value === 'pass_fail' ? 'Pass' : '', b: e.target.value === 'pass_fail' ? 'Fail' : '' })}><option value="pass_fail">Pass / Fail</option><option value="two_options">Two options</option></select>
          {nb.kind === 'two_options' && <><input type="text" aria-label="Option A" placeholder="Option A" value={nb.a} onChange={(e) => setNb({ ...nb, a: e.target.value })} /><input type="text" aria-label="Option B" placeholder="Option B" value={nb.b} onChange={(e) => setNb({ ...nb, b: e.target.value })} /></>}
          <label className="mono" style={{ fontSize: 12 }}><input type="checkbox" checked={nb.text} onChange={(e) => setNb({ ...nb, text: e.target.checked })} /> Lottery Day text vote (recorded manually)</label>
        </div>
        <button className="chip on" disabled={nb.title.length < 3 || (nb.kind === 'two_options' && (!nb.a || !nb.b))} style={{ marginTop: 6 }} onClick={() => run(() => api.createBallot(season, nb.title, nb.description, nb.kind, nb.a, nb.b, null, nb.text), 'Ballot item created', () => { setNb({ title: '', description: '', kind: 'pass_fail', a: 'Pass', b: 'Fail', text: false }); ballots.refresh(); })}>Create</button>
      </Card>
      <Card title="Ballots">
        {(ballots.data ?? []).map((b) => (
          <div key={b.id} className="ev">
            <div><div className="what">{b.title} <span className="tag">{b.status}</span>{b.text_vote && <span className="tag tent">text vote</span>}</div><div className="when">{b.teams_voted} of 10 teams voted{b.result ? ` · ${b.option_a} ${b.result.a} – ${b.option_b} ${b.result.b} · ${b.result.outcome}${b.result.coin_flip ? ' (coin flip)' : ''}` : ''}</div></div>
            {b.status !== 'closed' && <div className="chips">
              {b.status === 'draft' && <button className="chip" onClick={() => run(() => api.ballotStatus(b.id, 'advance'), 'Advance voting open for absent teams', () => ballots.refresh())}>Advance</button>}
              {b.status !== 'open' && <button className="chip" onClick={() => run(() => api.ballotStatus(b.id, 'open'), 'Voting open', () => ballots.refresh())}>Open</button>}
              {b.status !== 'draft' && <button className="chip" onClick={() => setManual({ item: b.id, team: '', choice: 'a' })}>Record</button>}
              {b.status !== 'draft' && <Confirm label="Close" warn={`Close “${b.title}” with ${b.teams_voted} of 10 teams? Results become final and public.`} onYes={() => run(() => api.closeBallot(b.id), 'Vote closed', () => ballots.refresh())} />}
            </div>}
          </div>
        ))}
        {manual && (
          <div className="card pad" style={{ background: 'var(--tint)', marginTop: 8 }}>
            <div className="what">Record a vote handed to you (text or absent team)</div>
            <div className="chips" style={{ marginTop: 6 }}>
              <select aria-label="Team" value={manual.team} onChange={(e) => setManual({ ...manual, team: e.target.value })}><option value="">Team…</option>{teams.map((t) => <option key={t.key} value={teamIdFor(t.people)}>{teamLabelById(teams, teamIdFor(t.people))}</option>)}</select>
              <select aria-label="Choice" value={manual.choice} onChange={(e) => setManual({ ...manual, choice: e.target.value as 'a' | 'b' })}><option value="a">Option A / Pass</option><option value="b">Option B / Fail</option></select>
              <button className="chip on" disabled={!manual.team} onClick={() => run(() => api.manualVote(manual.item, manual.team, manual.choice), 'Recorded', () => { setManual(null); ballots.refresh(); })}>Record</button><button className="chip" onClick={() => setManual(null)}>Cancel</button>
            </div>
          </div>
        )}
        <p className="muted" style={{ fontSize: 12.5 }}>Six Pass votes of ten are needed. A 5–5 tie between two options is settled by a server coin flip. You can see which teams voted, never what they chose, except votes you record yourself.</p>
      </Card>
    </>
  );
}

// ---------- schedule ----------
function ScheduleTab() {
  const season = useUpcomingSeason();
  const { current, games } = useLeague();
  const { run, view } = useAct();
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1e9));
  const [gap, setGap] = useState(3);
  const cur = current.data;
  const reg = games.data?.games.filter((g) => g.type === 'regular') ?? [];
  const st = cur ? standings(cur.teams, reg) : null;
  const div = (i: number) => st?.divs[i]?.map((r) => teamIdFor(r.team.people)) ?? [];
  const d1 = div(0), d2 = div(1);
  const sched: Schedule | null = useMemo(() => (d1.length === 5 && d2.length === 5 ? generateDivisional(d1, d2, mulberry32(seed), { minGap: gap }) : null), [seed, gap, d1.join(), d2.join()]);
  const errs = sched ? validateDivisional(sched, d1, d2, { minGap: gap }) : ['Could not build a schedule; regenerate or relax the spacing'];
  const label = (id: string) => (cur ? teamLabelById(cur.teams, id) : id);
  const drafts = useAsync(() => api.draftSchedules(season), [season]);
  const pub = useAsync(() => api.schedule(season), [season]);
  const exportText = (s: Schedule) => s.map((w, i) => `Week ${i + 1}${i === 0 ? ' (Rivalry Week)' : ''}\n${w.map(([a, b]) => `  ${label(a)} vs ${label(b)}`).join('\n')}`).join('\n\n');
  const csv = (s: Schedule) => 'week,team_a,team_b\n' + s.flatMap((w, i) => w.map(([a, b]) => `${i + 1},${label(a)},${label(b)}`)).join('\n');
  return (
    <>
      {view}
      <Card title={`Generate the ${season} schedule (C2)`}>
        <p style={{ fontSize: 14, marginTop: 0 }}>Week 1 pairs matching Week-14 seeds across divisions: {d1.map((t, i) => `${label(t)} vs ${label(d2[i])}`).join(' · ')}. Weeks 2–14 are random with no prior-finish weighting. Each team: 8 division, 2 rivalry, 4 other games.</p>
        <div className="chips" style={{ alignItems: 'center' }}>
          <button className="chip" onClick={() => setSeed(Math.floor(Math.random() * 1e9))}>Regenerate</button>
          <label className="mono" style={{ fontSize: 12 }}>Weeks between rematches <select value={gap} onChange={(e) => setGap(+e.target.value)}>{[2, 3, 4].map((g) => <option key={g} value={g}>{g}{g === 3 ? ' (default)' : ''}</option>)}</select></label>
          <span className="status">{errs.length ? `${errs.length} problem(s)` : '✓ 70 games, 5 per week, all C2 checks pass'}</span>
        </div>
        {errs.length > 0 && <ul style={{ fontSize: 13 }}>{errs.slice(0, 6).map((e, i) => <li key={i}>{e}</li>)}</ul>}
        {sched && !errs.length && (
          <>
            <details style={{ marginTop: 8 }}><summary style={{ cursor: 'pointer' }}>Preview weeks</summary>{sched.map((w, i) => <div key={i} className="ev"><div><div className="eyebrow">Week {i + 1}</div><div style={{ fontSize: 13 }}>{w.map(([a, b]) => `${label(a)} vs ${label(b)}`).join(' · ')}</div></div></div>)}</details>
            <details><summary style={{ cursor: 'pointer' }}>Per-team check</summary><table className="tbl"><thead><tr><th>Team</th><th className="num">Division</th><th className="num">Rivalry</th><th className="num">Other</th></tr></thead><tbody>{teamBreakdown(sched, d1, d2).map((b) => <tr key={b.team}><td>{label(b.team)}</td><td className="num">{b.division}</td><td className="num">{b.rivalry}</td><td className="num">{b.other}</td></tr>)}</tbody></table></details>
            <button className="chip on" style={{ marginTop: 8 }} onClick={() => run(() => api.saveSchedule(season, sched, gap), 'Saved as a draft (the server re-validated it)', () => drafts.refresh())}>Save draft</button>
          </>
        )}
      </Card>
      <Card title="Saved schedules">
        {pub.data && <div className="notice info">Published {fmtDate(new Date(pub.data.published_at))}. {pub.data.revealed_weeks} of 14 weeks revealed. Reveal week by week from meeting mode.</div>}
        {(drafts.data ?? []).map((d) => (
          <div key={d.id} className="ev"><div><div className="what">{d.status === 'published' ? 'Published' : 'Draft'} · {fmtDate(new Date(d.created_at))} {fmtTime(new Date(d.created_at))}</div></div>
            <div className="chips">
              <button className="chip" onClick={() => navigator.clipboard?.writeText(exportText(d.weeks)).catch(() => {})}>Copy for Sleeper</button>
              <button className="chip" onClick={() => navigator.clipboard?.writeText(csv(d.weeks)).catch(() => {})}>Copy CSV</button>
              {d.status === 'draft' && !pub.data && <Confirm label="Publish" warn="Publish this schedule? Only one schedule can be published per season. Enter it in Sleeper manually; GLDL never edits Sleeper." onYes={() => run(() => api.publishSchedule(d.id), 'Published', () => { drafts.refresh(); pub.refresh(); })} />}
            </div>
          </div>
        ))}
        {!drafts.data?.length && <div className="empty">No saved schedules.</div>}
      </Card>
    </>
  );
}

// ---------- lottery ----------
function LotteryTab() {
  const { dc, cur } = useDraftData();
  const season = dc?.draftSeason ?? '';
  const row = useAsync(() => (season ? api.lottery(season).then((r) => r[0] ?? null) : Promise.resolve(null)), [season]);
  const { run, view } = useAct();
  const [note, setNote] = useState('');
  const label = (id: string) => (cur ? teamLabelById(cur.teams, id) : id);
  if (!dc) return <div className="empty">Loading league data…</div>;
  const d = row.data;
  const inputs = { picks: dc.picks.map(({ pick_id, original_team, current_team, rank, base, bonus, entries, traded }) => ({ pick_id, original_team, current_team, rank, base, bonus, entries, traded })), computed_at: new Date().toISOString() };
  return (
    <>
      {view}
      <Card title={`Official ${season} lottery (G1) · status: ${d?.status ?? 'not prepared'}`}>
        <table className="tbl"><thead><tr><th>Rank</th><th>Pick</th><th>Owner</th><th className="num">Base</th><th className="num">Bonus</th><th className="num">Entries</th></tr></thead>
          <tbody>{(d ? d.inputs.picks : inputs.picks).map((p) => <tr key={p.pick_id}><td className="rk">{p.rank}</td><td>{label(p.original_team)}</td><td>{label(p.current_team)}{p.traded && <span className="tag tent">traded</span>}</td><td className="num">{p.base}</td><td className="num">{p.bonus}</td><td className="num"><b>{p.entries}</b></td></tr>)}</tbody></table>
        {(d?.flags ?? dc.flags).length > 0 && <div className="notice" style={{ marginTop: 8 }}><b>Review before locking:</b><ul style={{ margin: '4px 0', paddingLeft: 18 }}>{(d?.flags ?? dc.flags).map((f, i) => <li key={i}>{f}</li>)}</ul>{d?.flags_cleared_note && <div>Ruling: {d.flags_cleared_note}</div>}</div>}
        <div className="chips" style={{ marginTop: 10 }}>
          {(!d || d.status === 'prepared') && <button className="chip on" disabled={dc.picks.length !== 4} onClick={() => run(() => api.lotteryPrepare(season, inputs, dc.flags), 'Inputs saved for review', () => row.refresh())}>{d ? 'Recompute from Sleeper' : 'Prepare from Sleeper'}</button>}
        </div>
        {d?.status === 'prepared' && d.flags.length > 0 && !d.flags_cleared_note && (
          <div style={{ marginTop: 8 }}><input type="text" aria-label="Ruling on flagged items" placeholder="Ruling on the flagged items (e.g. pick traded before Week 15; entries frozen)" value={note} onChange={(e) => setNote(e.target.value)} style={{ width: '100%' }} /><button className="chip" style={{ marginTop: 6 }} disabled={note.length < 5} onClick={() => run(() => api.lotteryClearFlags(season, note), 'Ruling recorded', () => row.refresh())}>Record ruling</button></div>
        )}
        {d?.status === 'prepared' && (d.flags.length === 0 || d.flags_cleared_note) && <div style={{ marginTop: 8 }}><Confirm label="Lock inputs" warn="Lock these entries? They cannot be changed after locking." onYes={() => run(() => api.lotteryLock(season), 'Locked', () => row.refresh())} /></div>}
        {d?.status === 'locked' && <div style={{ marginTop: 8 }}><Confirm label="Run the official draw" word="DRAW" warn={`This runs the ${season} lottery once, on the server, with secure random numbers. It can never be re-run. Do this at the announced time (Super Bowl Sunday, 5 PM ET).`} onYes={() => run(() => api.lotteryDraw(season), 'Drawn. The reveal on the Draft page replays the saved result.', () => row.refresh())} /></div>}
        {d?.status === 'drawn' && d.results && <div className="notice info" style={{ marginTop: 8 }}>Drawn: {d.results.map((r) => `${r.slot} ${label(r.current_team)}`).join(' · ')}. <Link to="/draft">Show the reveal ›</Link></div>}
      </Card>
    </>
  );
}

// ---------- members, settings ----------
function Members() {
  const m = useAsync(() => api.members(), []);
  const { run, view } = useAct();
  const [code, setCode] = useState('');
  return (
    <>
      {view}
      <Card title="League code">
        <p className="muted" style={{ fontSize: 12.5, marginTop: 0 }}>Owners need this code once, when they create their account. Change it any time; accounts already made keep working.</p>
        <div className="chips"><input type="text" autoComplete="off" aria-label="New league code" placeholder="New code (6+ characters)" value={code} onChange={(e) => setCode(e.target.value)} /><button className="chip on" disabled={code.trim().length < 6} onClick={() => run(() => api.setJoinCode(code), 'League code changed', () => setCode(''))}>Change code</button></div>
      </Card>
      <Card title="Owner accounts (11)">
        <p className="muted" style={{ fontSize: 12.5, marginTop: 0 }}>Send owners the site link and the league code. Each one creates an account and picks their name. If the wrong person claims a name, or an owner forgets their password, free the name here. For a forgotten password, also delete their login in Supabase → Authentication → Users so they can sign up again with the same email.</p>
        {(m.data ?? []).sort((a, b) => (a.official_rank ?? 9) - (b.official_rank ?? 9) || a.display_name.localeCompare(b.display_name)).map((x) => (
          <div key={x.id} className="ev"><div><div className="what">{x.display_name}{x.official_rank && <span className="tag conf">{OFFICE[x.official_rank]}</span>}{x.user_id ? <span className="tag">linked</span> : <span className="tag tent">no account yet</span>}</div><div className="when">{x.user_id ? x.email : 'Waiting to join'}{x.team_id === 'curtis-josiah' ? ' · shared team' : ''}</div></div>
            {x.user_id && <Confirm label="Free this name" warn={`Unlink ${x.display_name}’s account? They (or whoever claimed it) will need the league code to join again.`} onYes={() => run(() => api.unlink(x.id), 'Name freed', () => m.refresh())} />}</div>
        ))}
        {realError(m) && <div className="notice">{realError(m)!.message}</div>}
      </Card>
    </>
  );
}

function SettingsTab() {
  const s = useAsync(() => api.settings(), []);
  const { run, view } = useAct();
  const keeper = (s.data?.find((x) => x.key === 'keeper_tracker')?.value ?? true) !== false;
  const [involved, setInvolved] = useState<string[]>([]);
  const ruler = OFFICIALS.find((o) => !involved.includes(o.person));
  return (
    <>
      {view}
      <Card title="Features">
        <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input type="checkbox" checked={keeper} onChange={(e) => run(() => api.setSetting('keeper_tracker', e.target.checked), 'Saved', () => s.refresh())} /> Show the keeper tracker on the Draft page</label>
        <p className="muted" style={{ fontSize: 12.5 }}>The dues checklist stays off. Notifications, calendar sync and Sleeper writes are intentionally not part of GLDL.</p>
      </Card>
      <Card title="Who rules on a dispute? (A1)">
        <p style={{ fontSize: 14, marginTop: 0 }}>Mark any League Official who is a party to the dispute.</p>
        <div className="chips">{OFFICIALS.map((o) => <button key={o.person} aria-pressed={involved.includes(o.person)} className={`chip ${involved.includes(o.person) ? 'on' : ''}`} onClick={() => setInvolved(involved.includes(o.person) ? involved.filter((x) => x !== o.person) : [...involved, o.person])}>{personById(o.person)?.name} · {o.office}</button>)}</div>
        <div className="notice info" style={{ marginTop: 10 }}>{ruler ? <><b>{personById(ruler.person)?.name}</b> ({ruler.office}) makes the ruling.</> : 'All three officials are involved; the rulebook does not name a fourth. The league should decide how to proceed.'}</div>
      </Card>
    </>
  );
}
