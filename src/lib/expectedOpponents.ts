// Who each team will play next season, known before the schedule is generated (C2/C3):
// four division opponents twice, the opposite-division rival (same seed) twice with Week 1 as Rivalry Week,
// and the other four teams once. 8 + 2 + 4 = 14 games.
export interface ExpectedRow { team: string; division: 1 | 2; seed: number; rival: string; divisionOpps: string[]; others: string[]; games: number }

export function expectedOpponents(div1BySeed: string[], div2BySeed: string[]): ExpectedRow[] {
  const out: ExpectedRow[] = [];
  const mk = (mine: string[], theirs: string[], division: 1 | 2) => mine.forEach((team, i) => {
    const rival = theirs[i];
    out.push({ team, division, seed: i + 1, rival, divisionOpps: mine.filter((x) => x !== team), others: theirs.filter((x) => x !== rival), games: 0 });
  });
  mk(div1BySeed, div2BySeed, 1); mk(div2BySeed, div1BySeed, 2);
  for (const r of out) r.games = r.divisionOpps.length * 2 + 2 + r.others.length;
  return out;
}
