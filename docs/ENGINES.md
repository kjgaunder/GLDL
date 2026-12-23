# How the site works things out

One calculation for each question, used by every page that asks it. Everything here reads; nothing writes to Sleeper.

## Where the numbers come from

| Source | What it gives | Cost |
|---|---|---|
| Sleeper's public API | leagues, rosters, lineups, scores, moves, drafts, projections, weekly stats | free |
| nflverse (GitHub) | every NFL play, injury reports, weekly rosters, snap counts | free |
| DynastyProcess (GitHub, built from FantasyPros) | what every player and pick was worth, week by week, since the end of 2021 | free |
| RosterAudit | today's dynasty values, blended into the site's own ratings | free, needs its link shown |

The heavy work runs in the **data job** (`npm run data`, code in `scripts/data`), not in anyone's browser. Its results are
small files in `public/data`. `.github/workflows/data.yml` runs it every Tuesday and Friday morning for free and saves the
results to the repo's `data` branch; the site reads the newest copy from there, and the copy it shipped with otherwise.
Nothing has to be uploaded or published. If GitHub ever pauses the schedule (it does that to quiet repos), open the
Actions tab and press Enable.

Test it without a connection: `GLDL_SNAPSHOT` (saved Sleeper answers), `NFL_DIR` (nflverse files), `DP_DIR` (values).

## The engines

| Question | Code | How |
|---|---|---|
| What if the schedule had been different? | `lib/universe` | 10,000 legal schedules a season under that season's own format, tiebreakers and playoff rounds. Every real score stays; only who played whom changes. The same season number always gives the same season. |
| Was it a bad call or a bad result? | `lib/decide` | Lineup calls are judged by Sleeper's projections and who was available before kickoff. Mistake: the starter was out or on bye, or projected 5+ points and 40% behind. Questionable: the bench player was projected higher. Hindsight: neither. |
| Drafts, trades, cuts, claims | `lib/gm`, `lib/regret` | Each is read twice: at the market's price that day, and by what happened since. Only the first decides whether it was a mistake. |
| Manager grades | `lib/gm` | Seven grades, compared with every GLDL manager since 2022. Judgment and results are kept apart. |
| His roster with better choices | `lib/rebuilt` | The real history played again from his first day, once with the sensible choice at each decision (what was known then) and once with perfect hindsight. Rosters stay legal the whole way. |
| What injuries cost | `lib/injuryTax` | The best projected lineup with everyone healthy, minus the best with who was really available, week by week. Records are replayed on the real schedule; the range is 75% to 125% of the estimate. The best stand-in is someone at the same position added within three weeks of the injury, by the points he started for while the other man was out. |
| League nemesis | `lib/nemesis` | Out of 100: beating his own normal in other NFL games (30), losses he decided (25), playoffs (25), how often (10), how many meetings (10). Few meetings count for less. |
| Trades, from every side | `lib/tradeBrain` | Six looks: market value, starting lineup, depth with a starter out, a year from now, why the other owner would say yes, and whether the pieces could do more. Feasibility is three words with reasons, never a made-up percentage. Three-team ideas (`findTrios`) come up only when the owner has no realistic deal with you directly and a third team has what he’d take. |
| Rebuild or title run | `lib/tradeBrain`, `lib/aging` | Every make-believe trade is played into the league and everyone is ranked again. Next year's values come from how players of each position and age have moved in five years of market history, with the usual range around them. |
| How long does an aging star have? (time bombs) | `lib/bombMath`, `lib/bombs` | Learned from every NFL starter since 1999. "Went off" means he never again got back over 65% of his usual points a game that season or the next. The chance uses his age, his best season, how this season compares with his usual, and games missed, for each of the next four seasons. It starts at 27 for running backs, 29 for receivers, 30 for tight ends and 34 for quarterbacks. Tested on seasons it hadn't seen: it said 16%, 36%, 61% and 86%, and 17%, 36%, 59% and 83% happened. |
| Who makes the playoffs? | `lib/playoffOdds` | 2,000 plays of every game left, from each team's scoring this season. One answer for every page. "Clinched" and "Eliminated" are proven from every way the games left could go, never rounded up. |
| Who wins this game? | `lib/liveMore` (`remainingFor`), `lib/matchodds` | The points on the board plus what each starter still has coming: his projection before kickoff, the rest of it while he plays, nothing once he's done. The same finals and chances on Home, Scores, the matchup page and GLDL LIVE. |
| Who wins the title? | `lib/titleChance` | Once four teams are left: the chance to win the semifinal, times the chance against each possible opponent. The Playoff picture lists all four; the Your team box on Home shows yours. |
| Did you know? | `lib/discover` | Built from all of the above. When two causes meet (injuries and schedule, say), the season is simulated with both; two estimates are never added together. |

## What the labels mean

**Fact**: it happened. **Calculated**: arithmetic on facts. **Estimated**: rests on projections or prices. **Simulated**: a share of
many made-up seasons. **What if**: one change to something that really happened.

## Limits worth knowing

- 2021 was played outside Sleeper, so nothing before 2022 can be simulated, graded or priced.
- Past prices come from a different source than today's ratings, so they're only compared with each other.
- Kickers, defenses and players nobody was buying had no market price; they count at zero in trades and drafts.
- Injury costs use projections. A player who'd have been a surprise, good or bad, isn't in them.
- Trade offers that were turned down aren't public, so nobody can say what an owner would have accepted.
- The season being played joins the title counts once its Championship is over.

Tests: `src/test/engines.test.ts` and `src/test/refine31.test.ts` (each engine on small examples), `src/test/bombs.test.ts` (time bombs), `src/test/universe.test.ts` (schedules), and
`src/test/savedData.test.ts` (the saved files against each other and the league's history).
