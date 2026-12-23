// What a manager is close to: a title, the first back-to-back, a round number for a career. Only things that are true
// right now and a game or two away, most important first. "You" is the reader.
import type { ManagerLine } from './history';
import { ordinal, plural } from './format';

export interface Milestone { id: 'title' | 'playoffs' | 'wins' | 'points'; text: string; to: string }
export interface MilestoneIn {
  me: string; season: string; lines: ManagerLine[];
  /** who won each season, co-champions included */ champs: { season: string; people: readonly string[] }[];
  /** wins still needed for this season's title, or null when it's out of reach */ winsToTitle: number | null;
  /** regular-season games you still have this season */ regularLeft: number;
  /** points a game this season, to know when a round number is close */ ppg: number;
  name: (person: string) => string;
}
const WORD = ['No', 'One', 'Two', 'Three'], and = (l: string[]) => (l.length < 2 ? l[0] ?? '' : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);

export function milestones(I: MilestoneIn): Milestone[] {
  const mine = I.lines.find((l) => l.person === I.me), out: Milestone[] = []; if (!mine) return out;
  const others = I.lines.filter((l) => l.person !== I.me), hall = '/hall', n = I.winsToTitle;
  if (n) {
    const won = (s: string, p: string) => I.champs.some((c) => c.season === s && c.people.includes(p)), before = String(Number(I.season) - 1), wins = `${WORD[n]} ${n === 1 ? 'win' : 'wins'} from`;
    const repeated = I.champs.some((c) => c.people.some((p) => won(String(Number(c.season) - 1), p))), next = mine.titles.length + 1, most = Math.max(0, ...others.map((l) => l.titles.length)), holders = others.filter((l) => l.titles.length === most).map((l) => I.name(l.person));
    if (won(before, I.me)) out.push({ id: 'title', text: `${wins} ${repeated ? 'back-to-back titles' : 'the first back-to-back titles in GLDL history'}.`, to: hall });
    else if (next === 1) out.push({ id: 'title', text: `${wins} your first title.`, to: hall });
    else if (next > most) out.push({ id: 'title', text: `${wins} your ${ordinal(next)} title, more than anyone has won.`, to: hall });
    else if (next === most) out.push({ id: 'title', text: `${wins} your ${ordinal(next)} title, which would match ${and(holders)} for the most.`, to: hall });
    else out.push({ id: 'title', text: `${wins} your ${ordinal(next)} title.`, to: hall });
    const top = Math.max(0, ...others.map((l) => l.playoffW));
    if (mine.playoffW + 1 > top && mine.playoffW >= 3) out.push({ id: 'playoffs', text: mine.playoffW > top ? `One more playoff win makes ${mine.playoffW + 1}, adding to the most in GLDL history.` : `One more playoff win makes ${mine.playoffW + 1}, the most in GLDL history.`, to: hall });
  }
  // round numbers for a career, regular season only (that's how the career table counts)
  const book = `/explore/manager/${I.me}`, left = 10 - (mine.wins % 10), goal = mine.wins + left;
  if (left <= 3 && goal >= 20) out.push({ id: 'wins', text: I.regularLeft >= left ? `${plural(left, 'win')} from ${goal} for your career.` : `Next season starts ${plural(left, 'win')} short of ${goal} for your career.`, to: book });
  const full = mine.knownPfSeasons === mine.seasons.length, gap = 1000 - (mine.pf % 1000), mark = mine.pf + gap;
  if (full && I.ppg > 0 && gap <= I.ppg * 3 && mark >= 3000) out.push({ id: 'points', text: `${Math.ceil(gap)} points from ${Math.round(mark).toLocaleString('en-US')} for your career.`, to: book });
  return out;
}
