// What a player or pick was worth on the open market on any day since the end of 2021: weekly superflex values from the
// DynastyProcess project (built from FantasyPros' expert rankings), read by the league's data job. Used only to compare
// "then" with "since" on one scale; the site's own values (RosterAudit-based) stay the answer to "what is he worth today".
export interface ValueBook {
  dates: number[]; /** every player who has ever had a value */ names: string[]; /** when his first value appeared */ first: (pid: string) => number;
  /** a player's value then (0 when he wasn't ranked: kickers, defenses and players nobody was buying) */ at: (pid: string, ts: number) => number;
  /** a pick's value then: its own spot when that's known, otherwise the average of the spots its round covers in a league of `teams` */ pick: (season: string, round: number, overall: number | null, ts: number, teams?: number) => number;
  /** his average value over a stretch: what holding him turned out to be worth */ mean: (pid: string, from: number, to: number) => number;
  peak: (pid: string, from: number, to: number) => { v: number; ts: number };
  /** first time at or after `from` his value reached `v` */ reached: (pid: string, from: number, v: number) => number | null;
}
const ORD = ['', '1st'];

export function valueBook(dates: number[], players: Map<string, (number | null)[]>, picks: Map<string, (number | null)[]>): ValueBook {
  const ix = (ts: number) => { let lo = 0, hi = dates.length - 1; if (ts < dates[0]) return 0; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (dates[m] <= ts) lo = m; else hi = m - 1; } return lo; };
  const at = (pid: string, ts: number) => players.get(pid)?.[ix(ts)] ?? 0;
  const range = (from: number, to: number) => [ix(from), Math.max(ix(from), ix(to))] as const;
  // the market lists 60 exact spots for the current year's draft, in 12-team rounds, and one price per round for the next two
  const spot = (y: string, o: number, i: number) => { const k = Math.max(1, Math.min(60, o)); return picks.get(`${y} Pick ${Math.ceil(k / 12)}.${String(((k - 1) % 12) + 1).padStart(2, '0')}`)?.[i] ?? null; };
  const mean = (xs: (number | null)[]) => { const l = xs.filter((v): v is number => v != null); return l.length ? l.reduce((a, b) => a + b, 0) / l.length : null; }, seq = (a: number, n: number) => Array.from({ length: n }, (_, k) => a + k);
  const pick = (season: string, round: number, overall: number | null, ts: number, teams = 10): number => {
    const i = ix(ts), S = Number(season); let y = Number(new Date(dates[i]).toISOString().slice(0, 4)); if (spot(String(y), 1, i) == null) y -= 1;
    if (S <= y) { const own = spot(season, 1, i) != null ? season : String(y); return Math.round(overall ? spot(own, overall, i) ?? 0 : mean(seq((round - 1) * teams + 1, teams).map((o) => spot(own, o, i))) ?? 0); }
    // a later draft: this year's prices for the same spots, times how the market discounts a first that far away
    const now = mean(seq(1, 12).map((o) => spot(String(y), o, i))) ?? 0, listed = picks.get(`${season} ${ORD[1]}`)?.[i], f = now && listed ? listed / now : 0.8 ** Math.min(3, S - y);
    return Math.round((mean(seq(((overall ? overall : (round - 1) * teams + 1)), overall ? 1 : teams).map((o) => spot(String(y), o, i))) ?? 0) * f);
  };
  return {
    dates, names: [...players.keys()], first: (pid) => { const i = players.get(pid)?.findIndex((v) => (v ?? 0) > 0) ?? -1; return i < 0 ? 0 : dates[i]; }, at, pick,
    mean: (pid, from, to) => { const l = players.get(pid); if (!l) return 0; const [a, b] = range(from, to); let s = 0; for (let i = a; i <= b; i++) s += l[i] ?? 0; return s / (b - a + 1); },
    peak: (pid, from, to) => { const l = players.get(pid), [a, b] = range(from, to); let v = 0, ts = from; if (l) for (let i = a; i <= b; i++) if ((l[i] ?? 0) > v) { v = l[i]!; ts = dates[i]; } return { v, ts }; },
    reached: (pid, from, v) => { const l = players.get(pid); if (!l) return null; for (let i = ix(from); i < dates.length; i++) if (dates[i] >= from && (l[i] ?? 0) >= v) return dates[i]; return null; },
  };
}
