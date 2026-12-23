import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLeague } from '../lib/context';
import { teamPeopleLabel } from '../lib/model';
import { cryptoRng } from '../lib/lottery';
import { leaders } from '../lib/ties';

// Everything on this page lives in this browser tab's memory. Nothing is sent to the database, nothing is
// official, and Reset (or leaving the page) wipes it. Real votes and results are never touched.

type Vote = 'pass' | 'fail' | 'a' | 'b' | null;
const NFL = ['ARI', 'ATL', 'BAL', 'BUF', 'CAR', 'CHI', 'CIN', 'CLE', 'DAL', 'DEN', 'DET', 'GB', 'HOU', 'IND', 'JAX', 'KC', 'LAC', 'LAR', 'LV', 'MIA', 'MIN', 'NE', 'NO', 'NYG', 'NYJ', 'PHI', 'PIT', 'SEA', 'SF', 'TB', 'TEN', 'WAS'];
const pick = <T,>(xs: T[]) => xs[Math.floor(cryptoRng() * xs.length)];

function useVoters() {
  const { current } = useLeague();
  return (current.data?.teams ?? []).map((t) => ({ id: t.key, name: teamPeopleLabel(t.people) }));
}

/** Reveals items one at a time. */
function useReveal(total: number, ms = 450) {
  const [n, setN] = useState(0);
  const [on, setOn] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!on) return;
    if (n >= total) { setOn(false); return; }
    timer.current = window.setTimeout(() => setN((x) => x + 1), ms);
    return () => window.clearTimeout(timer.current);
  }, [on, n, total, ms]);
  return { n, running: on, start: () => { setN(0); setOn(true); }, all: () => { setOn(false); setN(total); }, reset: () => { setOn(false); setN(0); } };
}

export default function TestArea() {
  const [k, setK] = useState(0);
  const [tab, setTab] = useState<'rule' | 'punishment' | 'awards' | 'more'>('rule');
  return (
    <div>
      <div className="test-banner" role="status"><b>TEST AREA</b> · Nothing here is saved, sent or official. Real proposals, votes, the lottery and results are never touched.
        <button className="btn ghost" style={{ marginLeft: 'auto' }} onClick={() => setK(k + 1)}>Reset everything</button></div>
      <div className="chips" role="tablist" aria-label="Test">
        {([['rule', 'Rule vote'], ['punishment', 'Punishment selection'], ['awards', 'Award ties'], ['more', 'Lottery, schedule, meeting']] as const).map(([v, l]) => <button key={v} role="tab" aria-selected={tab === v} className={`chip ${tab === v ? 'on' : ''}`} onClick={() => setTab(v)}>{l}</button>)}
      </div>
      <div key={k} style={{ marginTop: 10 }}>
        {tab === 'rule' && <RuleVoteSim />}
        {tab === 'punishment' && <PunishmentSim />}
        {tab === 'awards' && <AwardTieSim />}
        {tab === 'more' && <MoreTests />}
      </div>
    </div>
  );
}

/** A4: a rule passes with six of ten Pass votes. A two-option ballot tied 5–5 goes to a coin flip. */
export function tallyRule(votes: Vote[], kind: 'passfail' | 'options') {
  const c = (v: Vote) => votes.filter((x) => x === v).length;
  if (kind === 'passfail') { const p = c('pass'); return { pass: p, fail: c('fail'), missing: c(null), result: p >= 6 ? 'Passes' : 'Fails', needsFlip: false }; }
  const a = c('a'), b = c('b');
  return { a, b, missing: c(null), result: a > b ? 'Option A wins' : b > a ? 'Option B wins' : a + b > 0 ? 'Tie: coin flip' : 'No votes', needsFlip: a === b && a + b > 0 };
}

function RuleVoteSim() {
  const voters = useVoters();
  const [kind, setKind] = useState<'passfail' | 'options'>('passfail');
  const [title, setTitle] = useState('Test rule: add a second superflex');
  const [votes, setVotes] = useState<Vote[]>(() => voters.map(() => null));
  const [flip, setFlip] = useState<'a' | 'b' | null>(null);
  const rev = useReveal(voters.length);
  useEffect(() => { setVotes(voters.map(() => null)); }, [voters.length]);
  const cycle = (i: number) => setVotes((v) => v.map((x, j) => (j !== i ? x : kind === 'passfail' ? (x === null ? 'pass' : x === 'pass' ? 'fail' : null) : (x === null ? 'a' : x === 'a' ? 'b' : null))));
  const randomize = () => { setVotes(voters.map(() => (kind === 'passfail' ? (cryptoRng() < 0.55 ? 'pass' : 'fail') : (cryptoRng() < 0.5 ? 'a' : 'b')))); setFlip(null); rev.reset(); };
  const tie = () => { setVotes(voters.map((_, i) => (kind === 'passfail' ? (i < 5 ? 'pass' : 'fail') : (i < 5 ? 'a' : 'b')))); setFlip(null); rev.reset(); };
  const shown = votes.map((v, i) => (i < rev.n ? v : undefined));
  const t = tallyRule(shown.map((v) => v ?? null).slice(0, rev.n), kind);
  const done = rev.n >= voters.length;
  const final = tallyRule(votes, kind);
  return (
    <section className="card pad">
      <div className="chips" style={{ alignItems: 'center' }}>
        <input value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Test proposal title" style={{ flex: '1 1 240px' }} />
        <select aria-label="Ballot type" value={kind} onChange={(e) => { setKind(e.target.value as typeof kind); setVotes(voters.map(() => null)); rev.reset(); setFlip(null); }}><option value="passfail">Pass / Fail</option><option value="options">Two options</option></select>
        <button className="chip" onClick={randomize}>Random votes</button><button className="chip" onClick={tie}>Make it 5–5</button>
      </div>
      <p className="muted" style={{ fontSize: 12.5 }}>Tap a team to set its test vote. Then reveal. Rule <Link to="/rules/A4">A4</Link>: a rule needs six of ten Pass votes; a 5–5 tie between two options is settled by coin flip.</p>
      <div className="vote-grid">
        {voters.map((v, i) => (
          <button key={v.id} className={`vote-chip ${shown[i] ? `v-${shown[i]}` : ''} ${i < rev.n ? 'in' : ''}`} onClick={() => cycle(i)} aria-label={`${v.name}: ${votes[i] ?? 'no vote'}`}>
            <span>{v.name}</span><b>{i < rev.n ? (shown[i] === 'pass' ? 'Pass' : shown[i] === 'fail' ? 'Fail' : shown[i] === 'a' ? 'A' : shown[i] === 'b' ? 'B' : 'No vote') : votes[i] ? '•' : ''}</b>
          </button>
        ))}
      </div>
      <div className="chips" style={{ marginTop: 10 }}>
        <button className="btn" onClick={rev.start} disabled={rev.running}>Reveal votes</button>
        <button className="chip" onClick={rev.all}>Show all</button>
      </div>
      <div className="vote-tally" aria-live="polite">
        {kind === 'passfail' ? <><b>{'pass' in t ? t.pass : 0}</b> Pass · <b>{'fail' in t ? t.fail : 0}</b> Fail</> : <><b>{'a' in t ? t.a : 0}</b> A · <b>{'b' in t ? t.b : 0}</b> B</>}
        {done && <div className={`vote-result ${final.result.startsWith('Pass') || final.result.includes('wins') ? 'ok' : ''}`}>{title}: <b>{final.result}</b>{final.missing ? ` (${final.missing} without a vote)` : ''}</div>}
        {done && final.needsFlip && <div><button className="btn" onClick={() => setFlip(cryptoRng() < 0.5 ? 'a' : 'b')}>Flip the test coin</button>{flip && <span className="coin">{flip === 'a' ? 'Heads: Option A' : 'Tails: Option B'}</span>}</div>}
      </div>
    </section>
  );
}

/** B3 rounds with random test votes and random tie draws. */
function PunishmentSim() {
  const voters = useVoters();
  const [ideas, setIdeas] = useState(['Test idea 1', 'Test idea 2', 'Test idea 3', 'Test idea 4', 'Test idea 5', 'Test idea 6']);
  const [step, setStep] = useState(0);
  const [log, setLog] = useState<string[]>([]);
  const [r1, setR1] = useState<{ tally: Record<string, number>; advanced: string[] } | null>(null);
  const [r2, setR2] = useState<{ tally: Record<string, number>; out: string; finalists: string[] } | null>(null);
  const [teams, setTeams] = useState<Record<string, string> | null>(null);
  const [winner, setWinner] = useState<string | null>(null);
  const drawAmong = (xs: string[], why: string) => { const w = pick(xs); setLog((l) => [...l, `${why}: tie between ${xs.join(', ')} — random draw picked ${w}.`]); return w; };
  const round1 = () => {
    const tally: Record<string, number> = Object.fromEntries(ideas.map((x) => [x, 0]));
    for (let v = 0; v < voters.length; v++) { const pool = [...ideas]; for (let k = 0; k < 3; k++) { const x = pool.splice(Math.floor(cryptoRng() * pool.length), 1)[0]; tally[x]++; } }
    const sorted = [...ideas].sort((a, b) => tally[b] - tally[a]);
    const advanced: string[] = [];
    while (advanced.length < 3) {
      const rest = sorted.filter((x) => !advanced.includes(x)); const top = tally[rest[0]]; const tied = rest.filter((x) => tally[x] === top);
      if (advanced.length + tied.length <= 3) advanced.push(...tied); else advanced.push(drawAmong(tied, 'Round 1'));
    }
    setR1({ tally, advanced }); setStep(1);
  };
  const round2 = () => {
    const tally: Record<string, number> = Object.fromEntries(r1!.advanced.map((x) => [x, 0]));
    for (let v = 0; v < voters.length; v++) tally[pick(r1!.advanced)]++;
    const max = Math.max(...Object.values(tally)); const tied = r1!.advanced.filter((x) => tally[x] === max);
    const out = tied.length > 1 ? drawAmong(tied, 'Round 2') : tied[0];
    setR2({ tally, out, finalists: r1!.advanced.filter((x) => x !== out) }); setStep(2);
  };
  const assign = () => { const pool = [...NFL]; const m: Record<string, string> = {}; for (const f of r2!.finalists) m[f] = pool.splice(Math.floor(cryptoRng() * pool.length), 1)[0]; setTeams(m); setStep(3); };
  return (
    <section className="card pad">
      <p className="muted" style={{ fontSize: 12.5, marginTop: 0 }}>Rule <Link to="/rules/B3">B3</Link>: Round 1, each manager casts three votes and the top three advance. Round 2, each manager votes once and the most-voted proposal is eliminated. Ties in either round are a random draw. Round 3, each finalist gets a random NFL team and a CPU vs CPU Madden game decides it. Test votes here are random.</p>
      {step === 0 && <>
        <div className="grid" style={{ gap: 6 }}>{ideas.map((x, i) => <input key={i} value={x} aria-label={`Test idea ${i + 1}`} onChange={(e) => setIdeas(ideas.map((y, j) => (j === i ? e.target.value : y)))} />)}</div>
        <button className="btn" style={{ marginTop: 8 }} onClick={round1}>Run Round 1</button>
      </>}
      {r1 && <div className="sim-round"><h4>Round 1</h4>{Object.entries(r1.tally).sort((a, b) => b[1] - a[1]).map(([x, n]) => <div key={x} className={`ev ${r1.advanced.includes(x) ? 'adv' : 'out'}`}><span>{x}</span><span className="mono">{n} {r1.advanced.includes(x) ? '· advances' : ''}</span></div>)}{step === 1 && <button className="btn" onClick={round2}>Run Round 2</button>}</div>}
      {r2 && <div className="sim-round"><h4>Round 2</h4>{Object.entries(r2.tally).map(([x, n]) => <div key={x} className={`ev ${x === r2.out ? 'out' : 'adv'}`}><span>{x}</span><span className="mono">{n} {x === r2.out ? '· eliminated' : ''}</span></div>)}{step === 2 && <button className="btn" onClick={assign}>Assign NFL teams</button>}</div>}
      {teams && <div className="sim-round"><h4>Round 3 · Madden</h4>{r2!.finalists.map((f) => <div key={f} className="ev"><span>{f}</span><span className="mono">{teams[f]}</span></div>)}
        {!winner ? <div className="chips">{r2!.finalists.map((f) => <button key={f} className="chip" onClick={() => setWinner(f)}>{teams[f]} won (test)</button>)}</div> : <div className="vote-result">Test punishment: <b>{winner}</b>. Nothing was recorded.</div>}</div>}
      {log.length > 0 && <ul className="muted" style={{ fontSize: 12.5 }}>{log.map((l, i) => <li key={i}>{l}</li>)}</ul>}
    </section>
  );
}

function AwardTieSim() {
  const voters = useVoters();
  const nominees = useMemo(() => voters.slice(0, 3), [voters]);
  const [votes, setVotes] = useState<string[]>([]);
  const run = (forceTie: boolean) => setVotes(voters.map((_, i) => (forceTie ? nominees[i % 2]?.id : pick(nominees).id)).filter(Boolean) as string[]);
  const counts = nominees.map((n) => ({ ...n, v: votes.filter((x) => x === n.id).length }));
  const win = votes.length ? leaders(counts, (c) => c.v) : [];
  return (
    <section className="card pad">
      <p className="muted" style={{ fontSize: 12.5, marginTop: 0 }}>Shows how the site handles a tied award: every tied leader is listed as a co-winner and tagged “tie.” Real awards are under Meeting → Awards.</p>
      <div className="chips"><button className="chip" onClick={() => run(false)}>Random test votes</button><button className="chip" onClick={() => run(true)}>Force a tie</button></div>
      {votes.length > 0 && <>
        {counts.map((c) => <div key={c.id} className="ev"><span>{c.name}</span><span className="mono">{c.v}</span></div>)}
        <div className="vote-result">{win.length > 1 ? <>Co-winners: <b>{win.map((w) => w.name).join(' & ')}</b> <span className="tag"> tie</span></> : <>Winner: <b>{win[0]?.name}</b></>}</div>
      </>}
    </section>
  );
}

function MoreTests() {
  return (
    <section className="card pad">
      <ul style={{ lineHeight: 1.7, margin: 0, paddingLeft: 18 }}>
        <li><Link to="/draft">Draft lottery simulator</Link>: run practice draws and the full cinematic reveal. Simulations are never saved.</li>
        <li><b>Schedule</b>: the Schedule tab builds and checks schedules as a preview. Nothing is saved until an official presses Save.</li>
        <li><Link to="/meeting?display=1">Meeting shared display</Link>: preview the presentation view. Stage changes there are real; use this test area for practice votes.</li>
        <li><Link to="/league?tab=bracket">Brackets</Link> and <Link to="/teams?tab=odds">playoff odds</Link> can be checked against any past season.</li>
      </ul>
    </section>
  );
}
