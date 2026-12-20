// Plain-language help for the current (2027–28) rulebook: quick answers, a short explanation per rule
// and extra search words. These summarize the written rules; the written rule always governs.

export interface QuickAnswer { q: string; a: string; rule: string; icon: string }

export const QUICK: QuickAnswer[] = [
  { q: 'When is the trade deadline?', a: 'Every team in the deal must accept before the last NFL game of Week 14 ends.', rule: 'E2', icon: '⇄' },
  { q: 'Who makes the playoffs?', a: 'The top three in each division. Each No. 1 seed gets a Week 15 bye.', rule: 'F1', icon: '🏆' },
  { q: 'How are ties in the standings broken?', a: 'Head-to-head among the tied teams, then Points For, then Points Against, then a coin flip.', rule: 'C4', icon: '⚖' },
  { q: 'What does the winner get?', a: '$875 to the champion, $250 to the runner-up and $125 for third.', rule: 'F4', icon: '$' },
  { q: 'Who does the punishment?', a: 'The Toilet Bowl Final loser (10th place). It is due by June 30.', rule: 'F2', icon: '🚽' },
  { q: 'How many players can I keep?', a: 'Up to 20, by June 30 at 11:59 PM ET. IR players come back to the roster first.', rule: 'D2', icon: '✓' },
  { q: 'Roster size and IR?', a: '27 active players plus 4 IR spots. Limits of 5 QBs, 3 kickers and 3 defenses on the active roster.', rule: 'D1', icon: '#' },
  { q: 'When do waivers run?', a: 'Wednesdays at 3 AM ET during the season. Worst team picks first; a claim sends you to the back.', rule: 'E1', icon: '⏱' },
  { q: 'How does the lottery work?', a: 'The four non-playoff teams get 11–14 entries by rank, plus +2/+1 for 7th/8th in the losers bracket. Picks 1.01–1.04 are drawn.', rule: 'G1', icon: '🎟' },
  { q: 'What is the starting lineup?', a: 'QB, RB, WR, TE, 4 Flex, 1 Superflex, K and DEF: 11 starters.', rule: 'D3', icon: '▦' },
  { q: 'How do rule changes pass?', a: 'Send proposals by August 1. At the meeting a rule needs 6 of 10 Pass votes.', rule: 'A4', icon: '✋' },
  { q: 'Who is my rival?', a: 'It changes every year: the other division’s team with your division seed after Week 14 last season. You play twice.', rule: 'C2', icon: '⚔' },
  { q: 'What if a playoff game ties?', a: 'The higher seed wins.', rule: 'F3', icon: '=' },
];

export const PLAIN: Record<string, string> = {
  A1: 'Ryan has the final say. If Ryan is part of the dispute, Alex decides; if Alex can’t, Kyle does. If all three are involved, the league votes.',
  A2: 'Run your own team, stay active and keep it friendly. Cheating, collusion and missed deadlines can be punished, up to removal.',
  A3: 'You can leave any time. Give notice on Lottery Day or two months before the meeting if you can. Your replacement takes over your roster, picks and trade promises.',
  A4: 'One punishment idea and any number of rule ideas per manager, due August 1. Votes happen at the meeting; 6 of 10 passes a rule.',
  B1: 'The meeting is a Saturday in August. Bring $125 (plus $25 for pizza if you missed the playoffs). Awards, punishment, votes, then the draft.',
  B2: 'Eight awards, each decided by a number: most points, most trades, best free-agent pickup and so on.',
  B3: 'Three voting rounds narrow the punishment ideas to three, then a CPU vs. CPU Madden game picks the winner. The 10th-place team must finish it by June 30.',
  C1: 'Two fixed divisions of five. They only change if the league votes to change them.',
  C2: 'Week 1 is Rivalry Week. Your rival changes every year: the other division’s team that finished with your division seed after Week 14 last season. You play your division twice (8 games), your rival twice (2) and everyone else once (4).',
  C3: 'Higher score wins. Ties stand in the regular season, and Sleeper stat corrections count even if they flip a result.',
  C4: 'Best win percentage first. Ties go to head-to-head, then Points For, then Points Against, then a coin flip.',
  D1: '27 active players plus 4 IR spots. Only the active roster counts toward the QB, kicker and defense limits. Suspended players can’t go on IR.',
  D2: 'Before June 30, bring IR players back and cut down to 20. You can go over 27 during the draft, but must be back under before games start.',
  D3: 'Eleven starters. Rebuilding is fine, but a team still in the race can’t start an obviously bad lineup on purpose.',
  D4: 'Two auto-subs a week for questionable starters. Once a player’s game starts he is locked: no drops, trades or lineup moves.',
  E1: 'After the draft there’s one waiver run, then free agency. In season, waivers clear Wednesdays at 3 AM ET with the worst team first.',
  E2: 'Trades must be accepted by everyone before Week 14’s last game ends. Trading opens again right after the Championship.',
  E3: 'Any number of teams, players and picks, with picks up to three years out. Anything unusual, like protected picks, needs Ryan’s OK.',
  E4: 'Every trade gets a 24-hour review. Only collusion or a grossly unfair deal gets vetoed.',
  F1: 'Six teams make it. Week 15 Wild Card, Week 16 semifinals, Week 17 Championship and third-place game.',
  F2: 'The four bottom division seeds play down to 7th through 10th. The Toilet Bowl Final loser is 10th and owes the punishment.',
  F3: 'A tied playoff game goes to the higher seed.',
  F4: 'The $1,250 pot pays the top three, within two weeks of the Championship.',
  G1: 'The four non-playoff teams’ first-round picks go in a drawing for 1.01–1.04. Worse record means more entries; winning losers-bracket games adds a few.',
  G2: 'After the lottery picks, the playoff teams pick in reverse order of finish. Rounds 2–7 go in reverse final placement.',
  G3: 'Seven rounds, same order every round, two minutes per pick. Miss your time and you slide back one spot.',
  H1: 'Full PPR: a point per catch, 10 rushing or receiving yards a point, 25 passing yards a point, 4 per passing TD and 6 for other TDs.',
  H2: 'Field goals are worth a tenth of a point per yard (a 45-yarder is 4.5). Extra points are +1; any miss is −1.',
  H3: 'Lose a fumble, lose 2. Recover one for a touchdown, get 6.',
  H4: 'Only players who are also eligible on offense score defensive points. Pure defenders can’t be rostered.',
  I1: 'Return touchdowns and fumble plays on special teams score for the player or the unit.',
  I2: 'Defenses score for touchdowns, takeaways, sacks, safeties, blocked kicks and even forced punts.',
  I3: 'Defenses also score by how few points and yards they allow, counted separately. A shutout is +6; 550+ yards allowed is −7.',
};

/** Extra words people search for that don't appear in the rule text. */
export const KEYWORDS: Record<string, string> = {
  A1: 'commissioner dispute decide authority', A4: 'vote voting proposal pass change', B1: 'meeting fees dues pay money pizza agenda',
  B2: 'mvp trophy award', B3: 'punishment madden loser', C2: 'schedule rivalry week games opponents', C4: 'tiebreak tiebreaker standings seed',
  D1: 'ir injured reserve roster size limit qb kicker defense taxi', D2: 'keeper keepers cut cuts june', D3: 'lineup starters flex superflex start bench',
  D4: 'auto sub autosub lock kickoff questionable', E1: 'waiver waivers free agent fa claim priority faab', E2: 'trade deadline week 14',
  E3: 'pick picks trade future protected', E4: 'veto review collusion', F1: 'playoffs bracket bye wild card semifinal championship',
  F2: 'toilet bowl losers punishment', F4: 'payout payouts prize money winnings pot', G1: 'lottery odds entries draw 1.01',
  G2: 'draft order picks', G3: 'draft timer clock', H1: 'scoring ppr points touchdown yards reception', I3: 'defense points allowed yards allowed',
};
