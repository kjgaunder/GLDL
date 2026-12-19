// League calendar. All times are Eastern (America/Detroit).
// certainty: confirmed = date and time fixed; tentative = the rulebook marks it provisional;
// approximate = derived from the NFL calendar and not an exact kickoff or deadline.
// Officials: edit here (and, once the admin panel ships, override without code).

import type { BookVersion } from './seasonRules';
export type Certainty = 'confirmed' | 'tentative' | 'approximate';
export interface LeagueEvent {
  id: string;
  season: string; // league season the event belongs to (NFL season year)
  title: string;
  rule?: string;
  certainty: Certainty;
  // one of:
  date?: string; time?: string; // ET wall clock
  nfl?: { week: number; anchor: 'opening-day' | 'first-kickoff' | 'final-game-end' | 'wednesday-3am' };
  label?: string; // shown when no date is known
  note?: string;
  focus?: 'deadline' | 'game' | 'meeting' | 'draft' | 'lottery';
  book?: BookVersion; // rulebook the rule references point to (default 2027–28)
}

// NFL regular-season start (Thursday opener). Only verified seasons are listed.
// Thursday of NFL Week 1 (week boundaries are computed from it). 2026's opener was Wednesday, Sep 9.
export const NFL_OPENER: Record<string, string> = {
  '2026': '2026-09-10',
};

export const EVENTS: LeagueEvent[] = [
  // ---- 2026 season and 2026–27 offseason: dates from the 2026–27 calendar, rules from the current rulebook ----
  { id: '26-trade', season: '2026', title: 'Trade deadline (regular season ends)', rule: 'E2', certainty: 'confirmed', date: '2026-12-14', time: '23:59', focus: 'deadline' },
  { id: '26-w15', season: '2026', title: 'Wild Card and Toilet Bowl opening round', rule: 'F1–2', certainty: 'confirmed', date: '2026-12-17', time: '20:15', focus: 'game' },
  { id: '26-w17-waiver', season: '2026', title: 'Final waiver run', rule: 'E1', certainty: 'confirmed', date: '2026-12-23', time: '03:00', focus: 'deadline', note: 'Date from the 2026–27 calendar. The current E1 puts the final run on the Wednesday of Week 17 (Dec 30); flagged for officials.' },
  { id: '26-w16', season: '2026', title: 'Semifinals, placement games and Toilet Bowl Final', rule: 'F1–2', certainty: 'confirmed', date: '2026-12-24', time: '20:15', focus: 'game' },
  { id: '26-w17', season: '2026', title: 'Championship and third place', rule: 'F1', certainty: 'confirmed', date: '2026-12-31', time: '20:15', focus: 'game' },
  { id: '26-prize', season: '2026', title: 'Prize pool paid out (within two weeks of the Championship)', rule: 'F4', certainty: 'approximate', label: 'By about Jan 14, 2027' },
  { id: '26-lottery', season: '2026', title: 'Draft lottery, possible text vote and exit notices', rule: 'G1, A3–4', certainty: 'confirmed', date: '2027-02-14', time: '17:00', focus: 'lottery' },
  { id: '27-keepers', season: '2026', title: 'Keeper cuts and 2026 punishment due', rule: 'D2, B3', certainty: 'confirmed', date: '2027-06-30', time: '23:59', focus: 'deadline' },
  // ---- 2027–28 (rulebook calendar) ----
  { id: '27-proposals', season: '2027', title: 'Proposal deadline', rule: 'A4', certainty: 'tentative', date: '2027-08-01', time: '23:59', focus: 'deadline' },
  { id: '27-posted', season: '2027', title: 'Rule proposals posted', rule: 'A4', certainty: 'tentative', date: '2027-08-04', time: '20:00' },
  { id: '27-meeting', season: '2027', title: 'Annual meeting and fees', rule: 'B1', certainty: 'tentative', date: '2027-08-07', time: '16:00', focus: 'meeting' },
  { id: '27-draft', season: '2027', title: 'League draft', rule: 'G3', certainty: 'tentative', date: '2027-08-07', time: '18:00', focus: 'draft' },
  { id: '27-schedule', season: '2027', title: 'Schedule release (target)', rule: 'B1', certainty: 'tentative', date: '2027-08-07', time: '20:00' },
  { id: '27-waiver1', season: '2027', title: 'First post-draft waiver run', rule: 'E1', certainty: 'tentative', date: '2027-08-11', time: '03:00', focus: 'deadline' },
  { id: '27-w1', season: '2027', title: 'Rivalry Week and in-season waivers begin', rule: 'C2, E1', certainty: 'approximate', nfl: { week: 1, anchor: 'opening-day' }, focus: 'game' },
  { id: '27-weds', season: '2027', title: 'In-season waiver claims process (every Wednesday)', rule: 'E1', certainty: 'confirmed', label: 'Wednesdays, 3 AM' },
  { id: '27-trade', season: '2027', title: 'Trade acceptance deadline', rule: 'E2', certainty: 'approximate', nfl: { week: 14, anchor: 'final-game-end' }, focus: 'deadline' },
  { id: '27-w15', season: '2027', title: 'Wild Card and losers bracket', rule: 'F1–2', certainty: 'approximate', nfl: { week: 15, anchor: 'first-kickoff' }, focus: 'game' },
  { id: '27-w16', season: '2027', title: 'Semifinals and Toilet Bowl Final', rule: 'F1–2', certainty: 'approximate', nfl: { week: 16, anchor: 'first-kickoff' }, focus: 'game' },
  { id: '27-w17-waiver', season: '2027', title: 'Final waiver run', rule: 'E1', certainty: 'approximate', nfl: { week: 17, anchor: 'wednesday-3am' }, focus: 'deadline' },
  { id: '27-w17', season: '2027', title: 'Championship and third place', rule: 'F1', certainty: 'approximate', nfl: { week: 17, anchor: 'first-kickoff' }, focus: 'game' },
  { id: '27-lottery', season: '2027', title: 'Lottery, possible text vote and exit notices', rule: 'G1, A3–4', certainty: 'approximate', label: 'Super Bowl Sunday 2028, 5 PM', focus: 'lottery' },
  { id: '28-keepers', season: '2027', title: 'Keeper cuts and punishment due', rule: 'D2, B3', certainty: 'confirmed', date: '2028-06-30', time: '23:59', focus: 'deadline' },
];
