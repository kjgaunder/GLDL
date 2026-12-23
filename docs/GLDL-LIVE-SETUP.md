# GLDL LIVE: one-time Supabase setup

GLDL LIVE works without this (each open browser checks Sleeper every 30 seconds), but with it a free Supabase
job collects scores for the whole league every 30 seconds during game windows, even when nobody has the site
open. That is what keeps history for Momentum and the weekly Recap.

1. Open supabase.com, sign in, and open the GLDL project.
2. Left menu → Database → Extensions. Turn on **pg_cron** and **pg_net** (search each name, flip the switch).
3. Left menu → SQL Editor → New query.
4. Open `supabase/UPDATE-6-LIVE.sql` from the site's files, copy all of it, paste it into the query box, press **Run**.
5. Left menu → Integrations → Cron (or Database → Cron Jobs): you should see `gldl-live-tick` running every 30 seconds.

Cost: $0 on the free plan. Nothing runs outside September–January, noon to 12:30 AM Eastern.
Each new season, an official opening GLDL LIVE points the collector at the new league automatically.

# GLDL LIVE: what's built (Dec 21, 2026)

Tabs: Live Feed, Scoreboard, My Matchup, NFL Games, Leaders, Momentum, Recap, plus TV Mode (📺, or add `?tv=1`).

- Sleeper (official): team totals, player points, lead changes, nail-biters, big swings, bench points, 100/150/200 clubs,
  40-point games. The first update is only a starting point; changes that arrive together share one time.
- ESPN (unofficial, free, no key): NFL scores, clock, down and distance, red zone, scoring plays matched to GLDL
  starters by name and NFL team. Plays already on the board when you open LIVE show as "Earlier". If ESPN stops
  answering, LIVE says so and keeps running on Sleeper.
- Estimates (labeled): win chance and projected finals from Sleeper projections; "unavailable" when more than two
  starters have no projection.
- If the scores hold: division places with the league tiebreakers (regular season) or who wins each playoff game.
- Spoiler delay: Off / 15–120 s / custom, saved in each browser.
- TV Mode: 5 layouts (keys 1–5), ⟳ Rotate (key R) cycles all games → each game in the spotlight → scores + feed →
  your game every 12 s, Full screen, a ticker of big moments.
- Alerts (My Matchup → 🔔): lead changes in your game, your starters' touchdowns/big plays, your starters in the red
  zone. Browser notifications only while LIVE is open; nothing is sent from a server. iPhone needs the site added
  to the Home Screen.
- Recap tab: player of the day, highest score, biggest comeback, closest and wildest games, biggest swing, bench
  regret, your game, key moments. Links to the full weekly Recap page.
- Between games, LIVE shows when the next game starts and a replay of the last finished week. Any week since 2022 can be replayed from the season and week pickers.

Not possible / not included: exact play times (ESPN gives game clock, not wall time, for scoring plays), play-by-play
for players ESPN names differently than Sleeper, push alerts with the site closed (would need a paid push service),
and anything that writes to Sleeper.

Cost: $0. Sleeper and ESPN are free public feeds; the Supabase collector fits the free plan; Netlify free plan.

## History snapshots (for the Time Machine)

After UPDATE-6-LIVE.sql, run `supabase/UPDATE-7-HISTORY.sql` the same way (SQL Editor → New query → paste → Run). It saves the league's rosters (with IR and taxi), traded draft picks and league settings once a day: three small Sleeper requests a day, kept in `history_snapshots`, readable by the site and written only by the database. Safe to run more than once.
