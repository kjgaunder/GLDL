// GLDL 2027–28 Rulebook, transcribed from the PDF (layout checked against rendered pages).
// To add a new version, append another Rulebook to RULEBOOKS; never edit an older one in place.

export type Block =
  | { t: 'p'; text: string }
  | { t: 'table'; head: string[]; rows: string[][]; num?: number[] }
  | { t: 'list'; items: string[] };

export interface Rule { id: string; title: string; blocks: Block[] }
export interface Section { letter: string; title: string; page: number; rules: Rule[] }
export interface Rulebook { version: string; firstSeason: string; pdf: string; sections: Section[] }

const p = (text: string): Block => ({ t: 'p', text });
const tbl = (head: string[], rows: string[][], num?: number[]): Block => ({ t: 'table', head, rows, num });

export const RULEBOOK_2027: Rulebook = {
  version: '2027–28',
  firstSeason: '2027',
  pdf: 'GLDL-2027-28-Rulebook.pdf',
  sections: [
    { letter: 'A', title: 'League management & voting', page: 4, rules: [
      { id: 'A1', title: 'Who makes a ruling?', blocks: [
        tbl(['Office', 'League Official', 'Responsibility'], [
          ['Commissioner', 'Ryan Gaunder', 'Makes final league decisions'],
          ['Co-Commissioner', 'Alex Warman', 'Rules when the Commissioner is involved'],
          ['Assistant to the Commissioner', 'Kyle Gaunder', 'Administers Sleeper and serves as backup'],
        ]),
        p('If the Commissioner is a party to a dispute, the Co-Commissioner makes the final ruling. If the Co-Commissioner cannot rule, the Assistant decides.'),
        p('If the Commissioner, Co-Commissioner and Assistant to the Commissioner are all involved in a dispute, a league-wide vote decides the outcome. Each team has one vote and the usual six-of-ten threshold applies.'),
      ] },
      { id: 'A2', title: 'Manager responsibilities', blocks: [
        p('Each team manages its roster, sets lineups, drafts, trades and votes. Stay active, respect other managers and keep trash talk friendly. Use the League Group Chat for announcements and side chats or Sleeper messages for trade discussions.'),
        p('Try to settle disputes directly before contacting a League Official. Cheating, collusion, exploiting Sleeper and missing deadlines are infractions. The Commissioner considers severity, intent and context. Serious or repeated violations can lead to removal.'),
      ] },
      { id: 'A3', title: 'Leaving the league', blocks: [
        p('Managers may leave at any time. When possible, announce plans on Draft Lottery Day or give a League Official at least two months’ notice before the next meeting. The replacement inherits the roster, draft picks and all outstanding trade obligations.'),
      ] },
      { id: 'A4', title: 'Proposals and rule changes', blocks: [
        p('August dates are tentative. By August 1 at 11:59 PM ET, each manager may send the Commissioner one punishment proposal and any number of rule proposals. Late submissions are excluded. The Commissioner posts rule proposals in the League Group Chat on August 4 at 8 PM ET. Punishment ideas stay private until the meeting.'),
        p('At the annual meeting, a League Official presents each rule for discussion. Absent teams must submit votes to an official before the meeting. Each team has one vote. A rule needs six of ten Pass votes. A coin flip settles a 5–5 tie between two options. Changes apply to the upcoming season unless stated otherwise.'),
      ] },
    ] },
    { letter: 'B', title: 'Annual meeting & punishment', page: 5, rules: [
      { id: 'B1', title: 'Annual meeting • Saturday, August 7 (provisional)', blocks: [
        p('Meet at the Commissioner’s house unless another location is announced. All managers are expected to attend. Notify a League Official in advance if you cannot make it.'),
        tbl(['Time (ET)', 'Agenda'], [
          ['4 PM', 'Arrival, social time and league fees'], ['4:30 PM', 'Awards and Championship trophy'],
          ['4:45 PM', 'Punishment selection'], ['5 PM', 'Rule change votes (A4)'], ['6 PM', 'League draft (G3)'],
          ['After the draft', 'Schedule release (target 8 PM)'],
        ]),
        p('Pay the Commissioner $125 at the meeting. Teams that missed the previous playoffs also bring $25 each for the group pizza order.'),
      ] },
      { id: 'B2', title: 'Awards', blocks: [
        tbl(['Award', 'Selection'], [
          ['MVP', 'Highest-scoring player'], ['Manager of the Year', 'Highest-scoring team'],
          ['Most Improved Team', 'Most additional wins and points'], ['Unluckiest Team', 'Most Points Against'],
          ['Trade Maker', 'Most trades'], ['Free Agent Acquisition', 'Highest-scoring free agent pickup'],
          ['Rookie of the Year', 'Highest-scoring draft pick'], ['Playoff MVP', 'Highest-scoring playoff player'],
        ]),
      ] },
      { id: 'B3', title: 'Punishment selection and completion', blocks: [
        p('Reveal all submitted punishment proposals. Previously used punishments, including the Beer Mile and Armpit Waxing, cannot repeat.'),
        { t: 'list', items: [
          'Round 1 • Each manager casts three votes. The top three proposals advance.',
          'Round 2 • Each manager votes once. Eliminate the proposal with the most votes.',
          'Break any tie in Round 1 or 2 by drawing randomly among the tied proposals.',
          'Round 3 • Randomly assign each finalist an NFL team. Run a CPU vs. CPU Madden game on Xbox 360 during the meeting. The winning team’s proposal becomes the punishment.',
        ] },
        p('The Toilet Bowl Final loser must complete it by the following June 30 keeper deadline. Refusal or failure to finish by then results in removal from the league.'),
      ] },
    ] },
    { letter: 'C', title: 'Divisions, schedule & standings', page: 6, rules: [
      { id: 'C1', title: '2027–28 divisions', blocks: [
        p('The original random draw set the divisions below. They stay the same each season unless the league approves a change under A4.'),
        tbl(['Division 1', 'Division 2'], [
          ['Kyle Gaunder', 'Ryan Gaunder'], ['Alex Warman', 'Jake Taylor'], ['Lucas Meyer', 'Kyle Krager'],
          ['Colin Brushwyler', 'Creighton Lee'], ['John Baird', 'Curtis Elliot & Josiah Goff (one team)'],
        ]),
      ] },
      { id: 'C2', title: 'The 14-game schedule', blocks: [
        p('Week 1 is Rivalry Week. Use the previous season’s standings at the end of Week 14 to pair matching seeds across divisions. First plays first, second plays second and so on.'),
        tbl(['Opponent group', 'Meetings per team', 'Games'], [
          ['Four division opponents', 'Twice each', '8'], ['Opposite-division rival', 'Twice', '2'], ['Other four teams', 'Once each', '4'],
        ], [2]),
        p('Randomize Weeks 2–14 without weighting by prior finish. Leave at least three weeks between meetings. The rivalry rematch can fall in any week that meets this rule.'),
      ] },
      { id: 'C3', title: 'Matchup results', blocks: [
        p('Each team plays once a week. Higher score wins. Regular-season ties stand. All official Sleeper stat corrections count, even if the winner changes. The Commissioner rules on canceled or postponed games.'),
      ] },
      { id: 'C4', title: 'Standings and tiebreakers', blocks: [
        p('Rank teams by winning percentage. Break ties in this order.'),
        { t: 'list', items: ['Head-to-head record among tied teams', 'Higher Points For', 'Higher Points Against', 'Coin flip'] },
        p('When one team separates, restart with head-to-head for the remaining teams. If the records match, move to Points For. Maximum Points For is a Sleeper statistic only.'),
      ] },
    ] },
    { letter: 'D', title: 'Rosters, keepers & lineups', page: 7, rules: [
      { id: 'D1', title: 'Roster limits and injured reserve', blocks: [
        tbl(['Category', 'Limit or eligibility'], [
          ['Active roster', '27 players, including starters'], ['Injured reserve (IR)', '4 additional spots'],
          ['Position limits (active roster; IR and taxi do not count)', '5 QBs, 3 kickers and 3 defenses'], ['RB, WR and TE', 'No separate position limits'],
        ]),
        p('Sleeper designations Out, NA, DNR/Holdout and Doubtful qualify for IR. Suspended players do not qualify. Sleeper locks roster moves if a team exceeds the roster limit or keeps an ineligible player on IR.'),
      ] },
      { id: 'D2', title: 'Keeper cuts and draft exception', blocks: [
        p('Return all IR players to the roster before cuts. By June 30 at 11:59 PM ET each year, keep up to 20 players at any positions within league limits. The Commissioner decides penalties for missed cuts.'),
        p('Fill open spots through the draft and waivers. The roster cap is suspended during the draft. Return to 27 active players or fewer before playing to avoid a roster lock.'),
      ] },
      { id: 'D3', title: 'Weekly lineup', blocks: [
        tbl(['Starting slots', 'Eligible positions'], [
          ['4 individual offensive slots', '1 QB, 1 RB, 1 WR and 1 TE'], ['4 Flex', 'RB, WR or TE'],
          ['1 Superflex', 'QB, RB, WR or TE'], ['2 specialist slots', '1 kicker and 1 team defense'],
        ]),
        p('Start players scheduled to play that week. Rebuilding for draft position is allowed, but teams still in contention may not field an obviously noncompetitive lineup. After elimination, competitive lineups are optional. The Commissioner decides penalties for inactive starters, including late scratches.'),
      ] },
      { id: 'D4', title: 'Auto-subs and kickoff locks', blocks: [
        p('Each team gets two auto-subs per week. Before either player’s game starts, assign a bench player to a questionable starter. Sleeper inserts the backup if the starter is ruled inactive.'),
        p('Once a player’s game starts, that player cannot be dropped, traded or moved into or out of the lineup. The Commissioner may correct a lineup if a genuine technical issue prevented a change before kickoff.'),
      ] },
    ] },
    { letter: 'E', title: 'Waivers & trades', page: 8, rules: [
      { id: 'E1', title: 'Waivers and free agency', blocks: [
        tbl(['Period', 'How players become available'], [
          ['After the draft', 'Tentative first run August 11 at 3 AM ET, then free agency'],
          ['NFL opening day', 'In-season waivers begin on the first NFL regular-season game day'],
          ['Regular season and playoffs', 'Claims process Wednesdays at 3 AM ET'],
          ['Championship week', 'Final run Wednesday of Week 17 at 3 AM ET'],
          ['After the Championship', 'Waivers and free agency close until the next post-draft run'],
        ]),
        p('Preseason priority follows the draft’s second-round order. During the season and playoffs, priority resets each Wednesday in reverse standings order. The lowest-ranked team goes first. A successful claim moves that team to the back of the line.'),
        p('Preseason free agency runs until NFL opening day. In season, free agents are available after each run until their games lock. Dropped players spend 24 hours on waivers before reaching free agency. Eliminated teams retain access through the Championship.'),
      ] },
      { id: 'E2', title: 'Trade window', blocks: [
        p('All teams in the trade must accept before the final NFL game of Week 14 ends. A trade accepted in time may finish processing after the deadline.'),
        p('Trading reopens immediately after the Championship. Trades before keeper cuts are discouraged because all teams must meet the keeper limit. While waivers are closed, manage rosters through trades, cuts and the keeper and draft process.'),
      ] },
      { id: 'E3', title: 'Players, picks and custom trades', blocks: [
        p('Use Sleeper when possible. There is no limit on the number of teams, players or picks in a trade. Standard trades may include draft picks up to three years out.'),
        p('The Commissioner must confirm custom terms outside Sleeper, including protected picks, high/low pick swaps and picks more than three years out.'),
      ] },
      { id: 'E4', title: 'Review and vetoes', blocks: [
        p('Managers must act in their own team’s interest. Accepted trades enter a 24-hour review. In-person trades during the draft are exempt and can include rostered players, current picks and future picks.'),
        p('All three League Officials discuss potential vetoes. The Commissioner may veto collusion or a grossly unfair deal. If the Commissioner is involved, the succession rule in A1 applies.'),
      ] },
    ] },
    { letter: 'F', title: 'Playoffs & payouts', page: 9, rules: [
      { id: 'F1', title: 'Championship bracket', blocks: [
        p('The top three teams in each division qualify. The No. 1 seeds get a first-round bye. Teams stay within their divisions until Week 17, except for the fifth-place game.'),
        tbl(['Round', 'Matchups'], [
          ['Week 15 • Wild Card', 'No. 2 plays No. 3 in each division.'],
          ['Week 16 • Semifinals', 'Each No. 1 plays its division’s Wild Card winner.'],
          ['Week 16 • Fifth place', 'The Wild Card losers play. Draft order is unaffected.'],
          ['Week 17 • Championship', 'The two semifinal winners play for the title.'],
          ['Week 17 • Third place', 'The two semifinal losers play for third.'],
        ]),
      ] },
      { id: 'F2', title: 'Losers bracket and Toilet Bowl', blocks: [
        p('Division seeds set the first matchups. Overall regular-season standings determine base lottery entries separately under G1.'),
        tbl(['Round', 'Matchups'], [
          ['Week 15 • Opening round', 'No. 4 plays No. 5 in each division.'],
          ['Week 16 • Seventh place', 'The two winners play for seventh and eighth.'],
          ['Week 16 • Toilet Bowl Final', 'The two losers play for ninth and tenth.'],
        ]),
        p('The Toilet Bowl winner finishes ninth and avoids punishment. The loser finishes tenth and must complete the punishment under B3.'),
      ] },
      { id: 'F3', title: 'Postseason ties', blocks: [
        p('The higher seed wins a tied postseason matchup. For equal seeds across divisions, compare regular-season standings using C4.'),
      ] },
      { id: 'F4', title: 'Prize money', blocks: [
        tbl(['Champion', 'Runner-up', 'Third place'], [['$875', '$250', '$125']], [0, 1, 2]),
        p('The Commissioner distributes the $1,250 prize pool within two weeks of the Championship.'),
      ] },
    ] },
    { letter: 'G', title: 'Draft lottery & draft order', page: 10, rules: [
      { id: 'G1', title: 'Draft lottery', blocks: [
        p('On Super Bowl Sunday at 5 PM ET, League Officials announce the first four picks for the next draft. Each non-playoff team’s original first-round pick enters the lottery. Rank those teams seventh through tenth by overall regular-season standings, regardless of division.'),
        tbl(['Regular-season rank', 'Base entries'], [['7th', '11'], ['8th', '12'], ['9th', '13'], ['10th', '14']], [1]),
        tbl(['Losers bracket finish', 'Bonus entries'], [['7th', '+2'], ['8th', '+1'], ['9th', '0'], ['10th', '0']], [1]),
        p('Read the two halves separately. Start with the regular-season rank, then add the bonus for the team’s actual losers bracket finish. A traded first-round pick keeps its original entries and cannot earn any more.'),
        p('Pool the entries and draw one at a time for 1.01 through 1.04. After each draw, remove all remaining entries for that pick. Leave entries for any other picks held by the same manager in the pool.'),
      ] },
      { id: 'G2', title: 'Remaining draft order', blocks: [
        tbl(['Pick', 'Original assignment'], [
          ['1.05 and 1.06', 'Wild Card losers'], ['1.07 and 1.08', 'Fourth place, then third place'],
          ['1.09 and 1.10', 'Runner-up, then champion'], ['Rounds 2–7', 'Reverse final placement, unaffected by the lottery'],
        ]),
        p('Use reverse regular-season standings to order the Wild Card losers in every round, regardless of the fifth-place result. Traded picks go to their current owners.'),
      ] },
      { id: 'G3', title: 'Live draft', blocks: [
        p('The annual meeting includes a seven-round linear draft. Each round follows the order set by the previous season’s results and G1–G2. The pool includes free agents, released players and incoming NFL rookies.'),
        p('Each team has two minutes to pick. If time expires, swap that pick with the next one. For example, if 1.04 times out, the team holding 1.05 picks at 1.04 and the late team picks at 1.05.'),
        p('Submit the first ten picks on cards to a League Official for announcement and entry in Sleeper. Make all remaining picks in Sleeper.'),
        p('See D2 for the temporary roster exception and E4 for in-person trades.'),
      ] },
    ] },
    { letter: 'H', title: 'Player scoring', page: 11, rules: [
      { id: 'H1', title: 'Offense • full PPR', blocks: [
        tbl(['Play', 'Passing', 'Rushing', 'Receiving'], [
          ['Yards per point', '25', '10', '10'], ['Touchdown', '+4', '+6', '+6'], ['50+ yard touchdown bonus', '+5', '+5', '+5'],
          ['Two-point conversion', '+2', '+2', '+2'], ['Reception', '—', '—', '+1'], ['Interception thrown', '−2', '—', '—'],
        ], [1, 2, 3]),
      ] },
      { id: 'H2', title: 'Kicking', blocks: [
        tbl(['Play', 'Points'], [['Field goal made', '+0.1 per yard'], ['Extra point made', '+1'], ['Extra point or field goal missed', '−1']], [1]),
      ] },
      { id: 'H3', title: 'Fumbles', blocks: [
        tbl(['Play', 'Points'], [['Fumble lost', '−2'], ['Fumble recovery touchdown', '+6']], [1]),
      ] },
      { id: 'H4', title: 'Individual defensive players', blocks: [
        p('Only dual-eligible offensive players, such as a WR/CB, earn individual defensive points. Players who qualify only on defense cannot be rostered.'),
        tbl(['Play', 'Points'], [['Defensive touchdown', '+6'], ['Interception', '+2'], ['Forced fumble, fumble recovery or sack', '+1 each']], [1]),
      ] },
    ] },
    { letter: 'I', title: 'Defense & special teams', page: 12, rules: [
      { id: 'I1', title: 'Special teams', blocks: [
        tbl(['Play', 'Individual player', 'Special teams unit'], [['Touchdown', '+6', '+6'], ['Forced fumble', '+1', '+1'], ['Fumble recovery', '+1', '+1']], [1, 2]),
      ] },
      { id: 'I2', title: 'Team defense', blocks: [
        tbl(['Play', 'Points'], [
          ['Defensive touchdown', '+6'], ['Interception, fumble recovery, safety or blocked kick', '+2 each'],
          ['Sack, forced fumble or two-point conversion return', '+1 each'], ['Forced punt', '+0.25'],
        ], [1]),
      ] },
      { id: 'I3', title: 'Points and yards allowed', blocks: [
        p('Use the points allowed and yards allowed columns independently.'),
        tbl(['Points allowed', 'Score'], [['0', '+6'], ['1–6', '+5'], ['7–13', '+4'], ['14–20', '+3'], ['21–27', '+1'], ['28–34', '−2'], ['35+', '−4']], [1]),
        tbl(['Yards allowed', 'Score'], [
          ['Under 100', '+5'], ['100–199', '+3'], ['200–299', '+2'], ['300–349', '0'], ['350–399', '−1'],
          ['400–449', '−3'], ['450–499', '−5'], ['500–549', '−6'], ['550+', '−7'],
        ], [1]),
      ] },
    ] },
  ],
};

export const PREFACE = [
  'The Great Lakes Dynasty League has been running among a group of friends from the Stevensville area since 2021, when it was started in the wake of the COVID lockdowns as a reason to get together and watch football again. Most of us still live nearby, and we still meet in person every August to kick off a new season. The league was built to bring men who love football together, and that has not changed.',
  'This is a serious league. Rosters carry over, picks get traded years out, and the moves you make today will follow you for a while. Dynasty rewards patience and punishes neglect, and that is what separates it from a standard redraft. At the same time, no team stays good forever. Veterans age out, rebuilds pay off, and the standings can look completely different from one season to the next. That turnover is what keeps it interesting.',
  'At the end of the day this is still a group of friends playing fantasy football. Compete hard, but do not lose sight of the fact that this is supposed to be fun. The league works best when everyone is locked in and enjoying it.',
  'The expectation is simple. Compete, engage, and be someone the rest of the league enjoys playing against. If it stops being worth your time, just communicate it to a League Official and depart cleanly.',
];

import { RULEBOOK_2026 } from './rulebook2026';
import { RULEBOOK_2024 } from './rulebook2024';
export const RULEBOOKS: Rulebook[] = [RULEBOOK_2027, RULEBOOK_2026, RULEBOOK_2024];
export const rulebookByVersion = (v?: string | null) => (v === '2026' ? RULEBOOK_2026 : v === '2024' ? RULEBOOK_2024 : RULEBOOK_2027);
export const allRules = (rb: Rulebook = RULEBOOK_2027) => rb.sections.flatMap((s) => s.rules.map((r) => ({ ...r, section: s })));
export const findRule = (id: string, rb: Rulebook = RULEBOOK_2027) => allRules(rb).find((r) => r.id.toUpperCase() === id.toUpperCase());
