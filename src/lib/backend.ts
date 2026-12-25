// Supabase client and every server action the site calls. The anon key is public by design; all
// permissions are enforced in Postgres (see supabase/migrations). No service key ever ships here.
import type { Session, SupabaseClient } from '@supabase/supabase-js';
import { isFixtureMode } from './fixtures';

const clean = (v: unknown) => (typeof v === 'string' ? v.trim().replace(/^['"]|['"]$/g, '').replace(/\/+$/, '') || undefined : undefined); // tolerate stray spaces, quotes or a trailing slash pasted into Netlify
const url = clean(import.meta.env.VITE_SUPABASE_URL);
const key = clean(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY) ?? clean(import.meta.env.VITE_SUPABASE_ANON_KEY); // publishable key (sb_publishable_…) or a legacy anon key
export const backendReady = !!(url && key) && !isFixtureMode();
export type { Session };

// The database library is the site's largest download, so it loads on first use instead of before the first screen
// (Dec 2026). Sign-in state is read from this device first (lib/auth), so nobody waits on it to see the site.
let client: SupabaseClient | null = null;
let loading: Promise<SupabaseClient> | null = null;
/** The Supabase client, loading the library the first time it is asked for. */
export function db(): Promise<SupabaseClient> {
  if (!backendReady) return Promise.reject(new Error('The shared database is not connected yet.'));
  if (client) return Promise.resolve(client);
  return (loading ??= import('@supabase/supabase-js').then(({ createClient }) => (client = createClient(url!, key!, { auth: { persistSession: true, detectSessionInUrl: true } })))
    .catch((e) => { loading = null; throw new Error(`Couldn’t load the sign-in service (${(e as Error).message ?? e}). Check the connection and reload.`); }));
}
/** The client if it has already loaded (for clean-up code that can't wait). */
export const loadedDb = () => client;
/** True when the address holds a sign-in hand-off from Supabase (an email link), which the library must read before the page changes it. */
export const authInUrl = () => { try { return /(access_token|refresh_token|error_description)=/.test(location.hash) || /[?&]code=/.test(location.search); } catch { return false; } };

export interface KeeperRow { team_id: string; player_ids: string[]; status: 'draft' | 'submitted' | 'final'; updated_at: string; submitted_at: string | null; official_note: string | null; mine: boolean }
export interface RetireRow { id: string; member_name: string; team_id: string; reason: string | null; message: string | null; effective: string | null; status: 'pending' | 'withdrawn' | 'acknowledged' | 'completed' | 'declined'; created_at: string; reviewed_at: string | null; review_note: string | null; mine: boolean }
export interface SnapRow { pid: string; win: number; dyn: number; trade: number; rank: number | null; pos_rank: number | null; conf: string }
export interface Member { id: string; user_id: string; email: string; person_id: string; display_name: string; team_id: string; official_rank: 1 | 2 | 3 | null; active: boolean }

async function rpc<T>(fn: string, args: Record<string, unknown> = {}): Promise<T> {
  const sb = await db();
  const { data, error } = await sb.rpc(fn, args);
  if (error) throw new Error(error.message.replace(/^.*?ERROR:\s*/, ''));
  return data as T;
}
async function table<T>(name: string, q?: (b: ReturnType<SupabaseClient['from']>['select']) => unknown): Promise<T[]> {
  const sb = await db();
  const base = sb.from(name).select('*');
  const { data, error } = await ((q ? q(base as never) : base) as unknown as Promise<{ data: T[]; error: { message: string } | null }>);
  if (error) throw new Error(error.message);
  return data ?? [];
}

export interface Proposal { id: string; kind: 'rule' | 'punishment'; source: 'official' | 'public'; title: string; body: string; status: string; created_at: string; author: string | null; mine: boolean }
export interface Ballot { id: string; title: string; description: string; kind: 'pass_fail' | 'two_options'; option_a: string; option_b: string; status: 'draft' | 'advance' | 'open' | 'closed'; text_vote: boolean; teams_voted: number; my_team_voted: boolean; result: { a: number; b: number; votes: number; outcome: string; coin_flip: string | null } | null }
export interface LotteryRow { season: string; status: 'prepared' | 'locked' | 'drawn'; inputs: { picks: { pick_id: string; original_team: string; current_team: string; rank: number; base: number; bonus: number; entries: number; traded: boolean }[] }; flags: string[]; flags_cleared_note: string | null; /** when it draws itself (update 11; absent before it is run) */ draw_at?: string | null; locked_at: string | null; drawn_at: string | null; results: { slot: string; pick_id: string; original_team: string; current_team: string; entries: number; pool_total: number; ticket: number }[] | null }
export interface MeetingRow { season: string; active: boolean; stage: string; current: Record<string, unknown>; punishments_revealed: boolean; updated_at: string }
export interface PunishmentState { round: { stage: string; candidates: string[]; advanced: string[]; eliminated: string | null; finalists: string[]; nfl_teams: Record<string, string> | null; winner: string | null; tally?: Record<string, Record<string, number>>; tiebreaks: unknown[] }; proposals: { id: string; title: string; body: string }[] | null; voted: number[]; voters: Record<string, number> | null }
export interface CalendarOverride { event_id: string; season: string | null; title: string | null; date: string | null; time: string | null; certainty: 'confirmed' | 'tentative' | 'approximate' | null; note: string | null; hidden: boolean }
export interface Announcement { id: string; body: string; publish_at: string; expires_at: string | null }
/** One winner of a B2 award: the managers it goes to, and the player for player awards. */
export interface AwardWinner { people: string[]; player_id?: string; player?: string; team?: string }
export interface AwardRow { season: string; award: string; winners: AwardWinner[]; note: string | null; updated_at: string }
export interface PickLock { season: string; week: number; lock_at: string; source: 'official' | 'espn' }
export interface WeekPick { person_id: string; name: string; game: string; pick: number; mine: boolean }
export interface WeekPicks { lock_at: string | null; locked: boolean; pickers: number; picks: WeekPick[] }
export interface SeasonPick { person_id: string; name: string; week: number; game: string; pick: number }
/** keeping: players the team will not trade (update 9; absent before it is run). */
export interface TradeBlockRow { team_id: string; offering: string[]; wants: string[]; picks: boolean; note: string | null; updated_at: string; keeping?: string[] }
export interface TriviaBoard { day: { person_id: string; name: string; score: number }[]; leaders: { person_id: string; name: string; days: number; total: number; perfect: number }[]; alltime?: { person_id: string; name: string; days: number; total: number; perfect: number }[] }
export interface PushPrefs { announcements: boolean; matchup: boolean; picks: boolean }
export interface PushStatus { prefs: PushPrefs; last_ok_at: string | null; fails: number; sender: boolean }
export interface PushOverview { sender_url: string | null; devices: number; owners: number; waiting: number; recent: { kind: string; title: string; created_at: string; sent_at: string | null; result: { sent: number; failed: number } | null }[] }
export interface ProposalWindow { season: string; deadline: string; posted_at: string; meeting_at: string; tentative: boolean }

export const api = {
  // public
  settings: () => table<{ key: string; value: unknown }>('settings'),
  overrides: () => table<CalendarOverride>('calendar_overrides'),
  announcements: () => table<Announcement>('announcements'),
  windows: () => table<ProposalWindow>('proposal_windows'),
  usedPunishments: () => table<{ title: string; season: string }>('used_punishments'),
  lottery: (season: string) => table<LotteryRow>('lottery_draws', (b) => (b as unknown as { eq: (c: string, v: string) => unknown }).eq('season', season)),
  proposals: (season: string) => rpc<Proposal[]>('visible_proposals', { p_season: season }),
  submitPublic: (season: string, kind: string, title: string, body: string, name: string, honeypot: string, elapsedMs: number, client: string) =>
    rpc<string>('submit_public', { p_season: season, p_kind: kind, p_title: title, p_body: body, p_name: name, p_honeypot: honeypot, p_elapsed_ms: elapsedMs, p_client: client }),
  ballots: (season: string) => rpc<Ballot[]>('ballot_summary', { p_season: season }),
  schedule: (season: string) => rpc<{ id: string; revealed_weeks: number; weeks: [string, string][][]; published_at: string } | null>('published_schedule', { p_season: season }),
  // joining
  openSpots: () => rpc<{ person_id: string; display_name: string; team_id: string }[]>('open_spots', {}),
  claim: (code: string, person: string) => rpc<Member | null>('claim_member', { p_code: code, p_person: person }),
  // owners
  members: () => table<Member>('members'),
  meeting: (season: string) => table<MeetingRow>('meetings', (b) => (b as unknown as { eq: (c: string, v: string) => unknown }).eq('season', season)),
  submitProposal: (season: string, kind: string, title: string, body: string) => rpc<string>('submit_proposal', { p_season: season, p_kind: kind, p_title: title, p_body: body }),
  withdrawProposal: (id: string) => rpc<void>('withdraw_proposal', { p_id: id }),
  vote: (item: string, choice: 'a' | 'b') => rpc<void>('cast_rule_vote', { p_item: item, p_choice: choice }),
  turnout: (item: string) => rpc<{ team_id: string; via: string }[]>('ballot_turnout', { p_item: item }),
  punishment: (season: string) => rpc<PunishmentState | null>('punishment_state', { p_season: season }),
  punishmentVote: (season: string, ids: string[]) => rpc<void>('cast_punishment_votes', { p_season: season, p_proposals: ids }),
  // officials
  setSetting: (k: string, v: unknown) => rpc<void>('set_setting', { p_key: k, p_value: v }),
  upsertOverride: (o: CalendarOverride) => rpc<void>('upsert_calendar_override', { p_event_id: o.event_id, p_season: o.season, p_title: o.title, p_date: o.date, p_time: o.time, p_certainty: o.certainty, p_note: o.note, p_hidden: o.hidden }),
  announce: (body: string, publishAt: string | null, expiresAt: string | null) => rpc<string>('post_announcement', { p_body: body, p_publish_at: publishAt, p_expires_at: expiresAt }),
  deleteAnnouncement: (id: string) => rpc<void>('delete_announcement', { p_id: id }),
  setWindow: (season: string, deadline: string, posted: string, meeting: string, tentative: boolean) => rpc<void>('set_proposal_window', { p_season: season, p_deadline: deadline, p_posted: posted, p_meeting: meeting, p_tentative: tentative }),
  setJoinCode: (code: string) => rpc<void>('set_join_code', { p_code: code }),
  unlink: (member: string) => rpc<void>('unlink_member', { p_member: member }),
  setEmail: (member: string, email: string) => rpc<void>('set_member_email', { p_member: member, p_email: email }),
  moderate: (id: string, publish: boolean) => rpc<void>('moderate_public', { p_id: id, p_publish: publish }),
  createBallot: (season: string, title: string, description: string, kind: string, a: string, b: string, proposal: string | null, textVote: boolean) =>
    rpc<string>('create_ballot_item', { p_season: season, p_title: title, p_description: description, p_kind: kind, p_option_a: a, p_option_b: b, p_proposal: proposal, p_text_vote: textVote }),
  ballotStatus: (item: string, status: string) => rpc<void>('set_ballot_status', { p_item: item, p_status: status }),
  manualVote: (item: string, team: string, choice: 'a' | 'b') => rpc<void>('record_manual_vote', { p_item: item, p_team: team, p_choice: choice }),
  closeBallot: (item: string) => rpc<Ballot['result']>('close_ballot', { p_item: item }),
  /** Officials: take a vote off the vote screen for good, with any votes cast on it (database update 10). */
  removeBallot: (item: string) => rpc<void>('remove_ballot_item', { p_item: item }).catch((e: Error) => { throw /remove_ballot_item|schema cache|could not find the function/i.test(e.message) ? new Error('Removing a vote needs database update 10. Run it in Supabase, then try again.') : e; }),
  startPunishment: (season: string) => rpc<string[]>('start_punishment_round1', { p_season: season }),
  advancePunishment: (season: string) => rpc<unknown>('advance_punishment', { p_season: season }),
  maddenWinner: (season: string, proposal: string) => rpc<void>('record_madden_winner', { p_season: season, p_proposal: proposal }),
  setMeeting: (season: string, active: boolean | null, stage: string | null, current: Record<string, unknown> | null) => rpc<void>('set_meeting', { p_season: season, p_active: active, p_stage: stage, p_current: current }),
  revealPunishments: (season: string) => rpc<void>('reveal_punishments', { p_season: season }),
  lotteryPrepare: (season: string, inputs: unknown, flags: string[]) => rpc<void>('lottery_prepare', { p_season: season, p_inputs: inputs, p_flags: flags }),
  lotteryClearFlags: (season: string, note: string) => rpc<void>('lottery_clear_flags', { p_season: season, p_note: note }),
  lotteryLock: (season: string) => rpc<void>('lottery_lock', { p_season: season }),
  lotteryUnlock: (season: string, reason: string) => rpc<void>('lottery_unlock', { p_season: season, p_reason: reason }),
  // password reset codes
  issueReset: (member: string) => rpc<string>('issue_password_reset', { p_member: member }),
  redeemReset: (email: string, code: string, pw: string) => rpc<boolean>('redeem_password_reset', { p_email: email, p_code: code, p_new_password: pw }),
  // keepers
  keeperDeadline: (season: string) => rpc<string>('keeper_deadline', { p_season: season }),
  saveKeepers: (season: string, players: string[], submit: boolean) => rpc<void>('save_keepers', { p_season: season, p_players: players, p_submit: submit }),
  keepers: (season: string) => rpc<KeeperRow[]>('visible_keepers', { p_season: season }),
  officialKeepers: (season: string, team: string, players: string[], status: string, note: string) => rpc<void>('official_set_keepers', { p_season: season, p_team: team, p_players: players, p_status: status, p_note: note }),
  // retirement
  requestRetire: (reason: string, message: string, effective: string) => rpc<string>('request_retire', { p_reason: reason, p_message: message, p_effective: effective }),
  withdrawRetire: (id: string) => rpc<void>('withdraw_retire', { p_id: id }),
  retireRequests: () => rpc<RetireRow[]>('visible_retire_requests', {}),
  saveValueSnapshot: (model: string, rows: SnapRow[]) => rpc<number>('save_value_snapshot', { p_model: model, p_rows: rows }),
  saveRebuiltSnapshot: (day: string, model: string, rows: SnapRow[]) => rpc<number>('save_rebuilt_snapshot', { p_day: day, p_model: model, p_rows: rows }),
  rebuiltDays: (model: string) => rpc<string[]>('rebuilt_days', { p_model: model }),
  snapshotExists: (model: string) => rpc<boolean>('snapshot_exists', { p_model: model }),
  valueHistory: (pid: string) => rpc<(SnapRow & { day: string; model: string })[]>('value_history', { p_pid: pid }),
  valueChanges: (days: number, model: string) => rpc<{ pid: string; trade_now: number; trade_then: number; day_then: string }[]>('value_changes', { p_days: days, p_model: model }),
  reviewRetire: (id: string, status: string, note: string) => rpc<void>('review_retire', { p_id: id, p_status: status, p_note: note }),
  /** When the locked lottery draws itself; null = wait for the button (database update 11). */
  lotterySetTime: (season: string, at: string | null) => rpc<void>('lottery_set_time', { p_season: season, p_at: at }).catch((e: Error) => { throw /schema cache|could not find the function/i.test(e.message) ? new Error('The automatic draw needs database update 11. Run it in Supabase, then set the time again. Until then, use the button to draw.') : e; }),
  lotteryDrawDue: (season: string) => rpc<boolean>('lottery_draw_due', { p_season: season }),
  lotteryDraw: (season: string) => rpc<LotteryRow['results']>('lottery_draw', { p_season: season }),
  validateSchedule: (weeks: unknown, minGap: number) => rpc<string[]>('validate_schedule', { p_weeks: weeks, p_min_gap: minGap }),
  saveSchedule: (season: string, weeks: unknown, minGap: number) => rpc<string>('save_schedule', { p_season: season, p_weeks: weeks, p_min_gap: minGap }),
  publishSchedule: (id: string) => rpc<void>('publish_schedule', { p_id: id }),
  revealWeeks: (season: string, weeks: number) => rpc<number>('reveal_schedule_week', { p_season: season, p_weeks: weeks }),
  draftSchedules: (season: string) => table<{ id: string; season: string; status: string; created_at: string; weeks: [string, string][][] }>('schedules', (b) => (b as unknown as { eq: (c: string, v: string) => unknown }).eq('season', season)),
  // award winners (B2), recorded by officials
  awards: () => table<AwardRow>('award_winners'),
  setAward: (season: string, award: string, winners: AwardWinner[], note: string | null) => rpc<void>('set_award_winners', { p_season: season, p_award: award, p_winners: winners, p_note: note }),
  // weekly picks
  pickLocks: (season: string) => table<PickLock>('pick_locks', (b) => (b as unknown as { eq: (c: string, v: string) => unknown }).eq('season', season)),
  weekPicks: (season: string, week: number) => rpc<WeekPicks>('week_picks', { p_season: season, p_week: week }),
  seasonPicks: (season: string) => rpc<SeasonPick[]>('season_picks', { p_season: season }),
  submitPick: (season: string, week: number, game: string, pick: number | null) => rpc<void>('submit_pick', { p_season: season, p_week: week, p_game: game, p_pick: pick }),
  setPickLocks: (season: string, locks: { week: number; lock_at: string }[]) => rpc<number>('set_pick_locks', { p_season: season, p_locks: locks }),
  // league trivia scores (today's quiz is the same for everyone; the first score of the day counts)
  submitTrivia: (day: string, score: number) => rpc<void>('submit_trivia', { p_day: day, p_score: score }),
  triviaBoard: (day: string) => rpc<TriviaBoard>('trivia_board', { p_day: day }),
  // trade block: each team's players it would move and what it wants
  tradeBlocks: () => table<TradeBlockRow>('trade_block'),
  setTradeBlock: (offering: string[], wants: string[], picks: boolean, note: string | null, keeping?: string[]) => rpc<void>('set_trade_block', { p_offering: offering, p_wants: wants, p_picks: picks, p_note: note, ...(keeping ? { p_keeping: keeping } : {}) }),
  // phone alerts
  savePush: (endpoint: string, p256dh: string, auth: string, prefs: PushPrefs, leagueId: string | null, rosterId: number | null) =>
    rpc<void>('save_push', { p_endpoint: endpoint, p_p256dh: p256dh, p_auth: auth, p_prefs: prefs, p_league_id: leagueId, p_roster_id: rosterId }),
  removePush: (endpoint: string) => rpc<void>('remove_push', { p_endpoint: endpoint }),
  pushStatus: (endpoint: string) => rpc<PushStatus | null>('push_status', { p_endpoint: endpoint }),
  pushTest: () => rpc<void>('push_test', {}),
  setPushTarget: (url: string, key: string) => rpc<void>('set_push_target', { p_url: url, p_key: key }),
  pushOverview: () => rpc<PushOverview>('push_overview', {}),
};

/** Map a site team (people) to the database team id. */
export const teamIdFor = (people: string[]) => (people.includes('curtis-elliot') || people.includes('josiah-goff') ? 'curtis-josiah' : people[0]);

export function clientId() {
  try { let v = localStorage.getItem('gldl.client'); if (!v) { v = crypto.randomUUID(); localStorage.setItem('gldl.client', v); } return v; } catch { return 'na'; }
}
