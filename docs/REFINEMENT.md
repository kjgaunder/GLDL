# Full refinement pass — progress log

Checkpoint: local branch `refine-checkpoint`, commit 2a5d3a4 (everything before this pass), plus
/home/claude/gldl-checkpoint-1617.tgz. GitHub (origin/main 717787b) and Supabase untouched.
Upload diff for 2.0 stays `git diff origin/main` + untracked files.

## Audit (98 routes × 390 / 768 / 1366 px, preview snapshot data)
- 0 page errors, 0 console errors, 0 NaN/undefined text, 0 horizontal overflow at 390 and 1366.
- 768: GLDL LIVE team picker overflowed → fixed.
- Small tap targets on phones: table sort headers (18px), ⓘ buttons (15px), fold buttons → enlarged on touch screens.
- Back button always jumped to the top of the page → fixed (scroll restore).
- Browser tab/history always said "GLDL" → pages now titled from their heading.
- Thin pages in preview (Dynasty power, Pick trail, Trade partners, Keeper cuts, Still on the board, Compare,
  Boom or bust) are preview-data gaps (no history/trades in the snapshot), not bugs.

## Done
- Speed: last result kept per data source (league history, transactions, players, weekly stats) so revisited
  pages draw on the first frame; slow-changing Sleeper data (1h+ cache) shows the saved copy at once and refreshes
  in the background (live scores and rosters always wait for fresh data); main sections' code preloaded when idle
  (skipped on data saver / 2G).
- Navigation: back/forward return to your scroll position; filter/tab changes keep your place; page titles;
  recent pages in search; remembered filters on Player stats and Target & touch share.
- Visual/mobile: one focus ring, larger touch targets, sticky first column (or rank + name) on wide tables on
  phones, tabular numbers, LIVE picker fix.

## Measured (production build with snapshot data, phone width, throttled ~1.6 Mbps / 150 ms)
- First visit to Team page 479 → 378 ms, Record book 489 → 110 ms (section code preloaded while idle).
- Revisits draw from the kept result (no refetch); slow-changing Sleeper data no longer blocks on refresh.
- Icons: 94 KB → 49 KB (earlier); phosphor package moved to dev-only (scripts/gen-icons.mjs regenerates).
- Re-audit after changes: 98 routes × 390/768 px: 0 errors, 0 overflow, 0 NaN.

## Code
- Removed two components nothing used (Ticker, BracketGame). Keeper position limits now read the D1 constants.
- Values page "Market movers" boxes no longer rebuilt as components each render. 389 tests pass.

## Verified, no change needed
- Payouts $875/$250/$125 from $1,250 (F4) for 2026 on; earlier seasons use the 2024 book ($625/$250/$125).
- Position limits count active roster only (IR/taxi listed, not counted). Next season's rivals = matching
  division seed from final regular-season standings. Tiebreakers by season (2026+: C4 with head-to-head;
  2022–25: record > PF > PA). 2026 snapshot scores reconcile with Sleeper's season W-L, PF and PA.

## Flags for Kyle (not changed)
- The archived 2026–27 Pre-Draft rulebook (D4) lists $750/$375/$125; the site follows the current book's
  $875/$250/$125 for 2026, as decided earlier. Confirm that's right.
- Existing official flags still open: 2022 co-champions, B2 award criteria, Alex's 2025 PF (2292.82 vs 2292.62),
  2021 history gaps, pre-2026 rules, Jacob account fallback.

## Still to do / ideas
- See final summary.

# Final pass (Dec 21, evening) — progress log
Checkpoint: tag `checkpoint-final-pass` (commit 8c68d86). QA scripts live in /home/claude/qa (qa.py = per-page
checks for contrast, tiny text, clipping, hover-only info, unlinked names, blank cards; a11y.py; jank.py; reqs.py).

Done so far:
- Contrast: 77 → ~7 failures (light) and ~21 → mostly heat cells (dark). Fixed a CSS class clash that turned League
  leader names gold-on-white; rank-column header; tags (LIVE, projected, clinched, eliminated); calendar labels;
  heat-map text colors; dark-mode red/green text (new --red-ink / --ok-ink); --card/--soft were undefined (white
  boxes in dark mode on Splits, Trade Center ideas, Draft rounds, scenario buttons).
- Legibility floor: chart labels and small print raised to 10.5–11px; tags ≥ 11px.
- Phones: tap bubble shows title-only info (chart bars, heat cells, calendar dots); edge fade on sideways tables;
  320px fixes (long selects, story cards, section headers, Time Machine table); matchup team names wrap.
- Honest numbers: projections that were missing showed "proj 0" and a 50% win chance → now hidden / "—".
- Wording: "1 games/1 starts" fixed via plural() (89 spots); ordinals centralized (fixed 21th/22th bugs); rule
  references read "Rule E1"; decimals button shows 12 / 12.3 / 12.34.
- Connections: scoreboard bars open the matchup; manager/team names linked in H2H matrix, what-if grid, carry
  table, keepers, trade lab, award lists; player names linked in Heartbreak, Keepers, Roster churn, One player
  away, Still on the board detail, manager card; nested links removed.
- Hierarchy: in season, Home shows games → bracket → standings → awards → league chatter → section tiles.
- Record book: jump row to each record. 404 page with useful links. Empty keeper list explained.
- Speed: Odds page simulation memoized (load 1286 → 685 ms long tasks at 4× CPU; scenario clicks 0 ms);
  elimination weeks for finished seasons saved on the device; failed Sleeper requests held 45 s instead of
  re-requested by every page.
- Offseason build (simulated) swept: no errors.

Part 2 (same evening):
- Remaining contrast fixes (Game of the Week label, Time Machine source tags, recap movers); Trades filters as a
  two-column grid with one sort control; SVG chart <title> tips on tap; page jumps clear the sticky masthead;
  search box sized for the phone keyboard; navigation as transitions (no loading flash between pages).
- Verified: 98 pages × 320/390/430 px: 0 errors, 0 sideways overflow (after fixes); offseason build: 0 errors;
  standings vs team pages vs power rankings: records and points match for all 10 teams; 0 nested links,
  0 unlabeled buttons/fields; 391 tests pass; production build OK (main bundle ~199 KB).
- Measured (4× CPU throttle): Odds page load long tasks 1286 → 685 ms, scenario taps 0 ms; Weekly recap
  repeat visit 955 → 59 ms (finished seasons' elimination weeks saved on the device).
Not verifiable here: real-device keyboard behavior, sign-in/permission levels (needs live Supabase), live-game
states with real Sleeper data, ESPN/weather feeds (blocked in this sandbox).

## Integration & intelligence overhaul (Dec 21, 2026, night)
League decisions taken in the interview (batches 1–2):
- Franchises: records follow the person; team pages show a "Franchise lineage" line for inherited Sleeper rosters.
- 2022: Ryan Gaunder and Kyle Krager are both champions everywhere (co-champion title runs, finishes, rings).
- Alex Warman 2025 PF: Sleeper's 2292.62 (PDF figure retired; flag removed).
- Head-to-head: every game counts in the headline; regular / playoffs / consolation shown separately.
- Awards: Most Improved = most extra wins vs the same manager's last season (points break ties); Free Agent
  Acquisition and Rookie of the Year = most starting-lineup points in the regular season. Labeled "site leader ·
  officials pick".
- Luck: one definition, all-play expected wins, on Power rankings, Standings, Schedule luck and every storyline.
  Power score now uses all-play win % (was median). Median results stay as a labeled second view.
- Record book: one list, each entry tagged 8-team / 10-team, with a format filter.
- Storylines tone: light trash talk, same for former managers. TD and 50+ bonus storylines load weekly stats in
  the background on team and player pages.
What was built:
- src/lib/stories.ts: the story engine (team season, franchise, player, game, preview, awards, TD/bonus, lineage,
  franchise report). Every storyline carries a category, a basis (result / estimate / what if) and a link to the
  full analysis. Close game = under 10 points everywhere.
- Storylines on Team overview, Manager page (all-time and per season), Season page, Player overview, Matchup
  overview ("Why it ended this way" / "Storylines going in"), Home (rotating highlights; offseason section).
- Manager page "Franchise report" tab answering the member questions (missed playoffs, nemesis, best trade, most
  valuable player, lineup losses, draft picks still on the roster, what makes the team different, luck, closest
  to a title, roster without trades).
- Team page "Explore this team": every analysis page opened on that team and season.
- Player overview: GLDL journey / trades / game log / splits / boom-bust / compare shortcuts; Butterfly effect
  links from every trade.
Fixed:
- 0.45-point margins shown as "0" (Week 6 John Baird vs Kyle Gaunder): one num() formatter replaced 221 toFixed
  calls; sub-point margins always show hundredths.
- Changing two filters in one click lost the first change (e.g. Weekly recap season select did nothing): all 56
  pages now read the live address (src/lib/query.ts liveParams).
- Manager page season choice now lives in the address (back/forward and shared links keep it).
- Matchup insights no longer repeat the difference maker / should-have-won cards.

## Fewer buttons, more cards (Dec 21, 2026, late night) — interview batch 4
Decisions: card hubs; one-page layouts with jump cards; team analytics reachable from the team page; player
versions of team features (all four); one shared Viewing bar; merges (power+odds+luck, heartbreak+close games,
villains+nemeses, churn+Revolving Door+stash); Home tiles follow what you open most.
Built:
- /s/league, /s/players, /s/trades, /s/history, /s/office: section pages of big colored cards grouped by question
  (League also shows every team, History every manager). The bottom bar and the office button open them. The tab
  rows and sub-view chips are gone; each page shows one "‹ Section" link back.
- Viewing bar (components/ViewBar.tsx): takes over a page's Season and Team pickers, hides the duplicates, and
  remembers the choice for the next page (pages with an "All" choice keep their own default).
- Jump-card pages (components/JumpCards.tsx): Team (9–12 parts), Player (11 parts, including the new Impact,
  Lineup history, Rivalries and Return on investment from lib/playerViews.ts) and Matchup (7 parts) are one scroll;
  sections draw as they come near; old ?tab= links scroll to the matching section.
- Merged pages (pages/Merged.tsx): /explore/power, /explore/heartbreak, /explore/nemeses, /explore/movement. Old
  addresses (/explore/odds, /luck, /villains, /churn, /revolving, /stash) redirect to the right section with their
  filters; hosted pages keep their own tabs under their own address key.
- Home tiles: pages opened twice or more on this device move to the front.
Checked: 413 tests; sweep of the changed pages (no errors); 111 + 113 links from the new pages, none broken.

## Next steps: one scroll everywhere (Dec 22, 2026)
Built:
- Merged pages stack their parts: the old tabs inside Power / Odds / Luck, Close games, Villains and nemeses and
  Player movement are now parts of one scroll, each with its own heading and jump card (grouped by the page it
  came from). "How it works" parts fold up at the end of their section. The Power ↔ Odds switch is gone (both are
  on the page).
- One choice for the whole page: season, manager and team are shared by every part (the Viewing bar sets them
  once); every other filter belongs to its part (stash position no longer changes the Revolving Door, the churn
  timeline's from/to no longer changes Between two teams). Villains follows the shared manager, like Nemeses.
  A part that can't show the shared value (a manager or season it doesn't have) falls back to its default.
- Links inside a part keep the rest of the page's filters and scroll to the part they open (a leaderboard row →
  that player's journey; a stash → the player timeline; a manager in the luck ranks → their luck).
- Old addresses keep working: /explore/revolving?tab=journey&p=… opens the Player journey part with that player,
  /explore/odds?asof=6 the playoff odds as of Week 6, /explore/villains?tab=profile&p=… that manager's profile.
- Team page analytics: Schedule luck, Lineup calls (manager report), Carry Index, Touchdown dependency, Lineup
  continuity, NFL exposure, One player away, Roster origins and Waiver returns are sections of the team page, each
  with the team's headline numbers, one chart, and links to the full page and the league view. They use the same
  code as the full pages (shared hooks: useSeasonLineups, useCarryRows/carryTeam, useSeasonContinuity,
  useWeekLines, useOnePlayerCtx/candidates, seasonClaims, TdTeamDetail), so the numbers match. Team jump cards are
  grouped "The team" and "Analytics"; "More about this franchise" keeps the other pages that open on the team.
Fixed:
- Schedule luck's "How it works" said the Power rankings use vs-median expected wins; they use all-play.
- Two managers with the same first name (Kyle G., Kyle K.) now read differently in the schedule-swap bars.
- 2026 offseason cuts (Kyle, Dec 22): teams first cut to the usual 20 keepers, then the league required a few more
  per team for the expansion. Drop-only moves before the supplemental draft are now sorted by roster size (starting
  from each team's final 2025 roster): down to 20 = an ordinary keeper-cutdown release (counted like every other
  year); at 20 or fewer = "2026 expansion roster cut"; one move that crossed 20 = labeled as both, since Sleeper
  doesn't say which player was which (lib/moves.ts splitOffseasonCuts).

## Second website audit (Creighton, Dec 22, 2026): data integrity first
League decisions (Kyle): weekly team awards in playoff weeks count every team, byes too; Player of the Week is any
started player; a trade is Unresolved while unused picks are a quarter or more of either side's value; navigation
gets Recently viewed, a feature directory in search, and a My team shortcut (no pins).
Fixed (data):
- One game status everywhere (lib/model GameState: tbd, awaiting, scheduled, live, final). A week is live only once
  a roster has a point (weekStarted); before that it's scheduled. When Sleeper hasn't paired a playoff round yet,
  the games last week's results set show as "Anticipated" with no score (Home, bracket, Scores, Matchup). Scores
  lists a week as soon as its games are set.
- Unplayed weeks never count: AllData.raw keeps only weeks that have been played (and none past the season's last
  week); the full posted schedule lives in AllData.sched for anything that needs what's left. A player's "This
  week" shows Upcoming before kickoff and points so far once his game starts; the week-by-week log marks weeks not
  played yet instead of showing zeros.
- Trades count from the week they were accepted, not the week they were offered (lib/moves weekStarts/weekAt;
  MoveEvent.sourceLeg keeps Sleeper's stamp). This moves points after the trade, ownership windows, trade trees,
  Butterfly and games impacted to the right weeks.
- Season selection: Around the League's award leaders follow the page's season; player game logs and week-by-week
  follow the page season too.
- Score pairs and margins agree: scoreLine/lineDecimals give both scores and the margin the same decimals, so
  "136–136, margin 0.16" now reads 136.16–136.00, margin 0.16 (Matchup hero, cards, records, recaps, stories).
- Weekly summaries (high, low, average, median) and record books include playoff bye scores ("no game that week").
Built:
- Trade lenses (lib/tradeLenses): Immediate impact, Realized production, Current asset value, Future potential,
  Competitive impact and Long-term outcome, each on its own, plus Unresolved. No overall winner anywhere.
- Trade ideas use GLDL's real lineup (QB, RB, WR, TE, 4 Flex, Superflex, K, DEF) by points per game instead of a
  fixed 2 QB / 3 RB / 4 WR / 2 TE rule that counted 11 starters for 9 offensive spots; each idea says why it was
  picked, where every player would line up, who goes to the bench, and the value on each side.
- Purpose lines on Around the League, team pages, manager pages and Wrapped; a team's season report now lives on
  its team page (old Around the League report links land there).
- Stat glossary (/explore/glossary) and ⓘ links from stats; Compare any two (/compare); Related links on trade and
  matchup pages; Recently viewed on Home; every page and team-page section searchable; My team in the masthead.
- Data checks for officials (Official panel → Data checks): records vs games, points vs scores, lineups vs
  starters, nothing counted before kickoff, trade weeks, one player per roster, playoff teams, weekly award field.
Small fixes: duplicate page headings, tag text no longer runs into names ("Goff joint"), one pick format
("2029 round 2 pick"), no projection language once the regular season is over, small differences never shown as 0.

## Refinement pass: efficient, effective, interesting (Dec 22, 2026)
Kyle's direction: rework cluttered pages (features can move, nothing removed), focus on player and team insights,
and add a livelier look, things to do and bragging rights. Efficiency left to the audit.
Faster:
- Player values (the heaviest calculation), the pick curve and the weekly form maps are worked out once per data
  version and shared by every section that asks (lib/memo memoOn), instead of once per section. A team page used
  to value every player several times over.
- The first download is a third smaller (main chunk 217 KB → 146 KB; 68 KB → 46 KB compressed): Home loads news,
  standings and the season review after the first screen, and the sign-in form only for visitors who need it.
Shorter, tidier pages:
- Sortable tables have one "What the columns mean" guide under them instead of an ⓘ on every header (Standings went
  from 107 buttons to 57; tables are narrower on phones). Headers with a definition are dotted-underlined and show
  it on hover. Glossary links stay.
- Long pages get a section rail: once the jump cards scroll away, a slim row of the page's sections slides in under
  the masthead with the current one lit; ↑ goes to the top. It replaces the "↑ Top" on every section.
- Long sections (team schedule, roster, season report, outlook, future, picks; player history, trades, game log,
  splits, boom or bust, dynasty value; matchup lineups, performance, decisions, what if, history) open to their
  first screenful with "Show all"; a jump to a part further down opens it. Team pages are 18% shorter on a phone,
  player pages 33%. Jump cards are denser on phones.
Livelier and more to brag about:
- Team pages: the season's results as a row of W/L squares (each opens the game) and a trophy shelf; matchup heroes
  show each side's last five results; section headings wear their jump card's color.
- Trophies and badges from real results (lib/badges): titles, runner-ups, points crowns, No. 1 overall, top-score
  weeks, league records held (from the Record book), winning streaks, career milestones, and the Toilet Bowl. Shown
  on manager pages, team pages, player pages (title rings, Player of the Week, the best week by any player) and as
  trophy shelves for every manager in the Hall of Fame.
- Share images (lib/shareCard): a matchup result, a team's season, a player, or a trivia score, drawn on the phone
  in GLDL's poster style and shared or saved as a PNG. No outside service.
Things to do:
- GLDL trivia (/trivia, Home card): eight questions written from real league history; today's set is the same for
  everyone (seeded by the date in Detroit), practice rounds are random; best score and daily streak stay on the
  device. Weekly picks with a league leaderboard would need a new database table (not built yet).

## Finishing pass: everything left from the refinement (Dec 22, 2026)
Kyle: "Fix all of those." Needs database update 8 (supabase/UPDATE-8-AWARDS-PICKS-ALERTS.sql) for picks, award winners
and phone alerts; everything else works without it, and those three say so politely until it's run.
Small fixes:
- The season's champion, runner-up and Toilet Bowl loser come from the final Championship and Toilet Bowl Final games
  (data/history applyLiveResults) once they're final, so the Hall of Fame, all-time table, badges and trivia pick up
  2026 by themselves. A season that already has its results recorded is never overwritten.
- The Graveyard's "enough to win" line, Home's "This week for you" best-lineup line and GLDL LIVE's "You lead by" /
  "You need more than" now round both scores and the gap together (scoreLine), so they always agree.
- The Hall of Fame record book and Compare players season pickers follow the address like every other picker.
- Breadcrumbs start over on each main page; only detail pages (a team, a player, a matchup, a trade) stack up.
- The section bar now comes to every long page that doesn't have jump cards (Home, Standings, the Rulebook, Draft
  Central, Playoffs, the Record book, the Calendar, office pages), built from the page's own headings; it appears
  once the page is 2.5 screens long and has three or more sections. Combined pages (Power rankings + odds + luck,
  Heartbreak + closest games, Villains + nemeses, Churn + revolving door + stash) open each part to its first
  screenful with "Show all".
- Faster first screen: the database library (the site's largest download, 57 KB compressed) loads after the first
  screen instead of before it. A returning owner sees the site at once from this device's saved sign-in while it's
  re-checked in the background; if the sign-in or membership is gone, the sign-in screen comes back. Owner-only
  actions were always checked by the database itself. First-time visitors get the sign-in screen without waiting.
Bigger items:
- Award winners (B2): Official panel → Awards records each season's winners, offering the site's own leaders (ties
  included) or anyone else. Recorded winners show as "Official" on the awards panel, as badges on manager, team and
  player trophy shelves, and in a new Award winners section of the Hall of Fame. Stored in award_winners; only
  officials can write (set_award_winners), everyone can read.
- Weekly picks (/picks, Home card, Scores → Weekly picks, Things to do): pick the winner of every GLDL game in the
  week, playoffs and Toilet Bowl included, until the week's first NFL kickoff; picks are hidden until then (the
  database enforces both). After the lock everyone's picks show, then the results. The season leaderboard counts
  correct picks of decided games (ties count for no one). Lock times fill in on their own from ESPN's public NFL
  schedule a few times a day (the feed GLDL LIVE already reads); Official panel → Weekly picks shows them, fills
  empty weeks and moves a week that hasn't locked. The preview keeps practice picks in the browser only.
- Phone app: the site installs to a home screen (manifest, icons from the shield, a service worker that opens it
  quickly and offline from the last saved copy and never touches Sleeper, ESPN or the database). Phone app and
  alerts (/app) has the install button or the iPhone steps.
- Phone alerts, each owner's choice per device: lead changes in their GLDL LIVE matchup (and a stat correction that
  flips a game), the weekly picks reminder about three hours before the lock, and league announcements. The
  database queues them (a trigger on GLDL LIVE's snapshots, plus a five-minute job) and a small Supabase Edge
  Function (supabase/functions/gldl-push, no libraries) encrypts and sends them the standard Web Push way. The
  private key is made in the official's browser and kept only in Supabase's secrets; the site keeps the public half.
  GLDL LIVE's while-open alerts now go through the service worker too, so they work on Android.
Checked here: the SQL on a local Postgres (permissions, locks, hidden picks, lead changes and corrections, the
reminder, ESPN answers, the sender's batch and report); the sender's encryption against an independent Web Push
library and its signature against a JWT library; the service worker in a production build (installable, offline,
a pushed alert shown with the right page). Not checkable here: delivery through Google's, Apple's and Mozilla's
push services, and the Edge Function running inside Supabase — the Official panel's step 4 test covers both.

### Extra polish (Dec 22, 2026, same package)
Kyle: "add anything else and refine it if you think it's needed."
- Weekly picks: the week row shows only weeks that had picks (or the week that's open), not every week of the season;
  after a week locks, the header shows your score so far and the week's best picker; Home's "This week for you"
  reminds an owner who hasn't finished the open week's picks, with the lock time.
- League trivia board: each owner's first score of the day goes to the league (update 8, trivia_scores), shown
  under today's quiz as "Today in the league" with the last 30 days' leaders. Replays and practice rounds don't count.
- Award ceremony (Meeting → awards on the TV): when the officials have recorded a winner, the screen shows the
  leaders first and the next tap reveals the winner.
- Data checks now open with League setup: whether update 8 is installed, this week's picks lock, and whether the
  phone-alert sender is connected and how many devices have alerts on.
- Hall of Fame trophy shelves no longer push a 320-pixel phone screen sideways; long announcement alerts are cut
  with an ellipsis; My account shows the email right away for a returning owner.
- Checked controls the sweep flagged as doing nothing: each was an already-selected tab or a sort that doesn't
  change the order of the preview's sample data, so nothing needed fixing.
- supabase/test/update8_checks.sql: the update 8 checks, for a local Postgres with auth_stub.sql and net_stub.sql.

## Ideas round (Dec 22, 2026)
Kyle: "make it better and even more refined with ideas." No new database work: everything below runs on data the
site already has (the punishment checkmark uses the existing league settings).
- Lineup check: "This week for you" on Home now leads with any starter worth a second look before kickoff — an empty
  spot, a player ruled out (Out, IR, suspended), doubtful, on bye, or without an NFL team. Players whose game has
  started are skipped. The Kickoff planner shows the same check for whichever team is picked. Questionable players
  aren't flagged (too common to be useful, and the league's auto-sub rule covers them).
- Since your last visit (Home): your latest result with where it leaves you ("You're 3rd, up from 5th"), and how
  many trades went through. "This week for you" now shows up to four items, most urgent first.
- Punishment watch: the Hall of Fame shows the season's punishment (B3), who could still lose the Toilet Bowl (the
  opening round's four teams, then the Final's two), then who owes it and how many days are left until June 30.
  Officials mark it done in Official panel → Settings → Punishment; the owner's Home card stops reminding them.
  Owners in the Toilet Bowl see it on Home too. The Toilet Bowl tab of Brackets opens directly from those links.
- Weekly picks: "Upset of the week" (a winner a third of the pickers or fewer took), "Share my week" as an image,
  and a comparison line under the leaderboard: how always picking the team with the better record would have done.
- Trivia: four new kinds of question — the most trades in a season, the first overall pick of a draft, a team's top
  scorer in a season, and who leads an all-time series. Today's quiz now waits for every bit of data before it's
  built, so the questions can't change partway through and are the same for everyone.
- New on GLDL: a one-time strip on Home pointing to weekly picks, the phone app and alerts, the trivia board, award
  winners and the punishment watch. Hidden for good once tapped or closed.

## League fun round (Dec 22, 2026)
Kyle picked: league picks on matchups, This week in GLDL history, a trade block, and a rookie mock draft. Kyle asked
that the mock use real incoming prospects, not current NFL players.
- Rookie mock draft (Draft Central → Mock draft): pick for any team against the computer, 2, 3, 4 or 7 rounds, in the
  Draft Central board's order (projected until the season and lottery are final). The pool is the real 2027 class:
  79 prospects in the site's own blend of four public superflex rookie rankings (Dynasty Nerds big board Dec 16,
  RotoBaller and Dynasty League Football rookie mocks, December; Draft Sharks' top 75, earlier), with the sources and
  date on the page (src/data/prospects2027.ts). Once Sleeper lists the class on NFL teams after the NFL draft, the
  pool switches to Sleeper's rookies on its own (the shared rookie rule, so last year's class never counts). A switch
  adds free agents and likely keeper cuts (each roster's 20 most valuable count as kept), since G3 allows them.
  Prospect values are labeled estimates: the nth prospect gets today's value of the nth most valuable player from
  last year's rookie class. The computer keeps the 5-QB, 3-kicker, 3-defense limits, leaves kickers and defenses for
  the last round, and can make surprise picks. Undo, "Pick for me", "Skip to my pick", a full board, and a grade at
  the end (value against what each slot usually gets, or ranking spots when values don't load), shareable as an
  image. Nothing is saved or sent to Sleeper.
- Trade block (/trade-block, Trades & Draft → Finder): each owner lists players they'd move (from their roster),
  what they're looking for, whether picks are on the table, and a short note. Everyone, guests included, can read
  every block; players who leave a roster drop off by themselves. "Try a trade" opens the calculator with that
  player moving to you, and a line flags when your block has a position a team wants. The block also shows on the
  team page (Trade outlook), as a chip on a listed player's page, and as a tag in the Trade finder. Database update
  8 holds it (trade_block, set_trade_block); the preview keeps a block in the browser only.
- League picks on matchups: once a week locks, each scoreboard card shows how the league picked the game, and the
  matchup page shows who picked each side by name, with an upset note when a third or fewer picked the winner.
  Nothing shows before the lock (the database keeps picks hidden until kickoff).
- This week in GLDL history (Home, in season): the same NFL week in up to four earlier seasons, one game each: a
  Championship or Toilet Bowl final first, then any playoff game, else that week's biggest win.
- Draft Central's hub links to the mock draft; the Trade hub links to the trade block.

## Quick adds (Dec 22, 2026, afternoon)
Kyle: "any other changes we've discussed that would fit easily and be quick?" From the ideas offered earlier:
- Text size (League office → Display): Standard, Larger or Largest on this device. The page itself scales like zooming
  in; the top bar and bottom bar stay the same. On narrow phones the zoom is capped so a page never lays out
  narrower than 320 pixels. Applied before the first paint, so pages don't jump.
- Picks records (Weekly picks page): best week, most perfect weeks (three or more games, all right), most weekly wins
  (top score of a finished week, ties shared) and best season, across every season since 2026.
- Trivia all-time board: Last 30 days or All time on the league board, with right answers per day. Database update 8
  includes it (trivia_board now returns alltime too), so the updated UPDATE-8 file is the one to run.
- Fixed while testing: with My team showing, the top bar was too wide on big phones (430–460 pixels, like an iPhone
  Pro Max), on 320-pixel phones and just after the laptop menu appears (900–910), which made every page scroll
  sideways. The subtitle and season label now make room, and small phones get slightly smaller buttons. The LIVE
  week picker can shrink too.
- Not quick, so not built: the survivor pool and preseason predictions (each needs new database tables, deadlines
  and rules to agree on).
- Removed the "New on GLDL" strip from Home (Kyle): no owner has used the site yet, so everything is new to
  everyone. The component stays in src/components/WhatsNew.tsx, unused, for a later round.

## Next week right after the games (Dec 22, 2026)
Kyle: Sleeper takes forever to move to the next week after the games are done; fix that on our site.
- The site now moves to the next week as soon as every NFL game of Sleeper's current week is final, using the NFL
  schedule (src/lib/context.tsx, advanceWeek). So right after Monday night: last week's games show as Final, Home and
  Scores bring up next week's matchups, weekly picks open the next week, and weekly awards for the finished week
  appear, without waiting a day or two for Sleeper's own week to change. A postponed game keeps the week open.
  Without the schedule (or outside the regular season, or at Week 18), Sleeper's week stands.
- The schedule is checked every 5 minutes while the week's games are on, every 30 minutes before kickoff, and not
  again once the week is done.
- Last week's scores still refresh every 10 minutes after they go final, so Sleeper's stat corrections show up.
- Data checks (League setup) says when the site is a week ahead of Sleeper and why.

## Combines (Dec 22, 2026)
Kyle picked all four combines (and no new additions):
- One League office page: the menu button's office page (/s/office) now has everything the older League office page
  (/more) had: Connection check, the Official panel for officials, sign-in for guests, the next league date on the
  Calendar card, the meeting's countdown, and the Display settings (numbers, text size) at the bottom. /more opens it.
- One keeper tracker: Draft Central's hub shows keepers in one line (rostered, cuts needed, deadline) that opens the
  Keeper tracker page, which has the planner and every team; the second keeper box in Draft Central's side column is
  gone.
- Trade block + Expendables: the Trade block page ends with "Who each team can spare" — The Expendables, all three
  parts stacked (players, by team, how it works). A tag marks spare players their owner also listed. Old Expendables
  links (with their filters) open that section.
- One Home bulletin row: the officials' announcements, the next league date, weekly picks (in season) and today's
  trivia now share one box on Home instead of four.

## Combining and simplifying, round two (Dec 22, 2026)
Kyle picked all sixteen. Pages that answered the same question now share one page; each part keeps its own tabs,
filters and depth, and every old address (with its filters and tab) opens the right part (src/App.tsx redirects,
src/components/ToSection.tsx ToPart and ToAnchor, src/lib/merged.ts lists them). Nothing was removed.
- Start or sit (/kickoff): the Kickoff planner, Boom or bust and Game day weather.
- Standings & playoffs (/league): the table, the playoff picture and the bracket.
- Around the League (/league/around): the season's stories and every week's recap and League Wrap.
- How points were scored (/explore/td): touchdown dependency and the 50+ yard bonus.
- Draft history (/explore/drafts): draft classes, the pick trail and Still on the board.
- Keepers (/keepers): a Past cuts tab holds the keeper cut review.
- Trade finder (/trade-finder): the old Trade center's team snapshot (identity, need, surplus, next year's firsts),
  its links and "how ideas work" moved in; the ideas and saved deals were already there.
- Trade history (/explore/trades): every trade, then trade partners.
- Hall of Fame: one Hall. The old Champions and seasons page opens the Hall (whose Trophy room now has the most
  titles); the Hall's season-by-season records moved into the record book, and its Records entry opens that page.
- Record book (/explore/records): all-time records, score records, record watch and season by season.
- How titles are won and lost (/explore/dna): Championship DNA, the Graveyard and the bye week effect.
- What if (/explore/whatif-rosters): what could have been, one player away, and schedule and lineup what-ifs.
- Managers: the all-time table is at the bottom of the Managers page.
- Votes & proposals (/vote): suggesting a change is a section of the Votes page.
- Keepers on team pages: in the offseason, until the cut-down deadline, each team page has a Keepers section with
  likely keepers and likely cuts (the Keeper tracker's own ranking), and a link to plan it.
- Rivalry center: this year's Rivalry Week is at the bottom of the head-to-head page.
- The section pages, menus, search and the stat glossary use the new pages; search still finds every part by its old
  name and opens that part. A part shows the season the page is on; a part that can't show "All seasons" (score
  records, record watch, touchdowns) shows the latest season when another part picks All seasons.
- Fixed while testing: Draft classes now opens on the season a link asks for (?season=), and the mock draft no longer
  trips a test browser that can't scroll.

## Combining and simplifying, round three (Dec 22, 2026)
Kyle picked fifteen of sixteen (not "Account + phone app"), with nothing new added. As before, each moved page keeps
its tabs, filters and depth, and its old address (with its filters and tab) opens the right part.
- Teams (/teams): every team ranked on six measures (the old Teams page and Dynasty power showed the same cards),
  then Rosters & strength and Started vs. bench.
- Scores (/scores): every week, then Score corrections and next season's schedule. Scores and corrections share the
  week, so picking Week 12 shows Week 12's scores and its corrections.
- Picks & trivia (/picks): weekly picks and GLDL trivia, each with its leaderboard.
- Home: Your team, This week for you and Your playoff race are one "Your week" box.
- Players (/players): search, the top 10 and the news.
- Player values (/players/values): values, then positional monopoly.
- Player stats (/players/stats): stats, splits and target & touch share.
- Waiver wire (/free-agents): free agents, then waiver returns.
- Draft Central's History tab now holds every past draft: first rounds, draft classes, the pick trail and Still on
  the board, with jump cards (?part= names the part). The Draft history address opens it.
- Trades & moves (/explore/trades): every trade, trade partners, all moves and the Butterfly Effect.
- Rivalry center: the every-matchup grid is a section of the page (a pair picked there opens at the top).
- Close games & villains (/explore/heartbreak): the Heartbreak Index and closest games, then GLDL Villains and
  fantasy nemeses.
- Roster building (/explore/movement): roster churn, the Revolving Door, the stash tracker and roster origins.
- Team pages: fewer, bigger sections. Dynasty outlook = trade outlook + future + draft picks; Lineups = lineup calls +
  continuity + NFL exposure; Who carried = Carry Index + touchdowns; How the roster was built = roster origins +
  waiver returns. Old section links (?tab=future, ?tab=continuity …) still open the exact part.
- Annual meeting (/meeting): proposals, meeting mode and votes & results in meeting order. The shared display (the
  TV) still shows meeting mode alone.
- Menus, section cards, search, the glossary and links point at the new pages; the first round's leftover menu
  entries for odds, luck, churn, the Revolving Door and the stash tracker now point at their merged pages too.
- Fixed while testing: a few pages reset the whole address when their season changed (score corrections, waiver
  returns, roster origins) or a news filter was picked, which would have thrown a combined page off its part; they
  now change only their own filters. Roster origins' season picker shows above its tabs when hosted, and meeting
  mode's shared-display switch stays visible on the meeting page. All moves follows the page's owner (one owner
  picker in the viewing bar for every trade and all moves). The viewing bar no longer takes over Player stats'
  "Who" picker (everyone, rostered, free agents: not a team), and a picker it took over by mistake while a page was
  still drawing shows again. A part that shows one season falls back to the latest when another part picks All
  seasons (roster origins).

## Mock draft pool (Dec 22, 2026, evening)
Kyle asked that a mock draft always include the likely cuts and current free agents with the incoming prospects, and
that the prospects be checked again.
- The pool is now always what the real draft offers (G3): the incoming class, every likely keeper cut, and the best
  current free agents. The "Rookies only" / "Add free agents and likely cuts" switch is gone. Likely cuts use the
  Keeper tracker's own rule (keeperPlans in src/lib/mockDraft.ts calls suggestKeepers with the tracker's position and
  long-term value lookups): each team keeps its best 20 within the 5-QB limit, IR and taxi included, and kickers and
  defenses aren't auto-kept. The old guess (each roster's 20 most valuable by trade value) is gone, and the computer
  teams' QB/K/DEF counts now come from the same keepers. Free agents: the 120 most valuable players on an NFL team and
  no GLDL roster (last year's unrostered rookies included). Veterans rated zero are left out, which drops most kickers
  and defenses, as before.
- The setup card counts each group (for example "71 prospects, then the number of likely cuts and of free agents"); when player values don't
  load it says so instead of showing zeros. Each player's line says where he comes from: his NFL team and "free
  agent", "likely cut by <team>", or "your likely cut". A "Show players" menu next to the position chips narrows the
  board to Rookies, Likely cuts or Free agents. Without a listed class (2028 on), the mock runs with cuts and free
  agents only. Prospect values are marked ≈ (estimates from the curve); veterans' values are the site's ratings.
  Veterans join only when the prospects can be priced on the same scale (last year's rookies or past GLDL picks
  valued); otherwise the page says values didn't load instead of mixing a ranking with ratings.
- Prospects checked again on Dec 22 against the Pro Football Network and Draftanomics declaration trackers and the
  news. Every name is still a real 2027 prospect from the four December lists; eight who had announced a return to
  college or a transfer are out: Dante Moore, LaNorris Sellers, Julian Sayin, Fluff Bothwell, Benjamin Brahmer and
  Duce Robinson (returning), Omarion Miller and Mario Craver (transferring). The list is now 71, re-ranked in the same
  order. The page's note says who was left out and when it was checked; undecided underclassmen choose in January.

## Combining and simplifying, round four (Dec 22, 2026, night)
Kyle picked eleven merges, adding nothing. Every old address still opens the right part, with its filters and tabs.
- Team analytics (/explore/analytics): the Carry Index, How points were scored (touchdowns and the 50+ yard bonus,
  under their old part names), Lineup continuity and NFL exposure on one page. The Analytics row is Team analytics
  and the Manager report. Carry, continuity and exposure now keep their own filters under their own keys there
  (carry-, cont-, expo-); season and team stay shared, so the viewing bar sets them once.
- Teams (/teams) took in the power rankings: Every team, Power rankings, Playoff odds, Schedule luck, Rosters &
  strength, Started vs. bench. The old Power rankings page and its odds and luck addresses open those parts (a card
  that opened one tab of luck opens that tab). The League row has no Power rankings item of its own.
- Compare (/compare): up to three players side by side, then two teams or two managers. The old picker's players
  option is the player comparison above it now. Compare sits with Stats under Players.
- Trade center (/trade-center): the trade finder, the trade calculator, and the trade block with the Expendables.
  Links into it come from one place (src/lib/tradeLinks.ts: calcHref, finderHref, blockHref, calcLink) and use each
  part's own keys (tf-, lab-, tb-); the calculator reads lab-teams, lab-m and the rest. The Trades & Draft row is
  Trade center, Trades & moves, Draft Central.
- Keepers is a Draft Central tab, next to the mock draft (the Keeper tracker's own tabs kept: plan, every team,
  likely cuts, past cuts).
- How titles are won is a Hall of Fame tab: Championship DNA, the Graveyard and the bye week effect, under the Hall's
  dark header, in the site's usual look.
- Close games & villains took in the Spoiler report (its own tabs kept). Its manager filter is the page's shared
  manager now (it was called team).
- The Rules page has a Scoring sandbox tab next to the rulebook.
- The League office page holds the calendar and the list of every page, each in its own section; the Calendar card
  still shows the next date. The calendar's List/Month switch shows above it there. The office row has no Calendar
  item of its own.
- Menus, section cards, search, the glossary and links point at the new pages and parts (MERGED in
  src/lib/merged.ts lists every old address). The section rail leaves a hosted page's own headings out (the
  calendar's months don't fill the office page's rail).

## 3.0 (Dec 23, 2026): the look-back engines, the plan, and the site review
Kyle's two documents ("Advanced Dynasty Intelligence & Historical Analysis" and the site review) plus four queued
updates. How every number is worked out is in docs/ENGINES.md. No new pages in the menus: the six ideas live inside
pages that were already there.
- Alternate schedules: Alternate history, each season page, each team's Performance tab, standings, the Hall
  (titles expected). Perfect GM: the old Manager report page, team and manager pages. The one that got away: record
  book, player, team, trade and draft pages. Injuries: Teams, team pages, player pages, matchup pages. Nemeses:
  Close games & nemeses, player pages, matchup alerts, Home. Rebuild builder: Trade center's Plan tab, team pages.
- Real tabs instead of long scrolls: team pages have five, and Roster and Performance show one part at a time
  (PTab.split). Every old link still opens the part it named.
- Your team everywhere: My Team in the menu, asked for once ("Set your team"), your rows and bars picked out in
  every table (MyRows marks them, so a new table gets it for free), your seed explained, players tagged Yours or
  Facing you, who would help you.
- Tables: tap a number for its rank, the league average and what it means; All columns on phones. Division tables
  rank against the whole league.
- Nothing is ranked or priced before the data it needs is in, so no zeros or wrong places while loading. The outside
  values get seven seconds, then the site goes on without them for that visit.
- Whole numbers in all of the new text, following the decimals button.
- Kyle G. and Kyle K. (Jake T. and Jake B.) everywhere a short name shows (shortLabel in lib/model).
- Fixed along the way: old recap links lost their week; Prev and Next stuck in two-week playoff rounds; playoff wins
  were said to change a team's record; the breadcrumb repeated My Team.
- Last pass: the phone bracket (names broke mid-word because two pieces shared a style name; src/test/styles.test.ts now
  catches that), no scores on games that haven't been played, team pages tell one story about the schedule (all-play luck
  stays on the Schedule luck page and the standings, and the page says why the two can differ), charts use each team's
  own badge color, and when the trade finder says hold, the deals someone might really say yes to come first.

## 3.1 (Dec 23, 2026): the super refinement
Kyle held 3.0 back to refine it first, going by the site review again, and asked for the ticking time bombs on the way.
Nothing was taken out; no new pages in the menus. Starting point: tag v3.0 (7a81afc).
- Time bombs: a tracker (who's closest, who holds him) and a history (who went off, who was stuck, who got out in time)
  as a part of Player values, on each team's Dynasty tab, on player pages, in trade cards, the short version of a team,
  Did you know, search and the glossary. The saved file is public/data/bombs.json, made by the data job.
- A real bug: during a season only the games through the current week were loaded, so in Week 8 teams would have shown as
  clinched or eliminated with five games left. The rest of the schedule is loaded now, and one playoff-chance engine
  replaced five.
- Live games agree everywhere: the same projected finals, win chances and gaps on Home, Scores, the matchup page and
  GLDL LIVE (Home used to count a player in the middle of his game as finished). Home's story follows the game: up or
  down by how much, who's left, and what the result means once it's over.
- The Playoff picture opens with who can still win it, during the semifinals and the Championship.
- Every missed lineup call is a Mistake, Questionable or Hindsight, on every page that shows one.
- Shorter pages: 82 main pages at phone size went from 266,000 to 191,000 pixels. Menus list each page once. Boxes that
  said the same thing twice were merged (team outlook and checklist, keeper math, related links, trade center buttons).
- Matchups open with one big game card; two columns on wide screens.
- Trades read as one story: the deal in team colors, a sentence on how it stands, one side-by-side table (points in the
  lineup, worth that day, worth now, still on the team), then the call that day and what became of it. The list shows
  both sides next to each other with those numbers, so the "Values then & now" switch is gone (it's always on). The
  Butterfly Effect opens with what's left of the deal now, then how it got there (12,800 to 4,200 pixels).
- Next season shows one team's opponents at a time (yours first) and every rival pair.
- First visits and bad connections: a page never says "no lineup", "available", "first meeting" or 0 before the data it
  needs is in. A load that waits on another one counts as loading (useAfter in lib/hooks), and player values wait for
  every piece, so a number doesn't change under you. If Sleeper isn't answering, one notice says so on any page, and the
  page fills in by itself when it's back. Kickoff weather no longer opens on Week 1 from a direct link.
- Numbers: commas from 1,000 up, real values from the first look (no counting up from zero), decimals only when two
  scores would look tied or a final margin wouldn't add up. A game that's still on stays whole.
- Dates count by the calendar in league time ("tomorrow", not "in 2 days"). Old and mistyped links open the page on its
  normal choice.
- Checked again against everything asked for since 2.18 (27 screenshots, both documents) and against the version that was
  live: every heading, tab, column and control was matched to where it is now. Found and fixed: the season record book
  (white on white in light mode, leaders cut off on phones), games Sleeper hasn't posted yet couldn't be opened from
  Scores, three faint labels. Official panel, Data checks, League setup now also checks the two saved-data tables
  (database updates 6 and 7) and gives the one line to run if the site can't read one.
- Checked: every route on a slow connection (what shows before the data arrives) and with Sleeper unreachable, then back.
- Checked: every route at phone and laptop size, and the main ones in four made-up times of year (Week 8, a live
  semifinal Sunday, the Tuesday after, February), light and dark contrast, and every page with broken link values.
