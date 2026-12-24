// The rebuilt roster: a manager's whole history replayed in order with better answers to the choices he really had. Two
// versions, never mixed: "realistic" goes only by the market value and projections of that day; "hindsight" knows how
// everyone turned out. Everything has to add up:
//   Draft     at each pick he owns in this timeline he takes the best player left (someone really taken there or later)
//   Trades    only trades he was really offered and made. He can turn one down; if he no longer has a piece of it, it can't
//             happen, and neither can anything built on it. No trade is ever made up.
//   Pickups   only when he really made a move for a quarterback, back, receiver or tight end, and only a free agent nobody
//             else claimed in the next two days
//   Room      a fifth quarterback or a fourth tight end only counts for what he adds over the ones already there, and nobody
//             holds more than five quarterbacks
//   Cuts      he never holds more of those players than he really did that day (which covers roster and keeper limits),
//             and drops whoever is worth least
//   Expansion the new teams take the same player, or the one closest in value if he doesn't have him
// Kickers and defenses stay as they were. Other teams are left to do what they really did.
import type { GmIn, GmTools } from './gm';
import { optimalLineup } from './analytics';
import { playersIn } from './ledger';
import { isPick, parsePick, type AssetId } from './moves';
import { playSeason } from './universe';

export type Policy = 'fair' | 'hind';
export interface Change { id: string; kind: 'draft' | 'trade' | 'add' | 'cut'; season: string; ts: number; /** what really happened, and what happens here instead */ real: AssetId[]; alt: AssetId[]; label?: string; /** market value today of what this one choice brings, less what it replaces */ gain: number }
export interface AltRoster { players: { pid: string; v: number }[]; picks: AssetId[]; value: number; capital: number; age: number | null; pos: Record<string, number>; /** starting lineup by value: 1 QB, 2 RB, 3 WR, 1 TE, 1 superflex, 1 flex */ core: number }
export interface AltYear { season: string; /** projection-set lineup, points a week */ pts: number; w: number; l: number; rank: number; made: boolean; title: boolean | null }
export interface Rebuilt { m: string; rid: number; from: string; to: string; now: boolean; real: AltRoster; fair: AltRoster; hind: AltRoster; years: { season: string; real: AltYear; fair: AltYear; hind: AltYear }[]; changes: { fair: Change[]; hind: Change[] }; /** real trades that couldn't happen in that timeline */ voided: { fair: number; hind: number } }

const SKILL = new Set(['QB', 'RB', 'WR', 'TE']), DAY = 864e5, r0 = Math.round;

export function rebuild(G: GmIn, T: GmTools, m: string): Rebuilt | null {
  const mine = [...G.seasons].reverse().filter((s) => s.teams.some((t) => t.people.join('+') === m)); if (!mine.length) return null;
  const rid = mine[0].teams.find((t) => t.people.join('+') === m)!.rosterId, seasons = mine.map((s) => s.season), first = seasons[0], last = seasons[seasons.length - 1], isNow = last === G.seasons[0].season;
  // he starts with the roster he took over: the 2022 import, or whatever the team had when his first season opened
  const imported = Math.max(0, ...G.events.filter((e) => e.kind === 'import').map((e) => e.ts)), t0 = first === G.seasons[G.seasons.length - 1].season ? imported : Math.min(...G.events.filter((e) => e.season === first && e.legs.some((l) => l.to === rid || l.from === rid) && !(e.kind === 'expansion_cut' && e.legs.length > 15)).map((e) => e.ts)) - 1;
  const nextOwner = G.seasons.find((s) => Number(s.season) === Number(last) + 1), end = isNow ? G.now : nextOwner ? (G.week(last, G.nfl.get(last)?.week ?? 17)?.to ?? G.now) : G.now;
  const evs = G.events.filter((e) => e.ts > t0 && e.ts <= end && (e.legs.some((l) => l.to === rid || l.from === rid) || e.kind === 'draft'));
  const skill = (a: AssetId) => !isPick(a) && SKILL.has(T.pos(a.slice(7))), now = (a: AssetId) => (isPick(a) ? T.thenOf(a, end) : G.book.at(a.slice(7), end)), hv = new Map<string, number>(), H = (pid: string, ts: number) => { const k = `${pid}|${ts}`; let v = hv.get(k); if (v == null) hv.set(k, (v = (G.book.mean(pid, ts, end) + G.book.at(pid, end)) / 2)); return v; };
  const drafts = new Map<string, { pick: AssetId; pid: string; no: number; ts: number; rid: number; id: string; label: string }[]>(); for (const e of G.events) if (e.kind === 'draft' && e.draft) { const l = drafts.get(e.season) ?? []; l.push({ pick: e.draft.pick, pid: e.legs[0].asset.slice(7), no: e.draft.pickNo, ts: e.ts, rid: e.legs[0].to!, id: e.id, label: e.draft.round ? `${e.draft.round}.${String(e.draft.slot).padStart(2, '0')}` : `Comp. ${e.draft.slot}` }); drafts.set(e.season, l); }
  for (const l of drafts.values()) l.sort((a, b) => a.no - b.no);
  /** what an asset is worth to this way of deciding */
  const val = (P: Policy, a: AssetId, ts: number): number => { if (P === 'fair') return T.thenOf(a, ts); if (!isPick(a)) return H(a.slice(7), ts); const d = [...drafts.values()].flat().find((x) => x.pick === a); if (!d || d.ts > end) return T.thenOf(a, end); return Math.max(...drafts.get(parsePick(a).season)!.filter((x) => x.no >= d.no).slice(0, 12).map((x) => H(x.pid, d.ts))); };
  const season = (ts: number) => { for (const s of G.seasons) { const f = G.nfl.get(s.season); if (!f) continue; const a = G.week(s.season, 1), b = G.week(s.season, f.week); if (a && b && ts >= a.from - 3 * DAY && ts <= b.to) { let w = 1; while (w < f.week && (G.week(s.season, w)?.to ?? 0) < ts) w++; return { s: s.season, w }; } } return null; };
  const count = new Map<number, number>(), realAt = (ts: number) => { let n = count.get(ts); if (n == null) { n = playersIn(G.ledger.at(rid, ts)).filter((p) => SKILL.has(T.pos(p))).length; count.set(ts, n); } return n; };
  const weeks = G.wr.filter((w) => w.roster === rid && seasons.includes(w.season)).map((w) => ({ w, at: G.week(w.season, w.week)!.from - 1 })).sort((a, b) => a.at - b.at);

  const CAP: Record<string, number> = { QB: 4, RB: 10, WR: 12, TE: 3 }, born = new Map<string, number>(); for (const pid of G.book.names) born.set(pid, G.book.first(pid));
  /** before a season's draft, that year's rookies can't be picked up */
  const rookie = (pid: string, ts: number, seas: string) => { const d = drafts.get(seas)?.[0].ts ?? 0; return ts < d && (born.get(pid) ?? 0) > Date.UTC(Number(seas), 0, 1); };
  // a cut undone within three days (a slip, fixed by the commissioner) isn't a decision
  const slip = new Set<string>(); for (const e of evs) for (const l of e.legs) if (l.from === rid && l.to == null && evs.some((x) => x.ts > e.ts && x.ts - e.ts < 3 * DAY && x.legs.some((y) => y.asset === l.asset && y.to === rid))) slip.add(e.id);

  const run = (P: Policy) => {
    const S = G.ledger.at(rid, t0), changes: Change[] = [], snaps = new Map<string, string[]>(); let voided = 0, wi = 0;
    const note = (c: Omit<Change, 'gain'>) => changes.push({ ...c, gain: r0(c.alt.reduce((s, a) => s + now(a), 0) - c.real.reduce((s, a) => s + now(a), 0)) });
    // what he'd lose by cutting a player: his worth, plus what he still has to give this season
    const keep = (a: AssetId, ts: number) => { const pid = a.slice(7), q = season(ts); if (P === 'hind') return H(pid, ts) + (q ? 6 * T.par(pid, ts, G.week(q.s, G.nfl.get(q.s)!.week)!.to) : 0); return G.book.at(pid, ts) + (q ? 70 * (G.proj.get(q.s)?.p[pid]?.slice(q.w - 1, q.w + 2).reduce<number>((s, x) => Math.max(s, x ?? 0), 0) ?? 0) : 0); };
    /** worth to this roster: at a full position, only what he adds over the last man in */
    const room = (pid: string, v: number, ts: number) => { const p = T.pos(pid), l = [...S].filter((a) => skill(a) && T.pos(a.slice(7)) === p).map((a) => (P === 'fair' ? G.book.at(a.slice(7), ts) : H(a.slice(7), ts))).sort((a, b) => b - a); return l.length >= CAP[p] ? Math.max(0, v - l[CAP[p] - 1]) : v; };
    const trim = (ts: number, id: string, seas: string, dropped: AssetId[]) => { if (slip.has(id)) return; const max = realAt(ts), qbs = [...S].filter((a) => skill(a) && T.pos(a.slice(7)) === 'QB').sort((a, b) => keep(b, ts) - keep(a, ts)); for (const a of qbs.slice(5)) S.delete(a); let hold = [...S].filter(skill); while (hold.length > max) { const out = hold.sort((a, b) => keep(a, ts) - keep(b, ts))[0]; S.delete(out); hold = hold.slice(1); if (!dropped.includes(out) && dropped.length) { const inn = dropped.find((d) => S.has(d) && skill(d)); if (inn && (now(inn) >= 700 || now(out) >= 700)) note({ id, kind: 'cut', season: seas, ts, real: [out], alt: [inn] }); } } };
    const flush = (ts: number) => { while (wi < weeks.length && weeks[wi].at <= ts) { const { w } = weeks[wi++]; snaps.set(`${w.season}|${w.week}`, [...S].filter(skill).map((a) => a.slice(7))); } };
    for (const e of evs) {
      flush(e.ts);
      if (e.kind === 'draft' && e.draft) {
        const pick = e.draft.pick, real = e.legs[0].asset, his = e.legs[0].to === rid; if (!S.has(pick)) continue; S.delete(pick);
        const list = drafts.get(e.season)!, me = list.find((x) => x.id === e.id)!, left = list.filter((x) => x.no >= me.no && !S.has(`player:${x.pid}`) && SKILL.has(T.pos(x.pid))); if (!left.length) continue;
        const v = (x: (typeof left)[number]) => room(x.pid, P === 'fair' ? G.book.at(x.pid, list[0].ts) : H(x.pid, e.ts), e.ts), top = [...left].sort((a, b) => v(b) - v(a))[0], own = his ? left.find((x) => `player:${x.pid}` === real) : undefined, take = own && v(top) - v(own) < Math.max(300, v(top) * 0.1) ? own : top;
        S.add(`player:${take.pid}`); if (`player:${take.pid}` !== real) note({ id: e.id, kind: 'draft', season: e.season, ts: e.ts, real: his ? [real] : [], alt: [`player:${take.pid}`], label: me.label });
        trim(e.ts, e.id, e.season, []);
      } else if (e.kind === 'trade') {
        const got = e.legs.filter((l) => l.to === rid).map((l) => l.asset), gave = e.legs.filter((l) => l.from === rid).map((l) => l.asset); if (!got.length && !gave.length) continue;
        if (gave.some((a) => !S.has(a) && (isPick(a) || skill(a))) || got.some((a) => skill(a) && S.has(a))) { voided++; continue; }
        const a = got.reduce((s, x) => s + val(P, x, e.ts), 0), b = gave.reduce((s, x) => s + val(P, x, e.ts), 0);
        if (P === 'fair' ? a >= b * 0.88 - 150 : a >= b) { for (const x of gave) S.delete(x); for (const x of got) if (isPick(x) || skill(x)) S.add(x); } else note({ id: e.id, kind: 'trade', season: e.season, ts: e.ts, real: got, alt: gave });
        trim(e.ts, e.id, e.season, []);
      } else if (e.kind === 'expansion') { for (const l of e.legs) if (l.from === rid && skill(l.asset)) { if (S.has(l.asset)) S.delete(l.asset); else { const v = G.book.at(l.asset.slice(7), e.ts), near = [...S].filter(skill).sort((x, y) => Math.abs(G.book.at(x.slice(7), e.ts) - v) - Math.abs(G.book.at(y.slice(7), e.ts) - v))[0]; if (near) S.delete(near); } } else if (l.to === rid && skill(l.asset)) S.add(l.asset); trim(e.ts, e.id, e.season, []); }
      else if (e.kind === 'commissioner' || e.kind === 'admin_pick') { for (const l of e.legs) if (isPick(l.asset)) { if (l.from === rid) S.delete(l.asset); if (l.to === rid) S.add(l.asset); } else if (l.to === rid && skill(l.asset)) S.add(l.asset); trim(e.ts, e.id, e.season, []); }
      else {
        const adds = e.legs.filter((l) => l.to === rid && l.from == null && skill(l.asset)).map((l) => l.asset), drops = e.legs.filter((l) => l.from === rid && l.to == null && skill(l.asset)).map((l) => l.asset);
        for (const a of adds) {
          if (S.has(a)) continue; const ts = e.ts, v = (pid: string) => room(pid, P === 'fair' ? G.book.at(pid, ts) : H(pid, ts), ts), mineV = v(a.slice(7)); let best = a, bv = mineV;
          for (const pid of G.book.names) { if (!SKILL.has(T.pos(pid))) continue; const x = v(pid), id = `player:${pid}`; if (x <= Math.max(bv, mineV + (P === 'fair' ? 400 : 250)) || S.has(id) || G.ledger.holder(id, ts - 1) != null || G.ledger.holder(id, ts + 2 * DAY) != null && G.ledger.holder(id, ts + 2 * DAY) !== rid) continue; if ((P === 'hind' && G.book.at(pid, ts) <= 0) || rookie(pid, ts, e.season)) continue; best = id; bv = x; }
          S.add(best); if (best !== a) note({ id: e.id, kind: 'add', season: e.season, ts, real: [a], alt: [best] });
        }
        trim(e.ts, e.id, e.season, drops);
      }
    }
    flush(Infinity); return { S, changes, snaps, voided };
  };
  const fair = run('fair'), hind = run('hind'), realS = G.ledger.at(rid, end);
  const roster = (S: Set<AssetId>): AltRoster => {
    const players = [...S].filter(skill).map((a) => ({ pid: a.slice(7), v: r0(G.book.at(a.slice(7), end)) })).sort((a, b) => b.v - a.v), picks = [...S].filter((a) => isPick(a) && !T.drafted.has(a) && Number(parsePick(a).season) > Number(last)).sort(), value = players.reduce((s, x) => s + x.v, 0), top = players.slice(0, 15), aged = top.map((x) => ({ v: Math.max(1, x.v), b: G.born(x.pid) })).filter((x): x is { v: number; b: number } => x.b != null);
    const need: [string[], number][] = [[['QB'], 1], [['RB'], 2], [['WR'], 3], [['TE'], 1], [['RB', 'WR', 'TE'], 1], [['QB', 'RB', 'WR', 'TE'], 1]], used = new Set<string>(); let core = 0; for (const [ps, n] of need) for (let i = 0; i < n; i++) { const x = players.find((p) => !used.has(p.pid) && ps.includes(T.pos(p.pid))); if (x) { used.add(x.pid); core += x.v; } }
    return { players, picks, value, capital: r0(picks.reduce((s, a) => s + T.thenOf(a, end), 0)), age: aged.length ? Math.round((aged.reduce((s, x) => s + ((end - x.b) / (365.25 * DAY)) * x.v, 0) / aged.reduce((s, x) => s + x.v, 0)) * 10) / 10 : null, pos: Object.fromEntries([...SKILL].map((p) => [p, players.filter((x) => T.pos(x.pid) === p).reduce((s, x) => s + x.v, 0)])), core };
  };
  // each season again: that roster, with the lineups the projections pointed to, on the real schedule
  const years = seasons.flatMap((s) => {
    const U = G.uni.get(s), nf = G.nfl.get(s), pf = G.proj.get(s), sd = T.bySeason.get(s)!; if (!U || !nf || !pf) return []; const id = String(rid), slots = sd.league.roster_positions;
    const line = (get: (w: number) => string[] | undefined): AltYear => {
      const pts = new Map<number, number>(); for (const { w } of weeks) if (w.season === s) { const st = new Set(w.starters), extra = w.players.filter((p) => !SKILL.has(T.pos(p))), ids = [...(get(w.week) ?? w.players.filter((p) => SKILL.has(T.pos(p)))), ...extra], pr = (p: string) => (pf.p[p]?.[w.week - 1] ?? 0) + (st.has(p) ? 0.5 : 0), lu = optimalLineup(ids.map((p) => ({ id: p, positions: G.pos(p), points: pr(p) })), slots).lineup.map((l) => l.id).filter((x): x is string => !!x); pts.set(w.week, Math.round(lu.reduce((t, p) => t + (w.pp[p] ?? nf.p[p]?.pts[w.week - 1] ?? 0), 0) * 100) / 100); }
      const p = playSeason({ ...U, reg: U.reg.map((o, i) => ({ ...o, [id]: pts.get(i + 1) ?? o[id] })), post: U.post.map((o, i) => ({ ...o, [id]: pts.get(U.regWeeks + 1 + i) ?? o[id] })) }, U.real), t = p.table.find((x) => x.id === id)!;
      return { season: s, pts: Math.round(([...pts.values()].reduce((a, b) => a + b, 0) / Math.max(1, pts.size)) * 10) / 10, w: t.w, l: t.l, rank: t.rank, made: p.playoffs.includes(id), title: p.champion ? p.champion === id : null };
    };
    return [{ season: s, real: line(() => undefined), fair: line((w) => fair.snaps.get(`${s}|${w}`)), hind: line((w) => hind.snaps.get(`${s}|${w}`)) }];
  });
  const top = (l: Change[]) => [...l].sort((a, b) => Math.abs(b.gain) - Math.abs(a.gain)).slice(0, 14).sort((a, b) => a.ts - b.ts);
  return { m, rid, from: first, to: last, now: isNow, real: roster(realS), fair: roster(fair.S), hind: roster(hind.S), years, changes: { fair: top(fair.changes), hind: top(hind.changes) }, voided: { fair: fair.voided, hind: hind.voided } };
}
