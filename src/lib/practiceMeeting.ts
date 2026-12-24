// Practice meeting (Dec 2026). A rehearsal of meeting mode that runs entirely on this device: it never reads from or
// writes to the league's database, so nothing in it can change a real vote, punishment round, schedule or stage.
// The rules below mirror the database functions in supabase/SETUP.sql one for one (close_ballot, cast_rule_vote,
// start_punishment_round1, cast_punishment_votes, advance_punishment, record_madden_winner, reveal_schedule_week),
// so what a practice run does is what the real night does. Every item in it is a labelled placeholder, never a real
// proposal: real punishment ideas stay hidden until the officials reveal them.
import type { Ballot, MeetingRow, Proposal, PunishmentState } from './backend';

export interface PracticeTeam { id: string; label: string; people: { id: string; name: string }[] }
type Choice = 'a' | 'b';
interface PBallot { id: string; title: string; description: string; kind: Ballot['kind']; option_a: string; option_b: string; status: Ballot['status']; choices: Record<string, Choice>; result: Ballot['result'] }
export interface PracticeState {
  v: 1;
  stage: string;
  /** the manager you are voting as */
  as: string;
  rules: { id: string; title: string; body: string }[];
  punishments: { id: string; title: string; body: string }[];
  ballots: PBallot[];
  revealed: boolean;
  pun: { stage: 'closed' | 'round1' | 'round2' | 'round3' | 'done'; candidates: string[]; advanced: string[]; eliminated: string | null; finalists: string[]; nfl_teams: Record<string, string> | null; winner: string | null; tally: Record<string, Record<string, number>>; tiebreaks: unknown[]; votes: Record<number, Record<string, string[]>> };
  weeks: [string, string][][];
  revealedWeeks: number;
}
export type Rng = () => number;
const NFL = ['ARI', 'ATL', 'BAL', 'BUF', 'CAR', 'CHI', 'CIN', 'CLE', 'DAL', 'DEN', 'DET', 'GB', 'HOU', 'IND', 'JAX', 'KC', 'LAC', 'LAR', 'LV', 'MIA', 'MIN', 'NE', 'NO', 'NYG', 'NYJ', 'PHI', 'PIT', 'SEA', 'SF', 'TB', 'TEN', 'WAS'];
const pick = <T,>(xs: T[], rng: Rng) => xs[Math.min(xs.length - 1, Math.floor(rng() * xs.length))];

/** A 14-week practice schedule: a plain round robin of the league's teams, repeated. It is a stand-in, not next season's schedule. */
export function practiceWeeks(ids: string[], weeks = 14): [string, string][][] {
  const t = ids.length % 2 ? [...ids, ''] : [...ids], n = t.length, out: [string, string][][] = [];
  if (n < 2) return out;
  for (let w = 0; w < weeks; w++) {
    const r = w % (n - 1), rot = [t[0], ...t.slice(1).map((_, i) => t[1 + ((i + r) % (n - 1))])];
    out.push(Array.from({ length: n / 2 }, (_, i) => [rot[i], rot[n - 1 - i]] as [string, string]).filter(([a, b]) => a && b));
  }
  return out;
}

export function newPractice(teams: PracticeTeam[]): PracticeState {
  const b = (id: string, title: string, description: string, kind: Ballot['kind'], option_a: string, option_b: string): PBallot => ({ id, title, description, kind, option_a, option_b, status: 'draft', choices: {}, result: null });
  return {
    v: 1, stage: 'agenda', as: teams[0]?.people[0]?.id ?? '',
    rules: [
      { id: 'r1', title: 'Practice rule 1', body: 'A stand-in for a rule proposal. Pass or Fail; six Pass votes passes it.' },
      { id: 'r2', title: 'Practice rule 2', body: 'A second stand-in, so you can see one pass and one fail.' },
      { id: 'r3', title: 'Practice rule 3: option A or option B', body: 'A stand-in for a vote between two options. Six votes wins; 5–5 is settled by a coin flip.' },
    ],
    punishments: Array.from({ length: 6 }, (_, i) => ({ id: `p${i + 1}`, title: `Practice punishment ${i + 1}`, body: 'A stand-in for a punishment idea.' })),
    ballots: [b('b1', 'Practice rule 1', 'Pass or Fail', 'pass_fail', 'Pass', 'Fail'), b('b2', 'Practice rule 2', 'Pass or Fail', 'pass_fail', 'Pass', 'Fail'), b('b3', 'Practice rule 3: option A or option B', 'Two options', 'two_options', 'Option A', 'Option B')],
    revealed: false,
    pun: { stage: 'closed', candidates: [], advanced: [], eliminated: null, finalists: [], nfl_teams: null, winner: null, tally: {}, tiebreaks: [], votes: { 1: {}, 2: {} } },
    weeks: practiceWeeks(teams.map((t) => t.id)), revealedWeeks: 0,
  };
}

const teamOf = (teams: PracticeTeam[], person: string) => teams.find((t) => t.people.some((p) => p.id === person));
const managers = (teams: PracticeTeam[]) => teams.flatMap((t) => t.people);
const copy = (s: PracticeState): PracticeState => JSON.parse(JSON.stringify(s)) as PracticeState;

// ---------- what each screen reads ----------
export const meetingRow = (s: PracticeState): MeetingRow => ({ season: 'practice', active: true, stage: s.stage, current: {}, punishments_revealed: s.revealed, updated_at: '' });
export const proposalRows = (s: PracticeState): Proposal[] => [
  ...s.rules.map((r) => ({ id: r.id, kind: 'rule' as const, source: 'official' as const, title: r.title, body: r.body, status: 'published', created_at: '', author: 'Practice', mine: false })),
  ...(s.revealed ? s.punishments.map((p) => ({ id: p.id, kind: 'punishment' as const, source: 'official' as const, title: p.title, body: p.body, status: 'published', created_at: '', author: null, mine: false })) : []),
];
/** Ballots the way the real summary gives them: how many teams have voted, never a running total, the result only once closed. */
export const ballotRows = (s: PracticeState, teams: PracticeTeam[]): Ballot[] => { const mine = teamOf(teams, s.as)?.id; return s.ballots.map((b) => ({ id: b.id, title: b.title, description: b.description, kind: b.kind, option_a: b.option_a, option_b: b.option_b, status: b.status, text_vote: false, teams_voted: Object.keys(b.choices).length, my_team_voted: !!mine && mine in b.choices, result: b.status === 'closed' ? b.result : null })); };
export function punishmentRow(s: PracticeState): PunishmentState | null {
  if (s.pun.stage === 'closed') return null; // no round yet, exactly as the database answers before Round 1
  const { votes, ...round } = s.pun, open = round.stage === 'round1' || round.stage === 'round2';
  return {
    round: { ...round, tally: open ? undefined : round.tally },
    proposals: s.punishments.filter((p) => s.pun.candidates.includes(p.id)),
    voted: [1, 2].filter((r) => s.as in (votes[r] ?? {})),
    voters: Object.fromEntries([1, 2].filter((r) => Object.keys(votes[r] ?? {}).length).map((r) => [r, Object.keys(votes[r]).length])),
  } as PunishmentState;
}
export const scheduleRow = (s: PracticeState) => ({ id: 'practice', revealed_weeks: s.revealedWeeks, weeks: s.weeks, published_at: '' });

// ---------- what each button does (each returns a new state, or throws the message the database would) ----------
export const setStage = (s: PracticeState, stage: string): PracticeState => ({ ...copy(s), stage });
export const voteAs = (s: PracticeState, person: string): PracticeState => ({ ...copy(s), as: person });
export function setBallot(s: PracticeState, id: string, status: 'draft' | 'advance' | 'open'): PracticeState {
  const n = copy(s), b = n.ballots.find((x) => x.id === id);
  if (!b) throw new Error('No such vote');
  if (b.status === 'closed') throw new Error('That vote is closed');
  b.status = status; return n;
}
export function castVote(s: PracticeState, teams: PracticeTeam[], id: string, choice: Choice): PracticeState {
  const n = copy(s), b = n.ballots.find((x) => x.id === id), team = teamOf(teams, s.as);
  if (!b || !team) throw new Error('No such vote');
  if (b.status !== 'open' && b.status !== 'advance') throw new Error('This vote is not open');
  if (team.id in b.choices) throw new Error('Your team has already voted'); // one vote a team: co-managers share it
  b.choices[team.id] = choice; return n;
}
/** Six of ten decides. Pass/Fail: six Pass votes passes. Two options: six wins, 5–5 is a coin flip, anything else is no decision. */
export function closeBallot(s: PracticeState, id: string, rng: Rng = Math.random): PracticeState {
  const n = copy(s), b = n.ballots.find((x) => x.id === id);
  if (!b) throw new Error('No such vote');
  if (b.status === 'closed') return n;
  const a = Object.values(b.choices).filter((c) => c === 'a').length, bb = Object.values(b.choices).filter((c) => c === 'b').length;
  let outcome: string, flip: string | null = null;
  if (b.kind === 'pass_fail') outcome = a >= 6 ? 'passed' : 'failed';
  else if (a >= 6) outcome = 'a';
  else if (bb >= 6) outcome = 'b';
  else if (a === 5 && bb === 5) { flip = rng() < 0.5 ? 'a' : 'b'; outcome = flip; }
  else outcome = 'no_decision';
  b.status = 'closed'; b.result = { a, b: bb, votes: a + bb, outcome, coin_flip: flip } as Ballot['result'];
  return n;
}
export const revealPunishments = (s: PracticeState): PracticeState => ({ ...copy(s), revealed: true });
export function startRound1(s: PracticeState): PracticeState {
  const n = copy(s);
  if (n.punishments.length < 3) throw new Error('At least three eligible punishment proposals are needed');
  if (n.pun.stage !== 'closed') throw new Error('Punishment selection already started');
  n.pun = { ...n.pun, stage: 'round1', candidates: n.punishments.map((p) => p.id) }; n.revealed = true; return n;
}
export function castPunishment(s: PracticeState, ids: string[]): PracticeState {
  const n = copy(s), st = n.pun.stage;
  if (st !== 'round1' && st !== 'round2') throw new Error('No punishment vote is open');
  const rnd = st === 'round1' ? 1 : 2, need = rnd === 1 ? 3 : 1;
  if (ids.length !== need) throw new Error(`Cast exactly ${need} vote(s) this round`);
  if (rnd === 1 && new Set(ids).size !== need) throw new Error(`Choose ${need} different proposals`);
  for (const x of ids) { if (rnd === 1 && !n.pun.candidates.includes(x)) throw new Error('Not a candidate'); if (rnd === 2 && !n.pun.advanced.includes(x)) throw new Error('Not a finalist'); }
  if (s.as in n.pun.votes[rnd]) throw new Error('You already voted this round');
  n.pun.votes[rnd][s.as] = ids; return n;
}
/** Round 1: the top three advance. Round 2: the one with the most votes is out. A tie at the cut is drawn at random. */
export function advancePunishment(s: PracticeState, rng: Rng = Math.random): PracticeState {
  const n = copy(s), p = n.pun, count = (rnd: number, pool: string[]) => Object.fromEntries(pool.map((c) => [c, Object.values(p.votes[rnd]).flat().filter((x) => x === c).length]));
  if (p.stage === 'round1') {
    const vt = count(1, p.candidates), picked: string[] = [];
    while (picked.length < 3) {
      const left = p.candidates.filter((c) => !picked.includes(c)), cutoff = Math.max(...left.map((c) => vt[c])), tied = left.filter((c) => vt[c] === cutoff);
      if (picked.length + tied.length <= 3) picked.push(...tied);
      else { const draw = pick(tied, rng); p.tiebreaks.push({ round: 1, tied, drawn: draw }); picked.push(draw); }
    }
    p.stage = 'round2'; p.advanced = picked; p.tally = { round1: vt };
  } else if (p.stage === 'round2') {
    const vt = count(2, p.advanced), cutoff = Math.max(...p.advanced.map((c) => vt[c])), tied = p.advanced.filter((c) => vt[c] === cutoff);
    const out = tied.length === 1 ? tied[0] : pick(tied, rng);
    if (tied.length > 1) p.tiebreaks.push({ round: 2, tied, drawn: out });
    const left = p.advanced.filter((c) => c !== out), t1 = pick(NFL, rng); let t2 = pick(NFL, rng);
    for (let i = 0; t2 === t1 && i < 64; i++) t2 = pick(NFL, rng);
    if (t2 === t1) t2 = NFL[(NFL.indexOf(t1) + 1) % NFL.length];
    p.stage = 'round3'; p.eliminated = out; p.finalists = left; p.nfl_teams = { [left[0]]: t1, [left[1]]: t2 }; p.tally = { ...p.tally, round2: vt };
  } else throw new Error('Nothing to advance');
  return n;
}
export function maddenWinner(s: PracticeState, id: string): PracticeState {
  const n = copy(s);
  if (n.pun.stage !== 'round3' || !n.pun.finalists.includes(id)) throw new Error('Record the winner of round 3 only');
  n.pun.stage = 'done'; n.pun.winner = id; return n;
}
export const revealWeeks = (s: PracticeState, weeks: number): PracticeState => ({ ...copy(s), revealedWeeks: Math.max(0, Math.min(14, weeks)) });

/** Practice only: everyone who hasn't voted yet votes at random, so you don't have to tap through all of them every time. */
export function fillRest(s: PracticeState, teams: PracticeTeam[], rng: Rng = Math.random): PracticeState {
  let n = copy(s); const me = s.as;
  for (const b of n.ballots) if (b.status === 'open' || b.status === 'advance') for (const t of teams) if (!(t.id in b.choices)) b.choices[t.id] = rng() < 0.5 ? 'a' : 'b';
  const st = n.pun.stage;
  if (st === 'round1' || st === 'round2') {
    const rnd = st === 'round1' ? 1 : 2, pool = rnd === 1 ? n.pun.candidates : n.pun.advanced, need = rnd === 1 ? 3 : 1;
    for (const m of managers(teams)) if (!(m.id in n.pun.votes[rnd])) { const left = [...pool], ids: string[] = []; while (ids.length < need && left.length) ids.push(left.splice(Math.min(left.length - 1, Math.floor(rng() * left.length)), 1)[0]); n = castPunishment({ ...n, as: m.id }, ids); }
  }
  return { ...n, as: me };
}

// ---------- kept on this device only ----------
const KEY = 'gldl.practice.meeting';
export function loadPractice(teams: PracticeTeam[]): PracticeState {
  try { const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as PracticeState | null; if (s?.v === 1 && managers(teams).some((m) => m.id === s.as)) return s; } catch { /* private mode */ }
  return newPractice(teams);
}
export function savePractice(s: PracticeState) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode */ } }
