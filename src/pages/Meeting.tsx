import { liveParams } from '../lib/query';
import { createContext, useContext, useMemo, useRef, useState } from 'react';
import { EmbedCtx } from '../components/nav';
import { Link, useSearchParams } from 'react-router-dom';
import { api as realApi, backendReady as realReady, teamIdFor, type PunishmentState } from '../lib/backend';
import * as PM from '../lib/practiceMeeting';
import { personName, teamPeopleLabel } from '../lib/model';
import { Skeleton } from '../components/kit';
import { ExpectedFromLeague } from './ExpectedOpponents';
import { useAuth } from '../lib/auth';
import { useAsync } from '../lib/hooks';
import { useLeague } from '../lib/context';
import { RULEBOOK_2027 } from '../data/rulebook';
import { BlockView } from './Rules';
import { NotConnected, ResultCard, useUpcomingSeason } from './Owners';
import { AwardsPanel } from './Insights';
import { allEvents } from '../lib/calendar';
import { SignInLink, Countdown } from '../components/ui';
import { teamLabelById } from '../lib/draftCenter';

/** What happens in each stage, and what an owner needs to do, so everyone can follow along. */
const STAGE_HELP: Record<string, { what: string; you: string; time?: string }> = {
  agenda: { what: 'Arrival, fees and the plan for the night.', you: 'Pay $125 (plus $25 for pizza if you missed the playoffs).', time: '4 PM' },
  awards: { what: 'The eight B2 awards and the Championship trophy.', you: 'Nothing. Just watch.', time: '4:30 PM' },
  punishment: { what: 'Punishment ideas are revealed and voted down to one (B3).', you: 'Vote in each round from your phone.', time: '4:45 PM' },
  proposals: { what: 'Each rule proposal is presented and discussed (A4).', you: 'Ask questions. Voting comes next.', time: '5 PM' },
  voting: { what: 'Votes on the rule proposals. Six of ten Pass votes passes a rule.', you: 'Vote on each open ballot from your phone.', time: '5 PM' },
  results: { what: 'Results of every closed vote.', you: 'Nothing. Totals are shown once a vote closes.' },
  draft: { what: 'The seven-round league draft (G3).', you: 'First ten picks go on cards; the rest are made in Sleeper.', time: '6 PM' },
  schedule: { what: 'Next season’s schedule, revealed week by week.', you: 'Nothing. Enjoy the reveal.', time: '~8 PM' },
};

const STAGES = [['agenda', 'Agenda'], ['awards', 'Awards'], ['punishment', 'Punishment'], ['proposals', 'Proposals'], ['voting', 'Voting'], ['results', 'Results'], ['draft', 'Draft'], ['schedule', 'Schedule']] as const;

/** The database calls meeting mode makes. The real night uses the league's database; a practice run swaps in a copy
 *  that lives on this device only (lib/practiceMeeting), so the same screens can be rehearsed without touching anything. */
type MApi = Pick<typeof realApi, 'meeting' | 'setMeeting' | 'proposals' | 'ballots' | 'punishment' | 'vote' | 'punishmentVote' | 'revealPunishments' | 'startPunishment' | 'advancePunishment' | 'maddenWinner' | 'schedule' | 'revealWeeks'>
  & { openBallot?: (id: string) => Promise<unknown>; closeBallot?: (id: string) => Promise<unknown>; /** the real meeting only: an official removes a vote for good */ removeBallot?: (id: string) => Promise<unknown> };
const MCtx = createContext<{ api: MApi; ready: boolean; official: boolean | null; tick: number; practice: boolean }>({ api: realApi, ready: realReady, official: null, tick: 0, practice: false });
const useM = () => useContext(MCtx);
/** An official on the real night; always one in a practice run. */
function useOfficial() { const c = useM(), { official } = useAuth(); return c.official ?? !!official; }

export default function Meeting() {
  const [sp] = useSearchParams();
  return sp.get('practice') === '1' ? <PracticeMeeting /> : <RealMeeting />;
}

function RealMeeting() {
  const season = useUpcomingSeason();
  const { member } = useAuth();
  const [sp, setSp] = useSearchParams();
  if (!realReady) return <><Head season={season} /><NotConnected what="Meeting mode" /><PracticeLink sp={sp} setSp={setSp} /></>;
  if (!member) return <><Head season={season} /><div className="notice info">Meeting mode is for the league’s managers. <SignInLink />.</div></>;
  return <MeetingView season={season} extra={<button className="chip" onClick={() => { const n = liveParams(sp); n.set('practice', '1'); setSp(n); }}>Practice run</button>} />;
}
function PracticeLink({ sp, setSp }: { sp: URLSearchParams; setSp: (n: URLSearchParams) => void }) {
  return <p className="small"><button className="chip" onClick={() => { const n = liveParams(sp); n.set('practice', '1'); setSp(n); }}>Open a practice run</button> It runs on this device only and needs no connection to the league database.</p>;
}

/** A rehearsal: the same eight stages on a copy that lives on this device. You are the official, and you can vote as
 *  any manager, so every step of the night can be tried, voting included, without changing anything real. */
function PracticeMeeting() {
  const { current } = useLeague();
  const teams = useMemo<PM.PracticeTeam[]>(() => (current.data?.teams ?? []).map((t) => ({ id: teamIdFor(t.people), label: teamPeopleLabel(t.people), people: t.people.map((p) => ({ id: p, name: personName(p) })) })), [current.data]);
  if (!teams.length) return <Skeleton rows={4} h={60} />;
  return <PracticeRun teams={teams} />;
}
function PracticeRun({ teams }: { teams: PM.PracticeTeam[] }) {
  const [sp, setSp] = useSearchParams();
  const [s, setS] = useState(() => PM.loadPractice(teams)), ref = useRef(s), [tick, setTick] = useState(0);
  const run = (fn: (x: PM.PracticeState) => PM.PracticeState) => { try { const n = fn(ref.current); ref.current = n; PM.savePractice(n); setS(n); setTick((t) => t + 1); return Promise.resolve(); } catch (e) { return Promise.reject(e as Error); } };
  const api = useMemo(() => ({
    meeting: () => Promise.resolve([PM.meetingRow(ref.current)]),
    setMeeting: (_season: string, _active: boolean | null, stage: string | null) => run((x) => PM.setStage(x, stage ?? x.stage)),
    proposals: () => Promise.resolve(PM.proposalRows(ref.current)),
    ballots: () => Promise.resolve(PM.ballotRows(ref.current, teams)),
    punishment: () => Promise.resolve(PM.punishmentRow(ref.current)),
    vote: (id: string, choice: 'a' | 'b') => run((x) => PM.castVote(x, teams, id, choice)),
    punishmentVote: (_season: string, ids: string[]) => run((x) => PM.castPunishment(x, ids)),
    revealPunishments: () => run(PM.revealPunishments),
    startPunishment: () => run(PM.startRound1),
    advancePunishment: () => run((x) => PM.advancePunishment(x)),
    maddenWinner: (_season: string, id: string) => run((x) => PM.maddenWinner(x, id)),
    schedule: () => Promise.resolve(PM.scheduleRow(ref.current)),
    revealWeeks: (_season: string, n: number) => run((x) => PM.revealWeeks(x, n)),
    openBallot: (id: string) => run((x) => PM.setBallot(x, id, 'open')),
    closeBallot: (id: string) => run((x) => PM.closeBallot(x, id)),
  }) as unknown as MApi, [teams]); // eslint-disable-line react-hooks/exhaustive-deps
  const me = teams.find((t) => t.people.some((p) => p.id === s.as));
  const leave = () => { const n = liveParams(sp); n.delete('practice'); setSp(n); };
  return (
    <MCtx.Provider value={{ api, ready: true, official: true, tick, practice: true }}>
      <div className="practice-bar card pad" role="region" aria-label="Practice run">
        <div className="row-between"><b>Practice run</b><span className="chips"><button className="chip" onClick={() => void run(() => PM.newPractice(teams))}>Start over</button><button className="chip" onClick={leave}>Leave practice</button></span></div>
        <p className="small" style={{ margin: '4px 0 8px' }}>Nothing here touches the league. No real vote, punishment round, schedule or stage changes, and nobody else sees it. Every proposal and the schedule are stand-ins.</p>
        <div className="chips" style={{ alignItems: 'center' }}>
          <label className="small" htmlFor="pm-as">Voting as</label>
          <select id="pm-as" value={s.as} onChange={(e) => void run((x) => PM.voteAs(x, e.target.value))}>{teams.flatMap((t) => t.people.map((p) => <option key={p.id} value={p.id}>{p.name}{t.people.length > 1 ? ` (shares a team vote)` : ''}</option>))}</select>
          <button className="chip" onClick={() => void run((x) => PM.fillRest(x, teams))}>Everyone else votes at random</button>
        </div>
        {me && me.people.length > 1 && <p className="small muted" style={{ margin: '6px 0 0' }}>{me.label} share one team vote on rules, and each gets his own vote on the punishment.</p>}
      </div>
      <MeetingView season="practice" />
    </MCtx.Provider>
  );
}

function MeetingView({ season, extra }: { season: string; extra?: React.ReactNode }) {
  const { api, tick, practice } = useM(), official = useOfficial();
  const [sp, setSp] = useSearchParams();
  const display = sp.get('display') === '1';
  const embedded = !!useContext(EmbedCtx);
  const live = { visibleMs: 3000, hiddenMs: 30000 };
  const m = useAsync(() => api.meeting(season).then((r) => r[0] ?? null), [season, tick, api], live);
  const stage = m.data?.stage ?? 'agenda';
  const [err, setErr] = useState<string>();
  const act = (p: Promise<unknown>) => p.then(() => m.refresh(true)).catch((e) => setErr((e as Error).message));
  const toggle = <><button className="chip" onClick={() => { const n = liveParams(sp); if (display) n.delete('display'); else n.set('display', '1'); setSp(n); }}>{display ? 'Phone view' : 'Shared display'}</button>{extra}</>;
  return (
    <div className={display ? 'display-mode' : ''}>
      {/* on the Annual meeting page the head is hidden, so the shared-display switch sits above the stages */}
      {embedded ? <div className="chips" style={{ justifyContent: 'flex-end', marginBottom: 8 }}>{toggle}</div> : <Head season={season}>{toggle}</Head>}
      <MeetingStepper stage={stage} official={official} go={(k) => act(api.setMeeting(season, true, k, null))} />
      {!official && <div className="status" style={{ marginBottom: 8 }}>Following the officials’ screen. Updates every few seconds.</div>}
      {err && <div className="notice" role="alert">{err} <button className="linkish" onClick={() => setErr(undefined)}>Dismiss</button></div>}
      {stage === 'agenda' && <><AgendaBuilder season={season} /><Agenda /><ExpectedFromLeague /></>}
      {stage === 'awards' && <AwardsPanel presentable />}
      {stage === 'punishment' && <PunishmentStage season={season} onError={setErr} />}
      {stage === 'proposals' && <ProposalsStage season={season} />}
      {(stage === 'voting' || stage === 'results') && <VotingStage season={season} results={stage === 'results'} />}
      {stage === 'draft' && <DraftStage />}
      {stage === 'schedule' && <ScheduleStage season={season} onError={setErr} />}
      {practice && stage === 'schedule' && <p className="muted small">This is a stand-in schedule (a plain round robin), not next season’s.</p>}
    </div>
  );
}

function MeetingStepper({ stage, official, go }: { stage: string; official: boolean; go: (k: string) => void }) {
  const i = Math.max(0, STAGES.findIndex(([k]) => k === stage));
  const help = STAGE_HELP[stage];
  const next = STAGES[i + 1];
  return (
    <div className="mstep-wrap">
      <ol className="mstep" aria-label="Meeting stages">
        {STAGES.map(([k, l], n) => (
          <li key={k} className={n < i ? 'done' : n === i ? 'now' : ''}>
            <button disabled={!official} onClick={() => go(k)} aria-current={n === i ? 'step' : undefined}><b>{n < i ? '✓' : n + 1}</b><span>{l}</span></button>
          </li>
        ))}
      </ol>
      <div className="mnow card pad">
        <div className="eyebrow">Now · step {i + 1} of {STAGES.length}{help?.time ? ` · about ${help.time}` : ''}</div>
        <h2 style={{ margin: '4px 0' }}>{STAGES[i][1]}</h2>
        {help && <p style={{ margin: '0 0 4px' }}>{help.what}</p>}
        {help && <p className="small" style={{ margin: 0 }}><b>What you do:</b> {help.you}</p>}
        <div className="row-between" style={{ marginTop: 8 }}>
          <span className="muted small">{next ? <>Up next: <b>{next[1]}</b></> : 'Last step of the night.'}</span>
          {official && <span className="chips"><button className="chip" disabled={i === 0} onClick={() => go(STAGES[i - 1][0])}>‹ Back</button><button className="chip on" disabled={!next} onClick={() => next && go(next[0])}>Next stage ›</button></span>}
        </div>
      </div>
    </div>
  );
}

function Head({ season, children }: { season: string; children?: React.ReactNode }) {
  return <div className="pagehead"><div><div className="eyebrow">Annual meeting · {season}</div><h1>{season === 'practice' ? 'Meeting mode: practice' : 'Meeting mode'}</h1></div><span className="chips">{children}</span></div>;
}

/** One agenda for the night, built from what's already in the app: rule proposals, open votes, awards,
 * punishment submissions, draft and schedule. Officials can tick items off and reorder; the list is kept on this device. */
function AgendaBuilder({ season }: { season: string }) {
  const { api, ready: backendReady, tick } = useM();
  const props = useAsync(() => (backendReady ? api.proposals(season) : Promise.resolve([])), [season, tick, api]);
  const ballots = useAsync(() => (backendReady ? api.ballots(season) : Promise.resolve([])), [season, tick, api]);
  const pun = useAsync(() => (backendReady ? api.punishment(season) : Promise.resolve(null)), [season, tick, api]);
  const rules = (props.data ?? []).filter((p) => p.kind === 'rule' && p.source === 'official');
  const waiting = (ballots.data ?? []).filter((b) => b.status !== 'closed');
  const punCount = pun.data?.proposals?.length ?? (props.data ?? []).filter((p) => p.kind === 'punishment').length;
  const base: { id: string; title: string; note: string; sub?: string[] }[] = [
    { id: 'open', title: 'Call to order', note: 'Roll call: all 10 teams. Note anyone absent.' },
    { id: 'awards', title: 'Season awards', note: 'MVP, Manager of the Year and the rest, from the awards page.' },
    { id: 'punishment', title: 'Last-place punishment', note: punCount ? `${punCount} submission${punCount === 1 ? '' : 's'} to reveal and vote on.` : 'No submissions in the app yet.' },
    { id: 'rules', title: 'Rule proposals', note: rules.length ? `${rules.length} to present.` : 'None submitted yet.', sub: rules.map((r) => r.title) },
    { id: 'votes', title: 'Votes', note: waiting.length ? `${waiting.length} vote${waiting.length === 1 ? '' : 's'} not closed yet.` : 'No open votes.', sub: waiting.map((b) => b.title) },
    { id: 'draft', title: 'Draft order and lottery', note: 'Confirm the lottery and rookie draft date.' },
    { id: 'schedule', title: 'Schedule reveal', note: 'Reveal next season’s weeks one at a time.' },
    { id: 'other', title: 'Open floor', note: 'Anything else from the league.' },
  ];
  const key = `gldl.agenda.${season}`;
  const load = () => { try { return JSON.parse(localStorage.getItem(key) ?? '{}') as { order?: string[]; done?: string[]; extra?: string[] }; } catch { return {}; } };
  const [st, setSt] = useState(load);
  const save = (n: typeof st) => { setSt(n); try { localStorage.setItem(key, JSON.stringify(n)); } catch { /* private mode */ } };
  const [txt, setTxt] = useState('');
  const items: typeof base = [...base, ...(st.extra ?? []).map((t, i) => ({ id: `x${i}`, title: t, note: 'Added item' }))];
  const order = [...(st.order ?? []).filter((id) => items.some((x) => x.id === id)), ...items.map((x) => x.id).filter((id) => !(st.order ?? []).includes(id))];
  const done = new Set(st.done ?? []);
  const move = (id: string, d: number) => { const o = [...order]; const i = o.indexOf(id); const j = i + d; if (j < 0 || j >= o.length) return; [o[i], o[j]] = [o[j], o[i]]; save({ ...st, order: o }); };
  return (
    <div className="card pad agenda">
      <div className="row-between"><h2 style={{ margin: 0 }}>Tonight’s agenda</h2><button className="chip" onClick={() => window.print()}>Print</button></div>
      <p className="muted small">Built from the proposals, votes and submissions in the app. Tick items off as you go; order and ticks stay on this device.</p>
      <ol className="agenda-list">
        {order.map((id, n) => { const it = items.find((x) => x.id === id)!; return (
          <li key={id} className={done.has(id) ? 'done' : ''}>
            <label className="agenda-main"><input type="checkbox" checked={done.has(id)} onChange={() => { const d = new Set(done); if (d.has(id)) d.delete(id); else d.add(id); save({ ...st, done: [...d] }); }} /><span><b>{n + 1}. {it.title}</b><span className="muted small" style={{ display: 'block' }}>{it.note}</span>{it.sub && it.sub.length > 0 && <ul className="small">{it.sub.map((x, k) => <li key={k}>{x}</li>)}</ul>}</span></label>
            <span className="agenda-move"><button className="chip" aria-label="Move up" onClick={() => move(id, -1)}>↑</button><button className="chip" aria-label="Move down" onClick={() => move(id, 1)}>↓</button></span>
          </li>
        ); })}
      </ol>
      <form className="chips" onSubmit={(e) => { e.preventDefault(); if (!txt.trim()) return; save({ ...st, extra: [...(st.extra ?? []), txt.trim().slice(0, 120)] }); setTxt(''); }}><input type="text" style={{ flex: 1, minWidth: 160 }} value={txt} onChange={(e) => setTxt(e.target.value)} placeholder="Add an item" /><button className="chip on">Add</button>{(st.extra?.length || st.done?.length || st.order?.length) ? <button type="button" className="chip" onClick={() => save({})}>Reset</button> : null}</form>
    </div>
  );
}

function Agenda() {
  const b1 = RULEBOOK_2027.sections[1].rules[0];
  return <div className="card pad"><h2>{b1.title}</h2>{b1.blocks.map((b, i) => <BlockView key={i} b={b} />)}</div>;
}

function ProposalsStage({ season }: { season: string }) {
  const { api, tick } = useM();
  const list = useAsync(() => api.proposals(season), [season, tick, api], { visibleMs: 5000 });
  const rules = (list.data ?? []).filter((p) => p.kind === 'rule' && p.source === 'official');
  const [i, setI] = useState(0);
  const p = rules[i];
  return rules.length ? (
    <div className="card pad present">
      <div className="eyebrow">Rule proposal {i + 1} of {rules.length} · {p.author}</div>
      <h2 className="sent" style={{ fontSize: 34, margin: '6px 0' }}>{p.title}</h2>
      {p.body && <p style={{ fontSize: 18 }}>{p.body}</p>}
      <div className="chips"><button className="chip" disabled={i === 0} onClick={() => setI(i - 1)}>‹ Previous</button><button className="chip" disabled={i === rules.length - 1} onClick={() => setI(i + 1)}>Next ›</button></div>
    </div>
  ) : <div className="card empty">No rule proposals.</div>;
}

function VotingStage({ season, results }: { season: string; results: boolean }) {
  const { api, tick, practice } = useM();
  const b = useAsync(() => api.ballots(season), [season, tick, api], { visibleMs: 3000 });
  const [err, setErr] = useState<string>();
  const official = useOfficial();
  // a vote can't be changed once it is cast, so it takes two taps: pick, then confirm (Kyle voted on one by accident)
  const [pick, setPick] = useState<{ id: string; choice: 'a' | 'b' } | null>(null);
  const [rm, setRm] = useState<string | null>(null);
  const list = (b.data ?? []).filter((x) => (results ? x.status === 'closed' : x.status === 'open' || x.status === 'advance'));
  return (
    <div className="grid">
      {err && <div className="notice">{err}</div>}
      {practice && !results && (
        <div className="card pad"><h3 style={{ marginTop: 0 }}>Official controls (practice)</h3><p className="small muted" style={{ marginTop: 0 }}>On the real night officials open and close votes from the official panel. Here they are on this screen. Close a vote, then go to Results.</p>
          {(b.data ?? []).map((x) => <div key={x.id} className="ev"><div><div className="what">{x.title}</div><div className="muted small">{x.status === 'draft' ? 'Not open yet' : x.status === 'closed' ? 'Closed' : `Open · ${x.teams_voted} of 10 teams voted`}</div></div><span className="chips">{x.status === 'draft' && <button className="chip on" onClick={() => api.openBallot?.(x.id).then(() => b.refresh(true)).catch((e) => setErr((e as Error).message))}>Open vote</button>}{(x.status === 'open' || x.status === 'advance') && <button className="chip" onClick={() => api.closeBallot?.(x.id).then(() => b.refresh(true)).catch((e) => setErr((e as Error).message))}>Close vote</button>}</span></div>)}
        </div>
      )}
      {list.length ? list.map((x) => results ? <ResultCard key={x.id} b={x} /> : (
        <div key={x.id} className="card pad present">
          <h2 className="sent">{x.title}</h2>
          <div className="mono" style={{ fontSize: 20, margin: '8px 0' }}>{x.teams_voted} of 10 teams voted</div>
          {!x.text_vote && (x.my_team_voted ? <div className="notice info">Your team has voted.</div> : pick?.id === x.id
            ? <div className="notice"><div>Your team votes <b>{pick.choice === 'a' ? x.option_a : x.option_b}</b>. A vote can’t be changed once it’s in.</div><div className="chips" style={{ marginTop: 6 }}><button className="chip on" onClick={() => { const c = pick.choice; setPick(null); api.vote(x.id, c).then(() => b.refresh(true)).catch((e) => setErr(e.message)); }}>Cast this vote</button><button className="chip" onClick={() => setPick(null)}>Go back</button></div></div>
            : <div className="chips"><button className="chip on" onClick={() => setPick({ id: x.id, choice: 'a' })}>{x.option_a}</button><button className="chip" onClick={() => setPick({ id: x.id, choice: 'b' })}>{x.option_b}</button></div>)}
          <div className="muted" style={{ fontSize: 13, marginTop: 6 }}>Totals stay hidden until an official closes the vote. Six Pass votes needed.</div>
          {official && !practice && api.removeBallot && (rm === x.id
            ? <div className="notice" style={{ marginTop: 8 }}><div>Remove “{x.title}” for good?{x.teams_voted ? ` The ${x.teams_voted === 1 ? 'one vote' : `${x.teams_voted} votes`} already cast on it ${x.teams_voted === 1 ? 'is' : 'are'} erased too.` : ''} This can’t be undone.</div><div className="chips" style={{ marginTop: 6 }}><button className="chip on" onClick={() => { setRm(null); api.removeBallot!(x.id).then(() => b.refresh(true)).catch((e) => setErr((e as Error).message)); }}>Remove it</button><button className="chip" onClick={() => setRm(null)}>Keep it</button></div></div>
            : <button className="chip" style={{ marginTop: 8 }} onClick={() => setRm(x.id)}>Remove this vote (officials)</button>)}
        </div>
      )) : <div className="card empty">{results ? 'No results yet.' : 'No vote is open. Officials open votes from the official panel.'}</div>}
    </div>
  );
}

function PunishmentStage({ season, onError }: { season: string; onError: (e: string) => void }) {
  const { api, tick } = useM();
  const official = useOfficial();
  const s = useAsync(() => api.punishment(season), [season, tick, api], { visibleMs: 3000 });
  const st: PunishmentState | null | undefined = s.data;
  const [sel, setSel] = useState<string[]>([]);
  const act = (p: Promise<unknown>) => p.then(() => { setSel([]); s.refresh(true); }).catch((e) => onError((e as Error).message));
  const title = (id: string) => st?.proposals?.find((p) => p.id === id)?.title ?? '…';
  const stage = st?.round.stage ?? 'closed';
  const round = stage === 'round1' ? 1 : stage === 'round2' ? 2 : 0;
  const need = round === 1 ? 3 : 1;
  const pool = round === 1 ? st!.round.candidates : round === 2 ? st!.round.advanced : [];
  const voted = st?.voted.includes(round);
  return (
    <div className="grid g2">
      <div className="card pad present">
        <div className="eyebrow">B3 · {stage === 'closed' ? 'Not started' : stage === 'done' ? 'Decided' : `Round ${round || 3}`}</div>
        {stage === 'closed' && <p>Officials reveal all submitted punishments and start Round 1. Previously used punishments are excluded.</p>}
        {round > 0 && (
          <>
            <h2>{round === 1 ? 'Vote for three' : 'Vote one out'}</h2>
            <p className="muted" style={{ fontSize: 14 }}>{round === 1 ? 'Each manager casts three votes for different proposals. The top three advance.' : 'Each manager votes once. The proposal with the most votes is eliminated.'} Ties are broken by a random draw.</p>
            {pool.map((id) => <button key={id} aria-pressed={sel.includes(id)} disabled={!!voted} className={`chip ${sel.includes(id) ? 'on' : ''}`} style={{ display: 'block', margin: '6px 0', textAlign: 'left', width: '100%' }} onClick={() => setSel(sel.includes(id) ? sel.filter((x) => x !== id) : sel.length < need ? [...sel, id] : sel)}>{title(id)}</button>)}
            {voted ? <div className="notice info">Your vote is in.</div> : <button className="chip on" disabled={sel.length !== need} onClick={() => act(api.punishmentVote(season, sel))}>Cast {need} vote{need > 1 ? 's' : ''}</button>}
            <div className="status" style={{ marginTop: 8 }}>{st?.voters?.[round] ?? 0} of 11 managers have voted</div>
          </>
        )}
        {stage === 'round3' && st && (
          <>
            <h2>Madden decides</h2>
            <p>Eliminated in Round 2: <s>{title(st.round.eliminated!)}</s></p>
            {st.round.finalists.map((id) => <div key={id} className="ev"><div className="what" style={{ fontSize: 18 }}>{title(id)}</div><div className="mono" style={{ fontSize: 20 }}>{st.round.nfl_teams?.[id]}</div></div>)}
            <p className="muted" style={{ fontSize: 13 }}>CPU vs. CPU on Xbox 360. The winning team’s proposal becomes the punishment.</p>
            {official && st.round.finalists.map((id) => <button key={id} className="chip on" style={{ marginRight: 6 }} onClick={() => act(api.maddenWinner(season, id))}>{st.round.nfl_teams?.[id]} won</button>)}
          </>
        )}
        {stage === 'done' && st && <><h2 style={{ fontSize: 36 }}>{title(st.round.winner!)}</h2><p>The Toilet Bowl Final loser must complete it by June 30. It can never be used again.</p></>}
      </div>
      <aside className="grid" style={{ alignContent: 'start' }}>
        {st?.proposals && <div className="card pad"><h3>All submitted</h3>{st.proposals.map((p) => <div key={p.id} className="ev"><div><div className="what">{p.title}</div>{p.body && <div className="muted" style={{ fontSize: 12.5 }}>{p.body}</div>}</div>{st.round.tally?.round1 && <span className="mono">{st.round.tally.round1[p.id] ?? 0}</span>}</div>)}</div>}
        {official && (
          <div className="card pad">
            <h3>Official controls</h3>
            <div className="chips">
              <button className="chip" onClick={() => act(api.revealPunishments(season))}>Reveal submissions</button>
              <button className="chip" disabled={stage !== 'closed'} onClick={() => act(api.startPunishment(season))}>Start Round 1</button>
              <button className="chip" disabled={round === 0} onClick={() => act(api.advancePunishment(season))}>Close round & advance</button>
            </div>
          </div>
        )}
      </aside>
    </div>
  );
}

function DraftStage() {
  const { current } = useLeague();
  const ev = allEvents().find((e) => e.focus === 'draft' && e.at && e.at > new Date());
  return (
    <div className="card pad present">
      <h2>League draft</h2>
      {ev?.at ? <div style={{ fontSize: 40, fontFamily: 'var(--mono)' }}><Countdown to={ev.at} /></div> : <p>Draft time is on the calendar.</p>}
      <p>Seven rounds, linear, two minutes per pick. First ten picks on cards. <Link to="/draft">Draft order ›</Link></p>
      {current.data && <p className="muted" style={{ fontSize: 13 }}>Drafting happens in Sleeper; GLDL shows no live draft board.</p>}
    </div>
  );
}

function ScheduleStage({ season, onError }: { season: string; onError: (e: string) => void }) {
  const { api, tick } = useM();
  const official = useOfficial();
  const { current } = useLeague();
  const s = useAsync(() => api.schedule(season), [season, tick, api], { visibleMs: 3000 });
  const label = (id: string) => (current.data ? teamLabelById(current.data.teams, id) : id);
  const weeks = s.data?.weeks ?? [];
  const revealed = s.data?.revealed_weeks ?? 0;
  if (!s.data) return <div className="card empty">No schedule published yet.</div>;
  return (
    <div className="grid">
      {official && <div className="chips"><button className="chip on" disabled={revealed >= 14} onClick={() => api.revealWeeks(season, revealed + 1).then(() => s.refresh(true)).catch((e) => onError(e.message))}>Reveal Week {revealed + 1}</button><button className="chip" onClick={() => api.revealWeeks(season, 14).then(() => s.refresh(true))}>Reveal all</button></div>}
      {weeks.slice(0, official ? revealed : weeks.length).map((w, i) => (
        <div key={i} className="card pad present"><div className="eyebrow">{i === 0 ? 'Week 1 · Rivalry Week' : `Week ${i + 1}`}</div>{w.map(([a, b], j) => <div key={j} className="ev"><div className="what">{label(a)}</div><div className="mono">vs</div><div className="what" style={{ textAlign: 'right' }}>{label(b)}</div></div>)}</div>
      ))}
      {revealed === 0 && <div className="card empty">Week 1 is revealed first.</div>}
    </div>
  );
}
