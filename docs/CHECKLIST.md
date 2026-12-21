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

## Round 2 (Dec 20, 2026) — one section at a time, confirmed by Kyle
- [x] A What could have been (/explore/whatif-rosters): draft, waiver wire, undo trades, better asks; points, value today, flipped games and titles. Tests in regressions.test.ts. Not checked against live data from the build machine (Sleeper isn't reachable there); check on the preview.
- [x] B Weekly recap rebuild (every season, mixed tone): /explore/recap — headline, scoreboard chart, Game of the Week, every game written up, awards, standouts, disappointments, lineup calls, power moves, playoff picture, moves, up next. Tests added.
- [x] C News with fantasy impact: real headlines and injury facts (empty updates suppressed), separate estimated impact (owner, best-lineup status, bench fallback, teammates, unowned waiver angle, top free agents), filters incl. My team, injured-starter summary. Tests added.
- [x] D What If simulator depth: /explore/whatif tabs — swap schedules grid, optimal lineups (everyone or one team), league median + all-play, flip one game, random schedules; playoff format toggle (actual / top 6 / top 4); gains/losses and playoff-field changes. Tests added.
- [x] E Trade builder (easy picking): team chips with badges, search per roster, position + Picks filters, sort, tap to add, removable "sends" chips with live totals, clear, ownership check drops assets no longer on the roster. Focus-safe search (side is its own component).
- [x] F Rules visuals: F1/F2 interactive bracket path by seed, G1 lottery calculator (finish, traded, live odds), G2 draft order diagram. Current rulebook only.
- [x] G Leftovers: trade tree (simple summary default, detailed tree with team colors, zoom, legend), player stat depth (position season stats, weekly form last 3/5/8 with sample size, high/low/median/swing), odds over the season chart (playoffs/bye, reconstructed per week), power rank reasons (one line per team).
- [~] H Player valuation overhaul — DONE: model v2 engine (src/lib/valuation.ts), three 0–10,000 ratings, waiver-line replacement from GLDL ownership, smooth age curves + retirement risk, six-season dynasty weights, prospect blend by games (same-position rank), injury availability (current season only) with trade floor, keeper-limit effect, tiers, confidence with reasons, drivers, rankings page redesign (rating toggle, filters, compare, movers), profile cards + keeper outlook + Add to Trade Calculator, daily Supabase snapshots + history chart + 30D change, picks on the Trade scale, trade-lab In context (best lineup + best 20), officials diagnostics, validation tests (fixtures). Later added: probability-weighted pick slots (unknown slot = average over the round) and verified-move markers on the value history chart. NOT DONE: external market feed (terms unverified), GLDL trade premiums (too few trades to fit), usage/snap/schedule inputs (Sleeper stat fields unverified). Lamar/Gibbs gap reproduced from the old formula and Sleeper's 2026 line for Lamar (5 games).
  Original brief: (Kyle's brief GLDL-Player-Valuation-Overhaul): three 0–10,000 ratings (Win-Now, Dynasty, Trade), keeper-limit effects, replacement benchmarks, prospect model, injuries, tiers, confidence, daily Supabase snapshots + history chart, rankings/profile redesign, market movers, picks on the same scale, trade calculator context, commissioner diagnostics. Start with the seven-player diagnosis (Lamar, Gibbs, Allen, Jefferson, Nabers, Goff, Fairbairn).
- [x] I Around the League — src/lib/seasonStories.ts (core, dead weight, weekly MVPs, close games, draft classes + grades, outlook labels); League → Around the League (league-wide tables + per-team season report); /wrapped/:season/:rid Season Wrapped (swipe, keys, pause, share link, "Season so far" while games remain, never posts); Home rotating highlights during the season; links from League chips, Team page, Explore hub and each season review. Outlook only for the current season (no dated rosters for old years). Draft grades use earlier GLDL drafts within ±3 picks once two earlier drafts exist, else scoring finish vs draft order; three-pick minimum. Tests: 0.45 margin, 10.00 excluded, close W = close L, four-start minimum, grades, full synthetic season invariants.
- [x] K Final pass (Dec 20, late): Dynasty Outlook counts future picks (half value, like bench depth) and lists picks owned; full Season Report on every Team page; Weekly MVPs card switches between this team and the whole league; close games name the opponent; trade builder adds Judge by Trade / Win-Now / Dynasty, swap sides, copy link, start over and a sticky verdict bar on desktop; fixed a bug where two filter changes in one tap kept only the last (trade lab team switch, Around the League, and other pages); cross-page consistency tests on the real 2026 snapshot (src/test/consistency.test.ts).
- [x] J Run-through (Dec 20): every route swept in fixture mode at phone and desktop widths — no script errors, no horizontal overflow, no NaN/undefined text. Home bracket scores back behind a "Show scores in brackets" switch (remembered per browser).

## Big cleanup (Dec 20, 2026, overnight)
- [x] Five bottom tabs: Home · League · Players · History · More (src/components/hubs.tsx is the one map of the site).
- [x] Tabbed hubs sharing one strip: League (Standings, Calendar, Teams), Scores & Records (Scores, Brackets, Score records, Record book), Season Insights (Around the League, Weekly recap, Power, Playoff odds, What If, What could have been), Players (Search, Values, Free agents, Rosters & strength, Started vs. bench, News), Trades (Every trade, Trade calculator, All moves), History (Seasons, All-time, Head-to-head, Managers, Draft classes), More (new page). Every old address still works; /history, /insights, /trades, /records redirect.
- [x] Removed duplicate link walls (League chips, History link cards, Players tiles), the trade lab's Past trades tab (same as Every trade), Home's weekly awards, deadline box, key dates and latest moves (each lives on its own page, linked from Home).
- [x] Home: greeting, next event, announcements, one Around-the-League highlight, this week's games or bracket, standings, links.
- [x] Long explanations collapse to one line with an ⓘ button (Fold in components/kit.tsx).
- [x] Trade breakdown replaces the trade tree page: per side, each item with lineup points for that team (picks through the player drafted), what happened to it, what it was flipped for, and the value still on the roster. The full chain of later trades is one tap away.
- [x] Values model 2.1: outside superflex dynasty market from RosterAudit.com (free public API, attribution shown wherever values appear; Netlify proxy in public/_redirects, Dynasty Dealer fallback) at 55% of Dynasty and Trade; players with no NFL team keep 15–30%; inactive = 0; healthy players who haven't played this season can't coast on old seasons. K/DEF stay model-only. Trade calculator package math discounts small throw-ins against the best asset in the deal.

## Walkthrough fixes (Dec 20, 2026, morning)
- [x] Home: news strip back; Around the League highlights expanded (top/low score, blowout, photo finish, upset, top starter, season high, streaks, clutch/heartbreak, toughest schedule) with prev/next; Championship and Toilet Bowl drawn as real brackets (components/BracketTree.tsx), also on the Brackets page.
- [x] Calendar list: grouped by month, color-coded by type with a legend, date blocks, past events hidden behind a button.
- [x] Team page: "Compare with another team" side by side. Projected awards on Around the League while the season is on. Intros on Record book and Score records.
- [x] Values 2.3: market share rises to 70–85% for players with little NFL history (rookies); tiers by league rank with Top Prospect / Prospect; player page shows one Value with This season / Long term meters and a plain sentence, details folded; kickers and defenses: only top 2 K and top 4 DEF keep a small trade value (≤600).
- [x] Player page: GLDL history plus the pick's own trades before he was drafted.
- [x] Trade calculator: any teams, 3+ team deals (?teams=&m=asset~to), per-asset destination, nets per team, roster-impact table for every team.
- [x] Free agents: one search row, filters folded. Keepers: tracker only (no submitting), likely keepers by long-term value.
- [x] Every plain results table sorts by tapping a header (lib/autoSort.ts); DataTables already did.
- [x] History: trophy room on top as cards; former managers (Josh) hidden in Most titles behind a button. Draft awards never go to K/DEF.
- [x] Draft center: lottery table leads with the pick's owner now; projected order names every pick (lottery slots by most entries) until results are exact; new Picks owned table.
- [x] The 2022 Sleeper "draft" is the startup roster load: treated as part of the import, so it no longer shows as a draft anywhere.
- [x] Team comparison finished: stats side by side, weekly scores chart, rosters by position with values, picks owned, both season reports.
- [x] 2026 supplemental draft (Feb 20, 2026, Colin / Curtis & Josiah / Creighton): commissioner moves in that window are labeled "Supplemental draft (held in person)", listed on Draft classes in Sleeper entry order, and never counted as manager moves.
- [x] Projected awards: projected finish for MVP (points per rostered week over the full season) and team totals at current pace while games remain.
- [x] Calendar month view redone (color chips by type, legend, Today button, tap a day for details). Player value meters are now ten colored squares with the number beside them.
- [x] Dec 20 late morning: trade sort as chips (scrolls to the list) with leaderboards folded; Picks owned by team (counts per round, sortable) or one round at a time in projected order; Season Wrapped compare (every team ranked on the current card, or one team side by side); What could have been waivers limited to same-position players who were truly free, plain-language cards for waivers and trades; Team strength shows QB/RB/WR/TE/K/DEF plus Starters and Backups ranks (K/DEF rated on this-season value); IR slot vs Sleeper injury designation labeled separately.
- [x] Head-to-head: every stat links to an all-teams view (/explore/h2h/all: record grid plus ranked lists). Used % bars sit under the number. Player weekly form shows each week's points and the average GLDL starter at his position. (Incoming prospects table later removed: Sleeper only lists players already in the NFL, not college players.) Manager pages filter to one season.

## Dec 20 extras batch
- [x] Search everything (magnifier in the header, or press / ): pages, managers, teams, players, trades
- [x] Daily value snapshot saved once a day when any signed-in member opens the site (not in test mode)
- [x] Rebuilt past values: Official panel → Settings → "Rebuild past values" (every regular-season week since 2022, GLDL model only, labeled rebuilt; dashed line on player value charts). Needs UPDATE-5.sql.
- [x] Meeting agenda builder (Meeting mode → Agenda): pulls rule proposals, open votes, punishment submissions; tick off, reorder, add items, print
- [x] Simple artwork: section header strips, trophy art in the trophy room, award badges, empty-state drawing (all in src/components/art.tsx so they can be swapped)
- [x] Dark mode checked on the new pages; search closes when you change pages
- [x] Game-day win odds were already on matchup cards ("% chance to win")
- [x] Numbers rounded to whole numbers across the site (scores, points, averages, ages, percentages). Two decimals only where rounding would hide the answer: two different scores that round to the same number, or a margin under one point. Luck, expected wins and lottery odds keep one decimal.
- [x] Number display: Whole numbers (default) / One decimal / Two decimals. Header button cycles 0 → .0 → .00; also More → Display. Extra decimals only where two different scores would look tied or a margin would show as 0. Saved per device.
- [x] Hand-drawn art replaced with Phosphor Icons (free, MIT license): section icons, trophies, award badges. New dependency @phosphor-icons/react (package.json + package-lock.json).
- [x] Position limits (5 QB / 3 K / 3 DEF) count the active roster only; IR and taxi slots don't count (Rosters page and roster checks). Rulebook D1 text still says 'including IR' — pending Kyle's call.
- [x] Bye weeks: from Sleeper's NFL schedule. Player weekly charts (player page + weekly form) and matchup lineups show BYE instead of 0; bye weeks are left out of averages, highs/lows and comparisons.
- [x] Position pills use Sleeper's colors (QB pink, RB mint, WR blue, TE orange, K lavender, DEF brown, BN gray, IR black; flex slots split like Sleeper's WRT / WRTQ).

## Navigation & layout pass (Dec 20)
- [x] Tabs inside long pages (kept in the address so Back works): Team (Overview / Roster / Schedule / Compare), Player (Overview / Stats / GLDL history), Season (Overview / Standings / Playoffs / Week by week), League (Teams / Full table / Overall / Week by week), What could have been (Best possible roster / Draft / Waiver wire / Trades)
- [x] Related cards at the bottom of Team, Player, Manager, Season and League pages
- [x] Quick-jump tiles on Home (My team when set, Standings, Scores, Values, Trades, Calculator, Draft, History, Rulebook); old link row removed
- [x] Sleeper-style player rows (Team roster tab, best possible roster)
- [x] Trend charts: team week-by-week vs league median; manager wins by season (title years in gold)
- [x] Standings as team cards (playoff spots marked, last five results)
- [x] More names link: award winners, keeper lists, recap players, manager season-by-season team names
- [x] What could have been → Best possible roster: today's roster with missed draft/waiver pickups swapped in and value-losing trades undone, top 27 by value, list of every change
- [x] Payouts corrected to the real numbers: $1,250 pool, 1st $875, 2nd $250, 3rd $125 (current rulebook F4, home and brackets). The archived 2026–27 Pre-Draft Edition is left as it was written.
- [x] Page crash guard: if a page errors, it shows the error and a Reload button instead of a blank screen; other pages keep working. Record book margins keep decimals under a point.
- [x] Best possible roster only swaps in players on an NFL team today with real value; trades are undone only when the players coming back are worth more today.
- [x] 2022 drafts split correctly: only the July 5 startup draft (15 rounds, roster load) is treated as the import; the Aug 21, 2022 rookie draft (6 rounds: Breece Hall, Kenneth Walker…) is back as a real GLDL draft everywhere (draft classes, picks, player histories, what could have been).

## Walkthrough round (Dec 20 afternoon)
- [x] Home: this week's scores first (your matchup on top), then Next up, tiles, news
- [x] League tab: one row of pages (Standings, Scores, Playoffs, Power & odds, Recaps, Around the League, Calendar); Record book, Score records and What If moved to History
- [x] Standings: leaders strip; team cards with clinch/odds, power rank, PF rank, games back, this week's opponent; tap to expand; standings-over-time chart; "All stats" button
- [x] Scores: week dropdown with ‹ › and named playoff weeks; results grid moved here
- [x] Matchup: Key moments (carried, difference maker, bench calls, should-have-won), position battle, season averages, smarter notes
- [x] Playoffs: prize & stakes panel, stacked brackets on phones, road for each playoff team
- [x] Vs. the league median replaces all-play for expected wins, luck and power; Power & odds merged into one page
- [x] Player page: week-by-week for any season with year-vs-year compare, game log, plain-language GLDL history timeline, clearer value section, Compare button
- [x] New pages: Player stats (last N games, stats only) and Compare players
- [x] Values: team-by-team values by position and picks
- [x] Trade calculator: find any player or pick on any team
- [x] Free agents: Smart adds for your team plus drop candidates
- [x] Kickers and defenses rated on their own scale (ranked only against their position; left out of overall ranks and the main values list)
- [x] "Inside the number" breakdown on every player's value (scoring vs replacement, form, availability, age curve, consistency, market vs GLDL model)
- [x] Merged without removing: Search & news, Rosters (+ Started vs. bench), Records (Record book + Score records), Managers (+ All-time table), What if (both pages)
- [x] Trophy room: newest champion biggest, shrinking with age
- [x] Manager pages: career / season at a glance (trades and top partner, adds, draft picks, best week, biggest win, worst loss, nemesis, favorite opponent)
- [x] Head-to-head: every-meeting margin chart, current streak, average scores

## Walkthrough round 3 (Dec 20 evening): Draft, Rules, Meeting
- [x] Draft Center split into tabs: Lottery · Order & picks · Pick values · History
- [x] Lottery odds chart (chance at each of 1.01–1.04, average landing spot, chance to move up or drop); entry table folded; 10,000 practice draws checked against the exact odds
- [x] Draft capital by team (next three drafts, split by year, tap for each pick's value, league-average marker)
- [x] What a pick is worth: value by slot for each round, with a current player of similar value
- [x] Pick trading: picks sent and received per team since 2022
- [x] Past first rounds: who was picked, by whom (and via whom), and what they're worth now
- [x] Rules: quick-answer cards, section jump bar, "In plain words" for every current rule, smarter search (payout, money, IR, keeper…)
- [x] New rule visuals: schedule (C2), tiebreak ladder (C4), roster spots (D1), lineup (D3), add/trade windows (E1/E2), payouts (F4), punishment steps (B3), example scoring (H1/H2), points/yards allowed chart (I3)
- [x] Rulebook D1 now says IR and taxi don't count toward position limits
- [x] Meeting: numbered stage tracker with "Now / What you do / Up next" and Back / Next for officials
- [x] Awards: week-by-week race (MVP, Manager of the Year, Unluckiest) with projected pace lines

## Walkthrough round 4: Keepers, Calendar, More, Votes, Random timeline
- [x] Keepers page: tabs Plan my keepers (suggested best 20 within limits, tick to adjust, kept value, position mix, toughest call) · Every team (value kept vs cut, likely cuts, bubble) · Likely cuts (best players likely released league-wide, by position)
- [x] Calendar: Up next card with countdown, the two events after it, league-year strip with a Today marker, show/hide chips by kind
- [x] More tab: Votes and Proposals merged into one chip (Ballots & results / Suggest a change); menu page is an icon grid with live countdowns
- [x] Votes and Proposals: five-step "how a rule change works" tracker with the current step highlighted, plus "what you can do here"
- [x] What if → Random timeline: random but realistic alternate decisions (nearby draft picks, same-position waiver adds within two weeks, skipped trades), roll again, "how different" setting, roster and value vs. reality (tests added)

## Round 5: team hub, trade finder, Rivalry Week
- [x] Teams page (League → Teams): every team's identity (Dynasty power / Win-now contender / Building for later / Needs a reset / In the middle), win-now, long-term and draft-capital ranks, thin spots
- [x] Team page "Outlook & trades" tab: identity and advice, position strength vs. league average with upgrade links, age profile, most valuable players, thin spots and partner teams, offseason checklist
- [x] Trade finder (Players → Trade finder): Get a player (fair 1–3 piece offers, keep-starters option, opens in the calculator), Fill a need (upgrades your bench and picks can pay for), Best partners (strong where you're thin); tests added
- [x] Rivalry Week (History → Head-to-head → Rivalry Week): next season's rival pairs by matching division seed after Week 14 (they change every year), each pair's all-time record and streak, plus this season's Week 1 games and rematches. Rule C2 help text updated: rivals change yearly.

## Final pass (Dec 20)
- [x] Scores opens on the current week (live or upcoming); past seasons open on their last week
- [x] Projected awards on Home during the season (MVP, Manager of the Year, Unluckiest Team, with pace and the runner-up gap); "All 8 awards" link
- [x] Phone polish: power rankings table readable (notes hidden on phones), Rulebook quick answers show 6 with "Show all"
- [x] Pre-upload checks: 250 tests, build, every page at phone and laptop sizes (no errors, overflow, NaN/undefined), internal links, no secret keys, no phone numbers in hosted PDFs
- [x] public/_redirects: the RosterAudit proxy file must live in public/ so Netlify deploys it

## Redesign (Dec 20, 2026, evening) — style C "Big Shoulders", confirmed by Kyle
- [x] Look: navy header with big wordmark and stripe, square corners, no shadows, color-block bands from the shield's stripe colors. Fonts: Big Shoulders Display (headings, big numbers) + Public Sans (text), replacing Barlow Condensed, Lato and DM Mono (package.json). Dark mode kept.
- [x] Shared pieces in one place (end of src/styles.css, "Style C layer"): tokens, masthead, bottom tabs (current tab = gold block), section heads, page tabs, cards, chips, tables, team color squares, player rows, chart bars.
- [x] New site map (src/components/hubs.tsx): Home · League (Standings, Scores, Playoffs, Teams, Power & odds, Stories) · Players (Search & news, Values, Stats & compare, Free agents, Rosters) · Trades & Draft (Trades, Calculator, Trade finder, Draft center + Draft classes, Keepers, All moves) · History (Seasons, Records, Managers, Head-to-head, What if) · League office from the header menu button (Office, Rules, Calendar, Votes, Meeting, Account). No row has more than six tabs. No page removed; every old address still works.
- [x] Home: gold band (greeting + round), navy "Your team" strip (record, BYE/Off/week; shows once a team is picked), color-block quick tiles, orange Next up bar.
- [x] Team page: gold band with team name, navy stat strip. Player page: header band in the player's position color.
- [x] Missing data never shows as 0: Free agents season points show — when Sleeper's stats fail; manager trades/adds/draft picks show — until transactions load.
- [x] Checked: 250 tests, build, every route at 390 px and 1366 px in snapshot mode (no script errors, no horizontal overflow, no NaN/undefined), dark mode on Home and Team.
- [x] Hidden features surfaced: new Next season page (League → Scores → Next season, /next-season) shows the official schedule once published (only weeks already revealed; your games in bold), and until then the expected opponents from Week 14 standings plus rivals. Before, both were only in Meeting mode and the officials' Schedule tab. Home tiles for Next season and Season Wrapped; both added to search.
