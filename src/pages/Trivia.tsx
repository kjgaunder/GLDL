// GLDL trivia (Dec 2026 refinement): today's eight questions (the same for everyone), or a practice round, all from
// the league's real history. Scores and the daily streak stay on this device; the result can be shared as an image.
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAll, useMoves, usePlayers, useRows } from './exploreData';
import { dailySeed, makeQuiz, type Question } from '../lib/trivia';
import { memoOn } from '../lib/memo';
import { noGameScores } from '../lib/history';
import { playerName } from '../lib/allData';
import { teamPeopleLabel } from '../lib/model';
import { DataStatus } from '../components/ui';
import { Skeleton } from '../components/kit';
import { ShareButton } from '../components/ShareButton';
import { useAuth } from '../lib/auth';
import { api, backendReady, type TriviaBoard } from '../lib/backend';
import { isFixtureMode } from '../lib/fixtures';

const KEY = 'gldl.trivia';
type Saved = { days: Record<string, number>; best: number };
const load = (): Saved => { try { return { days: {}, best: 0, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return { days: {}, best: 0 }; } };
const save = (s: Saved) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage blocked */ } };
function streak(days: Record<string, number>, today: string) {
  let n = 0; const d = new Date(`${today}T12:00:00`);
  while (days[d.toISOString().slice(0, 10)] != null) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

export default function Trivia() {
  const all = useAll(); const rows = useRows(all.data); const moves = useMoves(all.data); const players = usePlayers();
  const { seed: today, day } = dailySeed();
  const [mode, setMode] = useState<'daily' | number>('daily');
  const [saved, setSaved] = useState(load);
  const quiz = useMemo(() => {
    // wait for lineups, moves and player names, so today's set never changes mid-quiz and is the same for everyone
    const settled = (s: { data?: unknown; error?: Error; loading: boolean }) => !!s.data || (!s.loading && !!s.error && s.error.message !== 'waiting');
    if (!all.data || !settled(moves) || !settled(players)) return null;
    const extra = memoOn([all.data], 'noGameScores', () => noGameScores(all.data!.games, all.data!.raw, (s) => all.data!.seasons.find((x) => x.season === s)?.teams ?? []));
    const team = (season: string, rid: number) => all.data!.seasons.find((s) => s.season === season)?.teams.find((t) => t.rosterId === rid)?.people;
    return makeQuiz({ rows, games: all.data.games, extra, name: teamPeopleLabel, wr: moves.data?.wr, player: players.data ? (pid) => playerName(players.data, pid) : undefined, events: moves.data?.events, team }, mode === 'daily' ? today : mode, 8);
  }, [all.data, rows, moves, players, mode, today]); // eslint-disable-line react-hooks/exhaustive-deps
  const playedToday = saved.days[day];
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow">Things to do</div><h1>GLDL trivia</h1></div><DataStatus states={[all]} /></div>
      <p className="purpose">Eight questions from real league history. Today’s set is the same for everyone in the league, so compare scores; practice rounds are new every time.</p>
      <div className="chips" role="tablist" aria-label="Which quiz">
        <button role="tab" aria-selected={mode === 'daily'} className={`chip ${mode === 'daily' ? 'on' : ''}`} onClick={() => setMode('daily')}>Today’s quiz{playedToday != null ? ` · ${playedToday}/8` : ''}</button>
        <button role="tab" aria-selected={mode !== 'daily'} className={`chip ${mode !== 'daily' ? 'on' : ''}`} onClick={() => setMode(Date.now() % 1e9)}>{mode !== 'daily' ? 'New practice round' : 'Practice round'}</button>
        {saved.best > 0 && <span className="small muted">Best: {saved.best}/8 · Daily streak: {streak(saved.days, day)}</span>}
      </div>
      {!quiz ? <Skeleton rows={3} h={70} /> : quiz.length < 4 ? <div className="card empty">Not enough league history loaded to write a quiz yet.</div>
        : <Quiz key={String(mode)} qs={quiz} daily={mode === 'daily'} done={playedToday} onFinish={(score) => {
          const s = load(); if (mode === 'daily' && s.days[day] == null) s.days[day] = score; s.best = Math.max(s.best, score); save(s); setSaved(s);
        }} day={day} />}
      {mode === 'daily' && <LeagueBoard day={day} mine={playedToday} />}
    </>
  );
}

/** Today's league scores (each owner's first try of the day) and the last 30 days' leaders. */
const SENT = 'gldl.trivia.sent';
function LeagueBoard({ day, mine }: { day: string; mine?: number }) {
  const { member } = useAuth();
  const live = backendReady && !isFixtureMode();
  const [b, setB] = useState<TriviaBoard | null>(null);
  const [off, setOff] = useState(false);
  const [span, setSpan] = useState<'30' | 'all'>('30');
  useEffect(() => {
    if (!live) return;
    let alive = true;
    const key = member ? `${member.id}|${day}` : '';
    let sent: string[] = []; try { sent = JSON.parse(localStorage.getItem(SENT) ?? '[]') as string[]; } catch { /* storage blocked */ }
    const send = member && mine != null && !sent.includes(key)
      ? api.submitTrivia(day, mine).then(() => { try { localStorage.setItem(SENT, JSON.stringify([...sent.slice(-40), key])); } catch { /* storage blocked */ } })
      : Promise.resolve();
    send.catch(() => {}).then(() => api.triviaBoard(day)).then((x) => { if (alive) setB(x); }, () => { if (alive) setOff(true); });
    return () => { alive = false; };
  }, [live, member?.id, day, mine]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!live) return <section className="tb-wrap"><h2 className="ww-h">Today in the league</h2><p className="muted">On the league site, each owner’s first score of the day goes on a league board here.</p></section>;
  if (off || !b) return null; // before the database update, or still loading
  const me = member?.person_id;
  return (
    <section className="tb-wrap">
      <h2 className="ww-h">Today in the league</h2>
      {!b.day.length ? <p className="muted">No one has played today’s quiz yet.{mine == null ? ' Be the first.' : ''}</p> : (
        <ol className="tb-day">{b.day.map((r, i) => <li key={r.person_id} className={r.person_id === me ? 'me' : ''}><span className="tb-rk">{i > 0 && b.day[i - 1].score === r.score ? '' : i + 1}</span><span className="tb-nm">{r.name}</span><b>{r.score}/8</b></li>)}</ol>
      )}
      {member && mine == null && <p className="small muted">Play today’s quiz to add your score. Your first try is the one that counts.</p>}
      {!member && <p className="small muted"><Link to="/signin">Sign in</Link> to put your score on the board.</p>}
      {b.leaders.length > 0 && <>
        <div className="tb-hrow"><h3 className="tb-h">{span === 'all' ? 'All time' : 'Last 30 days'}</h3>
          {b.alltime && <div className="chips" role="tablist" aria-label="Board">{([['30', 'Last 30 days'], ['all', 'All time']] as const).map(([k, l]) => <button key={k} role="tab" aria-selected={span === k} className={`chip ${span === k ? 'on' : ''}`} onClick={() => setSpan(k)}>{l}</button>)}</div>}</div>
        <table className="tbl tb-lead"><thead><tr><th>Owner</th><th className="num">Days</th><th className="num">Right</th><th className="num">Perfect</th>{span === 'all' && <th className="num">Per day</th>}</tr></thead>
          <tbody>{(span === 'all' && b.alltime ? b.alltime : b.leaders).map((r) => <tr key={r.person_id} className={r.person_id === me ? 'me' : ''}><td>{r.name}</td><td className="num">{r.days}</td><td className="num"><b>{r.total}</b></td><td className="num">{r.perfect || '—'}</td>{span === 'all' && <td className="num">{(r.total / r.days).toFixed(1)}</td>}</tr>)}</tbody></table>
      </>}
    </section>
  );
}

function Quiz({ qs, daily, done, onFinish, day }: { qs: Question[]; daily: boolean; done?: number; onFinish: (score: number) => void; day: string }) {
  const [i, setI] = useState(0);
  const [picks, setPicks] = useState<number[]>([]);
  const q = qs[i];
  const picked = picks[i];
  const score = picks.filter((p, k) => p === qs[k].answer).length;
  const finished = picks.length === qs.length && picked != null && i === qs.length - 1;
  const choose = (k: number) => {
    if (picked != null) return;
    const next = [...picks]; next[i] = k; setPicks(next);
    if (next.length === qs.length && next.every((x) => x != null)) onFinish(next.filter((p, j) => p === qs[j].answer).length);
  };
  return (
    <section className="tq" aria-live="polite">
      {daily && done != null && picks.length === 0 && <p className="small muted">You scored {done}/8 on today’s quiz. Play it again for fun; your first score is the one that counts.</p>}
      <div className="tq-top"><span>Question {i + 1} of {qs.length}</span><span className="tq-dots" aria-hidden="true">{qs.map((x, k) => <i key={x.id} className={picks[k] == null ? '' : picks[k] === x.answer ? 'ok' : 'no'} />)}</span></div>
      <h2 className="tq-q">{q.q}</h2>
      <div className="tq-opts">{q.options.map((o, k) => {
        const state = picked == null ? '' : k === q.answer ? 'ok' : k === picked ? 'no' : 'dim';
        return <button key={o + k} type="button" className={`tq-o ${state}`} onClick={() => choose(k)} aria-pressed={picked === k} disabled={picked != null && state === 'dim'}><b>{'ABCD'[k]}</b><span>{o}</span></button>;
      })}</div>
      {picked != null && <div className={`tq-why ${picked === q.answer ? 'ok' : 'no'}`}><b>{picked === q.answer ? 'Right.' : 'Not quite.'}</b> {q.why}{q.to && <> <Link to={q.to}>See it ›</Link></>}</div>}
      {picked != null && !finished && <button type="button" className="btn" onClick={() => setI(i + 1)}>Next question ›</button>}
      {finished && (
        <div className="tq-end">
          <div className="tq-score"><b>{score}/{qs.length}</b><span>{score === qs.length ? 'Perfect. League historian.' : score >= 6 ? 'You know this league.' : score >= 4 ? 'Not bad.' : 'Time to read the Hall of Fame.'}</span></div>
          <ShareButton label="Share my score" make={() => ({ kicker: daily ? `GLDL trivia · ${day}` : 'GLDL trivia · practice', title: `${score} out of ${qs.length}`, stats: [{ value: `${score}/${qs.length}`, label: 'right' }, { value: `${Math.round((score / qs.length) * 100)}%`, label: 'score' }], note: daily ? 'Same questions for the whole league today.' : undefined, file: `GLDL trivia ${score} of ${qs.length}` })} />
        </div>
      )}
    </section>
  );
}
