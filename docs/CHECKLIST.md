# GLDL update checklist (Dec 19, 2026 request)

Status: [x] done and verified · [~] partly done (see note) · [ ] not started · [!] blocked (reason)

## Phase 1 — bugs and rule corrections
- [x] 1 Matchup cards: side-by-side, per-team "chance to win" bound to roster id, final result, unavailable projections; regression tests for swapped order, ties, long names
- [x] 2 Remove FAAB/bid info everywhere
- [x] 2 Brackets link fix + dedicated Brackets page (season select, all bracket types, specific game names)
- [x] 9 "6 of 5 QBs": explain denominator, remove misleading ratio, duplicate-player audit
- [x] 17 Traded lottery pick = base entries only, no bonus; "Traded pick · Base entries only" wording; tests
- [x] 18 Remove Lottery Day text voting everywhere
- [x] 18 Add dispute rule: if all three officials are involved, league-wide vote decides
- [x] 2 July 5, 2022 commissioner adds = roster imports, excluded from analytics
- [x] 2 2026 pre-draft administrative pick moves: investigate, exclude verified ones, flag uncertain
- [x] 3 Rookie eligibility by NFL season (Geno Smith regression); show tied award winners
- [x] 5 Score records recalculated at full precision, top 5+, Kyle 2026 closest game check
- [x] 5 All-time standings default to current owners; former/all filters
- [x] 1 View All Transactions button under Latest Moves
- [x] 2 Points That Counted: rename, explain, default current season, combinable filters, Curtis/Josiah shared team counted once
- [x] 4 Most Titles shows all tied leaders (Josh)
- [x] 16 Trophy room: 2022 co-champions explanation

## Phase 2 — standings, scores, records
- [x] 1/2 Expanded standings: W-L-T, win%, PF, PA, Max PF, Max PA, diff, PPG, bench points, efficiency, streak, division record; expandable on Home
- [x] 2 Weekly scoring chart: more colors, legend, actual vs max lineup toggle, explanations
- [x] 5 Scores explorer: ranges (week, season, first/last 7, regular, playoffs, custom, all-time), upsets, bench mistakes
- [x] 5 Head-to-head simplified with two selectors and full breakdown
- [x] 5 Record Book: View More on every category, winner/loser labels
- [x] 5 Transactions: value toggle, search, filters, sorting
- [x] 1 Home header: next event card linking to calendar entry, calendar button, refresh info at bottom
- [x] 1 Home bracket without scores + payouts; weekly awards explained and expanded
- [x] 4 Historical standings expanded; 2025 title run audit; Trade That Paid Off Most full detail

## Phase 3 — trades, drafts, values, players, rosters, trade lab
- [x] 6 Trade list/tree selection fix; filters/sorting; values then vs now; leaderboards; tree modes; methodology
- [x] 7 Draft classes comparison across years; hit/steal/bust definitions
- [~] 8 Dynasty value model rework; rankings with paging; ROOKIE tags; player profiles with 5 seasons and charts; snapshots — all done except saved value snapshots over time (needs a server table; not built)
- [x] 9 Team strength recalculated (win-now and long-term); compare 2–4 teams
- [~] 10 Trade builder redesign; varied suggestions; pick values by round/slot with methodology — suggestions (3 kinds, variety rules) and pick methodology done; builder layout unchanged apart from multi-asset links
- [x] 2 Free agents (ownership % isn't published by Sleeper; 24-hour Sleeper adds/drops shown instead): FLEX/SUPERFLEX filters, last 3/5/8, rookie, value, ownership %, trends, matchup

## Phase 4 — officials, meeting, season analytics
- [x] 19 Central resettable test area (lottery, schedule, proposals, voting, punishments, meeting)
- [x] 2/3 Animated test voting; proposal and punishment workflow simulation
- [x] 19 Lottery lock inspection + safe unlock of accidental pre-draw lock; confirmations
- [x] 19 Official-initiated password reset
- [x] 19 Keepers live (max 20)
- [x] 20 Retire From League request workflow
- [x] 19 Dates editor: readable pickers, groups, explanations
- [x] 3/19 Expected opponents before schedule generation (4 div x2, rival x2, others x1 = 14)
- [x] 12 Power rankings by week with history chart
- [x] 13 Playoff odds rebuilt from weekly matchups through selected week (as-of selector uses only games through that week; later games are simulated)
- [ ] 14 What If depth — not started this round
- [ ] 15 Weekly recap rebuilt — not started this round (weekly awards were expanded instead)
- [ ] 11 News: real headlines, images, impact section — not started; player photos won't be used, so cards would use team/position styling
- [x] 17 Draft projections all 7 rounds; future pick filters
- [ ] 18 Rules visuals and interactive explanations — not started (rule text changes are done)

## Phase 5 — audit, performance, QA
- [~] 21 Centralized calculations reconciled across screens — shared modules now: standingsExtra (Max PF/PA, bench, division record), tradeStats (trade returns), values.assetValueNow (asset values), matchodds (win chances), scoreRecords (records), draftGrades. A full cross-screen audit is still to do.
- [~] 22 Performance, loading/failure/retry states, stale request protection — heavy data (player index, season stats) now loads only when a view needs it (expanded standings, value toggles); no new profiling done
- [x] 22 Regression tests for every reported failure (src/test/regressions.test.ts)

## Notes and next steps
- 2022 roster imports verified from Sleeper: 168 commissioner adds on 2022-07-05 (96 adds only, 72 with drops, none with picks). Classified as `import` (src/lib/moves.ts ROSTER_IMPORT) and excluded from manager-move analytics.
- 2026 administrative pick moves: Sleeper shows 14 pick-carrying transactions in 2026 leg 1, all real trades; the 40 commissioner transactions carry no picks. Nothing to exclude. A safeguard classifies any commissioner pick move as `admin_pick` and keeps it out of trade analytics.
- Closest 2026 game confirmed: Week 6, John Baird 143.00 – Kyle Gaunder 142.55 (0.45). Score records now label both teams.
- Server changes in supabase/migrations/20261220000003_officials.sql (UPDATE-3.sql for the live project): lottery traded-pick guard, lottery_unlock, password reset codes, keepers, retirement requests.
- 2025 title run audited against Sleeper weeks 14–17: Kyle beat Krager 376.76–306.86 (semifinal, weeks 14–15) and Ryan 399.14–232.90 (final, weeks 16–17); matches the history PDF. Regression test added. Found one discrepancy: Alex's 2025 PF is 2292.82 in the PDF and 2292.62 in Sleeper (flag pf-2025-alex).
- News images: player photos are not used (no headshots on the site). News cards use team and position styling instead.
- 2022 co-champions: explanation uses only the league's own records (history PDF designation, 2024 rulebook winner list, Sleeper score). The records don't say how the decision was made, so the site doesn't say.
