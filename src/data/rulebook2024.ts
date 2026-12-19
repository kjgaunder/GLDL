// "2024 Official Playing Rules of the Sleeper Dynasty Fantasy Football League", transcribed from the PDF.
// Eight-team era. Personal phone numbers from the preface are intentionally left out.
import type { Block, Rulebook } from './rulebook';

const p = (text: string): Block => ({ t: 'p', text });
const tbl = (head: string[], rows: string[][], num?: number[]): Block => ({ t: 'table', head, rows, num });

export const RULEBOOK_2024: Rulebook = {
  version: '2024',
  firstSeason: '2024',
  pdf: '',
  sections: [
    { letter: 'I', title: 'League basics', page: 1, rules: [
      { id: 'I.1', title: 'Format', blocks: [
        tbl(['Rule 1. League', ''], [['League type', 'Points Per Reception Standard Scoring Dynasty'], ['League size', '8 teams'], ['Playoff size', '4 teams'], ['Season length', 'Regular season Weeks 1–13; post-season Weeks 14–17'], ['Winner’s reward', '$625']]),
        p('Rule 2. Rosters. Rosters will consist of 27 total players per team, including 11 starters each week, plus 4 injured reserve spots. Players lock into roster spots at the beginning of the individual player’s game; changes cannot be made after each player’s game has started.'),
      ] },
      { id: 'I.2', title: 'Deadlines', blocks: [
        tbl(['Date', 'Time', 'Deadline'], [
          ['7/29/24', '8:00 PM', 'Possible punishments announced, then voted on'], ['7/29/24', '11:59 PM', 'League fees due'], ['8/4/24', '11:59 PM', 'Keeper deadline'],
          ['8/5/24', '8:00 PM', 'Final punishment announcement'], ['8/26/24', '7:45 PM', 'Draft'], ['8/27/24', '12:00 AM', 'New draft lottery rules take effect'],
          ['Weekly', '3:00 AM', 'Players clear waivers'], ['9/5/24', '12:00 AM', 'Regular season starts'], ['11/19/24', '11:59 PM', 'Trade deadline'], ['12/5/24', '12:00 AM', 'Regular season ends'],
          ['12/5/24', '12:00 AM', 'Post-season begins'], ['12/19/24', '12:00 AM', 'Championship week begins'], ['12/31/24', '12:00 AM', 'Post-season concludes'], ['1/1/25', '12:00 AM', 'Trades allowed again'],
          ['1/2/25', '12:00 AM', 'Rule change suggestion window opens'], ['1/8/25', '11:59 PM', 'Loser’s punishment date selection'], ['1/16/25', '12:00 AM', 'Rule changes conclude after voting'],
          ['6/30/25', '11:59 PM', 'League punishment must be completed'], ['July or August 2025', '', 'First draft lottery'],
        ]),
      ] },
      { id: 'I.3', title: 'Conduct and strikes', blocks: [
        p('Rule 1. Strikes. Strikes are given to owners for illegal actions, including missing deadlines.'),
        tbl(['Strike', 'Consequence'], [['1', 'None (warning)'], ['2', 'Forfeit next available 2nd-round pick (order: 2nd > 1st > full year)'], ['3', 'Forfeit next available 1st-round pick (order: 1st > full year > all picks)'], ['4', 'Termination from the league']]),
        p('Pick forfeit order when the owner lacks the pick: next available 2nd-round pick, next available 1st-round pick, next full year of picks, all owned picks. A forfeited pick goes to the Commissioner, who uses it to draft a fantasy football legend; the legend is dropped right after the draft.'),
        p('Rule 2. Strike-able offenses. Tanking (deliberately losing for a future advantage, including benching top players or detrimental trades); missing the payment deadline; keeping more than 20 players after the keeper deadline; the last-place owner failing to select a punishment date by January 9; failing to complete the punishment by the chosen date.'),
        p('Rule 3. Issued strikes. The Commissioner issues strikes to the offending owner with a league-wide notice stating the rule broken, the date and the owner’s strike count for the season.'),
      ] },
      { id: 'I.4', title: 'Scoring', blocks: [
        tbl(['Play', 'Points'], [['Passing yards', '+0.04 per yard (25 yards = 1)'], ['Passing TD', '+4'], ['Pass 2-pt conversion', '+2'], ['Interception thrown', '−2'], ['Rushing yards', '+0.1 per yard'], ['Rushing TD', '+6'], ['Rush 2-pt conversion', '+2'], ['Reception', '+1'], ['Receiving yards', '+0.1 per yard'], ['Receiving TD', '+6'], ['Receiving 2-pt conversion', '+2'], ['FG yard', '+0.10'], ['PAT made', '+1'], ['FG or PAT missed', '−1'], ['Fumble lost', '−2'], ['Fumble recovery TD', '+6']], [1]),
        tbl(['Team defense', 'Points'], [['Defense TD', '+6'], ['Points allowed 0 / 1–6 / 7–13 / 14–20 / 21–27 / 28–34 / 35+', '+6 / +5 / +4 / +3 / +1 / −2 / −4'], ['Yards allowed <100 / 100–199 / 200–299 / 350–399 / 400–449 / 450–499 / 500–549 / 550+', '+5 / +3 / +2 / −1 / −3 / −5 / −6 / −7'], ['Sack', '+1'], ['Interception, fumble recovery, safety, blocked kick', '+2 each'], ['Forced fumble, 2-pt conversion return', '+1 each'], ['Special teams TD (unit or player)', '+6'], ['Special teams forced fumble or fumble recovery', '+1']], [1]),
      ] },
    ] },
    { letter: 'II', title: 'Pre-season', page: 5, rules: [
      { id: 'II.1', title: 'Payment', blocks: [p('League fees of $125 are due July 29 at 11:59 PM to the Commissioner or Co-Commissioner. League rewards are held by the Commissioner. Late payment results in a strike, with repeat strikes for continued non-payment.')] },
      { id: 'II.2', title: 'Punishment selection', blocks: [p('The Commissioner and Co-Commissioner select three possible punishments, presented July 29. Owners vote; the majority wins and a tie is decided by coin flip. The punishment is announced August 5, before the draft.'), p('The punishment goes to the owner whose team is lowest in the standings at the end of the regular season.')] },
      { id: 'II.3', title: 'Keepers', blocks: [p('Each owner must reduce their roster to 20 players by August 4 at 11:59 PM. Cut players return to the draft pool. Failing to cut down results in a strike, with possible additional strikes for each following day.')] },
      { id: 'II.4', title: 'Draft lottery', blocks: [
        p('The inaugural draft lottery occurs in July 2025, a week before the keeper deadline, using 2024 results. It affects only the first four picks of round 1. Rounds 2–7 follow reverse standings from the prior season and playoff results.'),
        tbl(['Reverse regular-season standing', 'Points'], [['Last place', '9'], ['2nd last', '7'], ['3rd last', '5'], ['4th last', '4']], [1]),
        tbl(['Losers bracket finish', 'Points'], [['Winner', '3'], ['Runner-up', '2'], ['3rd place', '1'], ['Last', '0']], [1]),
        p('31 points total; each point is about a 3.2% chance at the first pick. The Commissioner draws paper slips from a mixer with an eyewitness and video recording. A name drawn again after already being selected is discarded. The 1st, 2nd and 3rd names drawn get picks 1–3; the unpicked name gets pick 4. If a pick has been traded, the original draftee’s name is used.'),
      ] },
      { id: 'II.5', title: 'Draft', blocks: [p('Seven rounds, 3 minutes per pick; unmade picks are auto-picked by Sleeper. No waiver claims or free-agent pickups before the draft. Before the lottery, the first four picks of each round went by reverse standings and the next four by playoff finish. The 2024 draft was August 26 at 7:45 PM.')] },
    ] },
    { letter: 'III', title: 'In season', page: 7, rules: [
      { id: 'III.1', title: 'Standings', blocks: [p('Regular season Weeks 1–13. Standings: Record > Points For > Points Against. The Commissioner uploads a weekly recap video. Standings set draft position, waiver position and playoff seeding.')] },
      { id: 'III.2', title: 'Transactions', blocks: [p('Trade deadline November 14 at 11:59 PM. All trade types are allowed as long as they are not made to purposely weaken a team. Waivers reset weekly by standings (lowest seed first); a successful claim moves the owner to the bottom. Players clear waivers Wednesdays at 3:00 AM; players dropped after the weekly deadline have a one-day waiver.')] },
      { id: 'III.3', title: 'Playoffs', blocks: [p('Weeks 14–17. Each playoff game lasts two weeks. The top four teams qualify: 1 vs 4 and 2 vs 3; winners play for the championship, losers for 3rd place.'), p('Playoff finish sets picks 5–8 of each round: champion 8th, runner-up 7th, 3rd place 6th, 4th place 5th.'), tbl(['Champion', 'Runner-up', '3rd place', '4th place'], [['$625 and the trophy', '$250', '$125 back', 'No prize']])] },
      { id: 'III.4', title: 'Losers bracket', blocks: [p('Weeks 14–17, two weeks per matchup. Results feed the next draft lottery. Teams eliminated before the playoffs and the 4th-place playoff finisher lose their $125. The owner with the worst regular-season standing receives the league punishment.')] },
    ] },
    { letter: 'IV', title: 'Off-season', page: 8, rules: [
      { id: 'IV.1', title: 'League punishment', blocks: [p('The 8th seed at the end of the regular season receives the punishment voted on before the season. The loser picks a date and time by January 8 at 11:59 PM; it must happen between January and June, with one reschedule of up to a week allowed. Refusing results in one or more strikes.')] },
      { id: 'IV.2', title: 'Rule changes', blocks: [p('Anyone may suggest a rule change. Changes take effect the next pre-season. Votes run January 3–16, one rule at a time; a majority (5–3 or better) is required, and a tie triggers a re-vote.')] },
      { id: 'IV.3', title: 'Transactions', blocks: [p('Trades reopen January 3. Rosters still must be cut down before the draft. No waiver or free-agent pickups in the off-season; the free-agent pool goes into the draft.')] },
    ] },
  ],
};
