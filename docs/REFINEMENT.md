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
