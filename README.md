# GLDL: Great Lakes Dynasty League

Public league site for the GLDL: season-aware home, live Sleeper matchups and brackets, standings with the C4 tiebreakers, calendar, searchable rulebook and league history. Sleeper stays the place for lineups, trades, waivers and the draft. The site only reads from Sleeper.

## Status: all three stages built

| Stage | Scope | State |
|---|---|---|
| 1 | Live Sleeper adapter, season chain, season-aware Home (regular / playoffs / offseason), matchups, ticker, C4 standings, F1–F3 brackets, calendar (list + month), rulebook with deep links, history (seasons, all-time, managers, head-to-head, record book, trophy room), traded-pick ownership, lottery base entries, connection check | **Built and tested** |
| 2 | Transaction search, player timelines, trade tree (visual + list), trades with production, draft classes and traded-pick tracker, power rankings, all-play luck, schedule strength, optimal lineups and missed points, weekly recap, playoff odds with proven clinches, scenario picker, What If schedules (two modes), B2 award leaders, C2 schedule generator engine | **Built and tested** |
| 3 | Owner accounts with a league code, roles with A1 succession, official panel (dates, announcements, members, moderation, ballots, schedule, lottery, settings), public suggestions with spam protection, official proposals (A4/B3), anonymous team-level rule votes, manager-level punishment rounds, meeting mode for phones and a shared display, C2 schedule generate/validate/publish/reveal/export, lottery odds, simulator, official once-per-season draw with replayable reveal and receipt, G2 draft order, keeper tracker | **Built and tested.** Needs the free Supabase project below to switch on |

Without the database connected, stage 3 pages say so plainly instead of pretending to work. The lottery odds, simulator, G2 order and keeper tracker work without it.

## Run it

```bash
npm install
npm run dev          # http://localhost:5173
npm test             # every calculation, the pages, and the server rules against the real migration
npm run build        # static site in dist/
```

Fixture mode: add `?fixture=1` before the `#` (for example `http://localhost:5173/?fixture=1#/`). It loads a labeled snapshot of real Sleeper responses read on Dec 19, 2026. It never mixes with live data, and anything that wasn't captured shows as unavailable instead of empty. `VITE_SNAPSHOT=1 npm run build` makes a build that always runs on the snapshot. The claude.ai preview uses this build, because artifacts can't call outside APIs.

## Deploy (free)

The stage 1 site is static files that call `api.sleeper.app` from the visitor's browser. Any free static host works.

- **Cloudflare Pages** (recommended): connect the repo, build command `npm run build`, output `dist`. Free tier: unlimited requests and bandwidth, 500 builds per month.
- **Netlify** or **Vercel**: same settings. Their free tiers are plenty for ten owners.
- **GitHub Pages**: works as is (`base: './'` and hash routing, so no rewrite rules are needed).

Custom domain: optional, about $10–12 a year. It's the only cost.

Links look like `/#/rules/C4`, `/#/explore/h2h?a=kyle-gaunder&b=ryan-gaunder`.

## How things are worked out

`docs/ENGINES.md` explains every calculation, where its numbers come from, what the labels mean and the limits. The heavy work
(other schedules, grades, injuries, nemeses) runs in a free GitHub job twice a week (`.github/workflows/data.yml`) and lands on
the repo's `data` branch, where the site reads it. `npm run data` runs it by hand.

## Where the data lives

| File | Contents | Who edits |
|---|---|---|
| `src/data/league.ts` | Root league ID, people, Sleeper user ID → person map, season overrides, divisions, officials, phase override, items flagged for officials | Assistant to the Commissioner |
| `src/data/history.ts` | 2021–2026 season facts from the history PDF (champions, punishments, standings) | Officials |
| `src/data/rulebook.ts` | 2027–28 rulebook (current) | Officials, after A4 votes |
| `src/data/rulebook2026.ts` | 2026–27 Pre-Draft Edition (archive) | — |
| `src/data/rulebook2024.ts` | 2024 rulebook (archive, eight-team era) | — |
| `src/data/seasonRules.ts` | Which rulebook governs which season and draft | Assistant to the Commissioner |
| `src/data/calendar.ts` | Events with confirmed / tentative / approximate status | Officials |

Editing these files is how changes work until the stage 3 admin panel exists. Edit on GitHub and the host redeploys in about a minute.

## How the Sleeper data works

- Every ID is a string. Root league `1316434193596567552` was checked on Dec 19, 2026: "Great Lakes Dynasty League", season 2026, 10 rosters, status `post_season`.
- The site walks `previous_league_id` back: 2026 → 2025 → 2024 → 2023 → 2022. 2021 was played outside Sleeper and comes from the PDF only, with unknowns left blank.
- **Renewal**: each visit asks Sleeper whether a returning owner has a league for the next season whose `previous_league_id` points back to the current one. It switches only when there's exactly one match. If there's more than one, it stays put and the connection check offers manual selection.
- **Owners** map by Sleeper user ID. Wins stay with the person, never the roster slot. Unmapped accounts show as "unmapped" and are listed on the connection check.
- **Caching**: IndexedDB with request sharing. Live week scores refresh about every 45 seconds while the page is visible and every 5 minutes when hidden. Past weeks of the current season refresh every 6 hours, so stat corrections come through. Archived seasons are cached for 30 days. The player index (about 5 MB) loads after the page and refreshes at most daily. If Sleeper fails, the last saved data shows with a stale label.
- **Postseason 2022–2025** comes from Sleeper's brackets, including two-week rounds (scores are summed and labeled). **2026 onward** follows F1–F3 from C4 seeds. Each game is checked against Sleeper's actual pairing, and any mismatch is flagged.
- **Champions** are crowned only once Sleeper marks the season `complete`. There are no projected winners.

## Which rulebook applies

- **2026 season onward** follows the current rulebook (2027–28): C4 tiebreakers with head-to-head, F1 divisional playoffs, G1 lottery and G2 draft order. That includes the Feb 14, 2027 lottery and the June 30, 2027 keeper cuts.
- **2026–27 Pre-Draft Edition**: archived on the Rules page, with a list of where it differs from the current rules. It supplies the 2026 calendar dates only.
- **2024 rulebook** (eight-team league): archived. Its standings order (Record > PF > PA) is used for calculations on the 2022–2025 seasons. Phone numbers from the original are left out, and the PDF isn't hosted.
- The Rules page has a version switcher (`#/rules/D1?v=2026`, `#/rules/II.4?v=2024`).

## Flagged for officials

The connection check page lists these, and they also show next to the affected data:

1. **2022 final.** Sleeper's score gives Ryan the win, 310.36–309.02. The PDF names both Ryan and Kyle Krager champions. Both titles are kept. Head-to-head counts the game by Sleeper's score.
2. **2022 champion.** The 2024 rulebook's winner history lists Kyle Krager as the 2022 champion (Ryan runner-up), Sleeper's score favors Ryan, and the history PDF names both.
3. **B2 awards.** The criteria for Most Improved, Free Agent Acquisition and Rookie of the Year need tightening.
4. **2021.** Ranks 1–4, records and points are unknown.
5. **Jacob Gaunder before 2023.** His mapped account (`Gaunder32New`) appears in 2023–24. If he used a different account in 2022, add it to `OWNER_MAP`.

## Update 4 (December 20, 2026): player valuation model v2

Run **`supabase/UPDATE-9-UNTRADEABLES.sql`** once in Supabase → SQL Editor after update 8 (safe to run again; it changes no existing data). It adds each team's "won't trade" list to the trade block. Until it is run, blocks save as before and the site says the list needs the update.

Run **`supabase/UPDATE-4.sql`** once in Supabase → SQL Editor (safe to run again). It adds the `value_snapshots` table that stores one row per player per day: Win-Now, Dynasty and Trade ratings, ranks, confidence and the model version. The first signed-in member to open Player values each day saves that day's snapshot from their browser; nobody can write a past date, and rows are never changed. History charts and 30-day risers/fallers read only recorded days.

Run **`supabase/UPDATE-5.sql`** once in Supabase → SQL Editor (safe to run again). It lets an official save rebuilt past values (Official panel → Settings → Rebuild past values): one set per regular-season week since 2022, worked out from Sleeper's weekly stats with GLDL scoring only. They're stored under a separate `rebuilt-` model name, can only be saved by officials, and never overwrite anything.

The engine lives in `src/lib/valuation.ts` (weights and curves in `MODEL`). Every screen reads it through `src/lib/values.ts`. Officials see a diagnostics table on Player values with every input behind a rating. Not connected yet: outside dynasty market prices (needs a source whose terms allow it), GLDL trade-market premiums, snap and usage data.

## Update 3 (December 20, 2026)

If the site already runs on Supabase, run **`supabase/UPDATE-3.sql`** once in Supabase → SQL Editor (safe to run again; it changes no existing data). New sites just run `SETUP.sql`, which now includes it.

What's new on the server side:
- **Password reset codes.** An official opens Official panel → Members → *Password reset code*. The site shows a 10-character code once (valid 24 hours, five tries). The member enters it under *Forgot password?* on the sign-in page and picks their own new password. Nothing is emailed, and officials never see passwords.
- **Keepers** (D2, up to 20). Owners use the Keepers page; officials see status, warnings and can finalize under Official panel → Keepers. The deadline is June 30 at 11:59 PM ET unless the setting `keeper_deadline_<season>` overrides it.
- **Retire From League** (A3). Members send a request from My account; officials acknowledge or complete it under Requests. A request never removes access, rosters or history.
- **Lottery unlock.** A lottery locked by mistake before the draw can be unlocked with a reason. Drawn results can never be unlocked.
- **Traded lottery picks** carry base entries only; the server refuses bonus entries on a traded pick.

Everything else in this update runs in the browser and reads Sleeper, so it needs no setup. The checklist of every requested change, with status and notes, is in `docs/CHECKLIST.md`.

## Turning on sign-in, voting and the official tools (about 10 minutes, free)

1. **Create the database.** At supabase.com, make a free account and a new project (region: US East). Wait for it to finish.
2. **Run the setup.** Supabase → SQL Editor → New query. Paste all of `supabase/SETUP.sql` and press Run.
3. **Set the league code.** New query: `select public.admin_set_join_code('your-code-here');` (6+ characters) and Run. Officials can change it later in the Official panel.
4. **Turn off email confirmation.** Authentication → Sign In / Providers → Email: keep Email on, keep “Allow new users to sign up” on, and turn **off** “Confirm email”. Nothing is ever emailed, so no email service is needed.
5. **Connect the site.** In Supabase press **Connect** (or Settings → API Keys): copy the Project URL and the publishable key (`sb_publishable_…`) into Netlify → Site configuration → Environment variables as `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`, then Deploys → Trigger deploy. (A legacy anon key also works as `VITE_SUPABASE_ANON_KEY`.)
6. **Join.** Open the site, create your account with the league code and pick your name. Then send the other owners the link and the code. Ryan, Alex and Kyle are seeded as Commissioner, Co-Commissioner and Assistant; Curtis and Josiah each get their own account on the shared team.

Anyone can make a login, but only someone with the league code can link it to an owner, a name can only be claimed once, and five wrong codes lock an account out for an hour. Officials can free a claimed name (Official panel → Members). For a forgotten password: free the name there, delete that login in Supabase → Authentication → Users, and the owner signs up again.

**Optional: keep it awake and backed up.** In the GitHub repo, add secrets `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_DB_URL`. `.github/workflows/keepalive.yml` pings twice a week, because free projects pause after a week of inactivity. `backup.yml` saves a weekly `pg_dump`, kept for 90 days. Without it, a paused project is restored with one click in the Supabase dashboard.

**Free-tier limits that matter here:** projects pause after 7 days with no activity (the keep-alive covers this); a 500 MB database (GLDL will use a few MB); no email is sent.

### What the server enforces

Every write goes through a Postgres function that checks who is calling. The tables can't be written to directly.

- **Roles**: owners are matched by sign-in email. Officials (A1 ranks 1–3) get the official actions. The panel's “Who rules?” helper applies the A1 succession.
- **Proposals**: the A4 deadline is checked in ET on the server, and officials can move tentative dates. There's one punishment proposal per manager and unlimited rule proposals. Used punishments are refused. Punishment ideas stay hidden from other owners until the meeting reveal, and rule proposals publish at the posting time.
- **Public suggestions**: no account needed. There's a hidden spam-trap field, a minimum fill time, a cap per device and IP address, and a daily cap. Suggestions are labeled unverified and only appear after moderation. They never become ballot items on their own.
- **Rule votes**: sign-in is required, and the database allows exactly one ballot per team, so Curtis and Josiah share one vote and a simultaneous second vote is refused. "Who voted" and "what they chose" live in separate tables with no shared key, team or time. Totals stay hidden until close. A rule needs six Pass votes. A 5–5 tie between two options is settled by a coin flip drawn on the server and recorded. Text votes and absent teams' votes can be recorded by an official, and the action log never stores the choice.
- **Punishment rounds (B3)**: manager-level votes. Round 1 is three votes for different proposals each, and the top three advance. Round 2 is one vote each, and the most-voted proposal is out. Ties are broken by a secure random draw that gets recorded. Each finalist is assigned a random NFL team, and an official records the Madden winner. The winning punishment joins the never-repeat list.
- **Lottery (G1)**: officials prepare the inputs from Sleeper. Missing trade timing and unknown bonuses are flagged, and a ruling note is required before locking. The draw is atomic and once per season, uses `gen_random_bytes` with rejection sampling, and removes only the winning pick's entries. Simultaneous clicks are serialized and refused. Inputs, results, tickets and timestamps are stored, and every reveal replays the saved outcome. The public simulator never touches the database.
- **Schedule (C2)**: the server re-validates every saved schedule: 14 weeks, 5 games a week, one game per team, Rivalry Week, 8/2/4, and spacing. Only one schedule can be published per season. Weeks can be revealed one at a time at the meeting, and the schedule can be copied as text or CSV for manual entry in Sleeper.

**Privacy limits**: someone with full administrator access to the database could, in principle, infer the order of ballots from storage internals or logs. A vote recorded by an official is known to that official. Ballot choices are never shown to officials in the app.

### Annual rollover

1. After the renewed Sleeper league exists, open `/#/status`. The site switches on its own when the renewal is unique; otherwise, pick the league ID there.
2. Add the next rulebook version to `src/data/rulebook.ts` if rules changed (keep the old one), and extend `src/data/calendar.ts`.
3. Official panel → Dates: set the next proposal window. Then run the lottery, proposals, meeting and schedule for the new season.
4. Add new owners to `OWNER_MAP` and `members`. Former owners stay in history with the former-member label.

## Stage 2 notes

- **Trade tree**: assets are players (`player:<id>`) and picks (`pick:<season>:<round>:<original roster>`). A pick becomes the player selected with it (original owner comes from the draft's `slot_to_roster_id`). Each asset is followed to its next trade, draft, drop, or "still held". Multi-team deals, loops (guarded) and gaps ("unknown") are handled. A package's value is never copied onto each asset. Production counts only each holder's own weeks, split into points produced and points started.
- **Analytics**: all-play, expected wins, luck, power (60% all-play + 25% last-four-weeks all-play + 15% win %), past and remaining strength of schedule, and optimal lineups from each season's slots. The greedy fill is provably optimal for GLDL's nested slots (position ⊂ FLEX ⊂ SUPER_FLEX). Formulas are on the page.
- **Playoff odds**: 4,000 seeded simulations. Proven clinches come from enumerating every win/loss outcome (≤ 16 games left), and any tie that falls to Points For counts against the team. You can rewind to any week of a past season.
- **What If**: "same opponents, new weeks" for any season, or "new opponents" under C2 (10 teams) or round robins (8-team seasons, whose rules aren't documented). Real weekly scores stay attached, only completed weeks count, and official data is never touched.
- **Recap**: fixed templates from final scores. The jokes are only used when the numbers support them.
- **Awards (B2)**: leaders are computed where the data allows. Most Improved, Free Agent Acquisition and Rookie of the Year are labeled pending official selection.

## Tested in stage 1

Unit (Vitest, 119 passing across all stages). Stage 2 tests: 40 random C2 schedules all valid (70 games, 5/week, 8/2/4, spacing, Rivalry Week), a stricter spacing setting, rerolls differ, all-play/xW/luck, remaining SOS, optimal lineup with superflex, reproducible simulations (exactly six qualify per run), clinch/elimination proofs, scenario picks, What If keeps scores and uses completed weeks only, trade tree through pick → player → later trade, a three-team package, a drop, future vs completed-draft picks, production vs started, and a render smoke test. Stage 1 tests: C4 win% with ties; two-way and multi-way head-to-head with restart; fall-through to PF, PA and a recorded coin flip; F1–F2 seeding; F3 higher-seed and equal-seed ties; placements 1–10; no champion before completion; ET conversion across DST; NFL-relative events never get exact times; owner mapping; the joint Curtis/Josiah team; 2026 seeds matching the PDF; both 2022 champions; 2021 left blank; Jake Taylor vs Jake Bushu and John Baird vs Jacob Gaunder kept apart; joint games counted once.

Visual: Home, League, Rules deep links, Explore, Season, Head-to-head, Draft, Calendar, Power, Odds, What If, Recap and Transactions checked at 375 px and 1366 px in fixture mode. The fixture includes all 140 real 2026 weekly team scores, which reconcile exactly with Sleeper's season W-L, PF and PA.

**Not yet verified against live Sleeper from a browser or a live Supabase project.** Stage 3 server logic is tested by running the actual migration in an in-process Postgres (PGlite) with Supabase-style roles: 19 server tests cover duplicate and simultaneous draws, unauthorized access, anonymous voting, the shared-team ballot, deadlines and overrides, the six-vote threshold, the coin flip, the punishment rounds, spam limits and schedule validation. A contract test checks that every browser call matches a database function. The screens are smoke-tested with isolated data. Transactions, drafts and player-level points (trade tree, timelines, draft classes, missed points, player awards) have only been tested with isolated test data, because the snapshot doesn't include them. The build sandbox couldn't reach `api.sleeper.app`. The responses were read through a fetch tool and used for the fixtures. Open `/#/status` on the deployed site and press **Run connection check**. It tests every endpoint, the season chain, the owner map and renewal.
