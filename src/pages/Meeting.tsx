import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api, backendReady, type PunishmentState } from '../lib/backend';
import { ExpectedFromLeague } from './ExpectedOpponents';
import { useAuth } from '../lib/auth';
import { useAsync } from '../lib/hooks';
import { useLeague } from '../lib/context';
import { RULEBOOK_2027 } from '../data/rulebook';
import { BlockView } from './Rules';
import { NotConnected, ResultCard, useUpcomingSeason } from './Owners';
import { AwardsPanel } from './Insights';
import { allEvents } from '../lib/calendar';
import { Countdown } from '../components/ui';
import { teamLabelById } from '../lib/draftCenter';

const STAGES = [['agenda', 'Agenda'], ['awards', 'Awards'], ['punishment', 'Punishment'], ['proposals', 'Proposals'], ['voting', 'Voting'], ['results', 'Results'], ['draft', 'Draft'], ['schedule', 'Schedule']] as const;

export default function Meeting() {
  const season = useUpcomingSeason();
  const { member, official } = useAuth();
  const [sp, setSp] = useSearchParams();
  const display = sp.get('display') === '1';
  const live = { visibleMs: 3000, hiddenMs: 30000 };
  const m = useAsync(() => (backendReady && member ? api.meeting(season).then((r) => r[0] ?? null) : Promise.resolve(null)), [season, member?.id], live);
  const stage = m.data?.stage ?? 'agenda';
  const [err, setErr] = useState<string>();
  const act = (p: Promise<unknown>) => p.then(() => m.refresh(true)).catch((e) => setErr((e as Error).message));
  if (!backendReady) return <><Head season={season} /><NotConnected what="Meeting mode" /></>;
  if (!member) return <><Head season={season} /><div className="notice info">Meeting mode is for league owners. <Link to="/signin">Sign in</Link>.</div></>;
  return (
    <div className={display ? 'display-mode' : ''}>
      <Head season={season}>
        <button className="chip" onClick={() => { const n = new URLSearchParams(sp); if (display) n.delete('display'); else n.set('display', '1'); setSp(n); }}>{display ? 'Phone view' : 'Shared display'}</button>
      </Head>
      <div className="chips" role="tablist" aria-label="Meeting stage" style={{ marginBottom: 12 }}>
        {STAGES.map(([k, l]) => <button key={k} role="tab" aria-selected={stage === k} className={`chip ${stage === k ? 'on' : ''}`} disabled={!official} onClick={() => act(api.setMeeting(season, true, k, null))}>{l}</button>)}
      </div>
      {!official && <div className="status" style={{ marginBottom: 8 }}>Following the officials’ screen. Updates every few seconds.</div>}
      {err && <div className="notice" role="alert">{err}</div>}
      {stage === 'agenda' && <><Agenda /><ExpectedFromLeague /></>}
      {stage === 'awards' && <AwardsPanel presentable />}
      {stage === 'punishment' && <PunishmentStage season={season} onError={setErr} />}
      {stage === 'proposals' && <ProposalsStage season={season} />}
      {(stage === 'voting' || stage === 'results') && <VotingStage season={season} results={stage === 'results'} />}
      {stage === 'draft' && <DraftStage />}
      {stage === 'schedule' && <ScheduleStage season={season} onError={setErr} />}
    </div>
  );
}

function Head({ season, children }: { season: string; children?: React.ReactNode }) {
  return <div className="pagehead"><div><div className="eyebrow">Annual meeting · {season}</div><h1>Meeting mode</h1></div>{children}</div>;
}

function Agenda() {
  const b1 = RULEBOOK_2027.sections[1].rules[0];
  return <div className="card pad"><h2>{b1.title}</h2>{b1.blocks.map((b, i) => <BlockView key={i} b={b} />)}</div>;
}

function ProposalsStage({ season }: { season: string }) {
  const list = useAsync(() => api.proposals(season), [season], { visibleMs: 5000 });
  const rules = (list.data ?? []).filter((p) => p.kind === 'rule' && p.source === 'official');
  const [i, setI] = useState(0);
  const p = rules[i];
  return rules.length ? (
    <div className="card pad present">
      <div className="eyebrow">Rule proposal {i + 1} of {rules.length} · {p.author}</div>
      <h2 style={{ fontSize: 34, margin: '6px 0' }}>{p.title}</h2>
      {p.body && <p style={{ fontSize: 18 }}>{p.body}</p>}
      <div className="chips"><button className="chip" disabled={i === 0} onClick={() => setI(i - 1)}>‹ Previous</button><button className="chip" disabled={i === rules.length - 1} onClick={() => setI(i + 1)}>Next ›</button></div>
    </div>
  ) : <div className="card empty">No rule proposals.</div>;
}

function VotingStage({ season, results }: { season: string; results: boolean }) {
  const b = useAsync(() => api.ballots(season), [season], { visibleMs: 3000 });
  const [err, setErr] = useState<string>();
  const list = (b.data ?? []).filter((x) => (results ? x.status === 'closed' : x.status === 'open' || x.status === 'advance'));
  return (
    <div className="grid">
      {err && <div className="notice">{err}</div>}
      {list.length ? list.map((x) => results ? <ResultCard key={x.id} b={x} /> : (
        <div key={x.id} className="card pad present">
          <h2>{x.title}</h2>
          <div className="mono" style={{ fontSize: 20, margin: '8px 0' }}>{x.teams_voted} of 10 teams voted</div>
          {!x.text_vote && (x.my_team_voted ? <div className="notice info">Your team has voted.</div> : <div className="chips"><button className="chip on" onClick={() => api.vote(x.id, 'a').then(() => b.refresh(true)).catch((e) => setErr(e.message))}>{x.option_a}</button><button className="chip" onClick={() => api.vote(x.id, 'b').then(() => b.refresh(true)).catch((e) => setErr(e.message))}>{x.option_b}</button></div>)}
          <div className="muted" style={{ fontSize: 13, marginTop: 6 }}>Totals stay hidden until an official closes the vote. Six Pass votes needed.</div>
        </div>
      )) : <div className="card empty">{results ? 'No results yet.' : 'No vote is open. Officials open votes from the official panel.'}</div>}
    </div>
  );
}

function PunishmentStage({ season, onError }: { season: string; onError: (e: string) => void }) {
  const { official } = useAuth();
  const s = useAsync(() => api.punishment(season), [season], { visibleMs: 3000 });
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
  const { official } = useAuth();
  const { current } = useLeague();
  const s = useAsync(() => api.schedule(season), [season], { visibleMs: 3000 });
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
