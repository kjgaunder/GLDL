// Discoveries: the things worth telling the group chat, pulled out of every look back the data job makes and, where two of
// them meet, told as one story. Each has a link to its evidence and the managers it's about, so Home can show the ones
// about you first. When two adjustments are combined, the number comes from a season simulated with both, never from
// adding one estimate to another.
import { dot, rate, num } from './format';
import { SLOT_ELIGIBLE } from './analytics';
import { gameHref } from './games';
import type { GmFile, GmIn, GmTools } from './gm';
import type { TaxFile } from './injuryTax';
import { type NemesisFile } from './nemesis';
import type { Regret } from './regret';
import { blast, handling, type BombFile } from './bombs';
import type { Rebuilt } from './rebuilt';
import { shortPeople } from './model';
import type { Universe } from './universe';
import { pctOf, uniFacts } from './universeText';

export type Sureness = 'fact' | 'calc' | 'est' | 'sim' | 'if';
export interface Discovery { id: string; text: string; to: string; /** managers it's about, by key */ who: string[]; pid?: string; season?: string; w: number; s: Sureness; /** more than one look back behind it */ mix?: true }
export interface DiscoverIn { G: GmIn; T: GmTools; gm: GmFile; regrets: Regret[]; rebuilt: Rebuilt[]; tax: TaxFile; nem: NemesisFile; unis: Universe[]; bombs?: BombFile | null; name: (pid: string) => string }

const n0 = (x: number) => Math.round(x).toLocaleString('en-US'), times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`), WORD = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine'], w9 = (n: number) => WORD[n] ?? String(n);
const Cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const S = (m: string) => shortPeople(m.split('+') as never), pl = (m: string) => m.includes('+'), has = (m: string) => (pl(m) ? 'have' : 'has'), his = (m: string) => (pl(m) ? 'their' : 'his'), him = (m: string) => (pl(m) ? 'them' : 'him');

export function discover(I: DiscoverIn): Discovery[] {
  const { G, T, gm, regrets, rebuilt, tax, nem, unis } = I, name = (p: string) => (/^[A-Z]{2,3}$/.test(p) ? `the ${I.name(p).split(' ').pop()} defense` : I.name(p)), out: Discovery[] = [], cur = G.seasons[0].season, add = (d: Discovery) => out.push({ ...d, text: Cap(dot(d.text)) });
  const now = new Set(G.seasons[0].teams.map((t) => t.people.join('+'))), won = new Map<string, string[]>(); for (const u of unis) if (u.champion) { const m = T.mgr(u.season, Number(u.champion)); won.set(m, [...(won.get(m) ?? []), u.season]); }
  // ---------- schedules ----------
  for (const u of unis) {
    const m = (rid: string) => T.mgr(u.season, Number(rid));
    for (const f of uniFacts(u, (rid) => S(m(rid)))) { const t = u.teams.find((x) => x.id === f.rid)!; add({ id: `uni-${u.season}-${f.kind}-${f.rid}`, text: f.text, to: `/explore/whatif-rosters?tab=alt&season=${u.season}${f.kind === 'denied' && t.seeds.title != null ? `&alt=${t.seeds.title}` : ''}`, who: [m(f.rid)], season: u.season, w: f.weight + (u.season === cur ? 8 : 0), s: 'sim' }); }
    // one team, somebody else's opponents
    const reg = G.games.filter((g) => g.season === u.season && g.type === 'regular' && g.final), ids = u.teams.map((t) => Number(t.id)), pts = (r: number, w: number) => { const g = reg.find((x) => x.weeks[0] === w && (x.a.rosterId === r || x.b.rosterId === r)); return g ? (g.a.rosterId === r ? [g.a.points, g.b.points, g.b.rosterId] : [g.b.points, g.a.points, g.a.rosterId]) : null; }, wks = [...new Set(reg.map((g) => g.weeks[0]))];
    const swap = ids.flatMap((a) => ids.filter((b) => b !== a).map((b) => { let w = 0; for (const k of wks) { const x = pts(a, k), y = pts(b, k); if (x && y && x[0] > (y[2] === a ? y[0] : y[1])) w++; } return { a, b, w, real: u.teams.find((t) => Number(t.id) === a)!.w }; }));
    const perfect = swap.filter((x) => x.w === wks.length && x.real < wks.length).sort((x, y) => x.real - y.real)[0], far = [...swap].sort((x, y) => y.w - y.real - (x.w - x.real))[0];
    if (perfect && wks.length >= 10) add({ id: `swap-${u.season}`, text: `${S(m(String(perfect.a)))} would have gone ${wks.length}–0 in ${u.season} playing ${S(m(String(perfect.b)))}’s schedule`, to: `/teams?tab=luck&season=${u.season}`, who: [m(String(perfect.a)), m(String(perfect.b))], season: u.season, w: 84, s: 'calc' });
    else if (far && far.w - far.real >= 4) add({ id: `swap-${u.season}`, text: `${S(m(String(far.a)))} went ${far.real}–${wks.length - far.real} in ${u.season}. With ${S(m(String(far.b)))}’s schedule, ${his(m(String(far.a))) === 'their' ? 'they' : 'he'} would have gone ${far.w}–${wks.length - far.w}`, to: `/teams?tab=luck&season=${u.season}`, who: [m(String(far.a)), m(String(far.b))], season: u.season, w: 66 + (far.w - far.real) * 2, s: 'calc' });
    // the week's top score, over and over
    const tops = new Map<number, number>(); for (const k of wks) { const l = ids.map((r) => ({ r, p: pts(r, k)?.[0] ?? 0 })).sort((x, y) => y.p - x.p); if (l[0].p > 0) tops.set(l[0].r, (tops.get(l[0].r) ?? 0) + 1); } const top = [...tops].sort((x, y) => y[1] - x[1])[0];
    if (top && top[1] >= Math.max(4, wks.length * 0.35)) add({ id: `tops-${u.season}`, text: `${S(m(String(top[0])))} had the league’s highest score in ${w9(top[1])} of the ${wks.length} regular-season weeks in ${u.season}`, to: `/team/${u.season}/${top[0]}?tab=scoring`, who: [m(String(top[0]))], season: u.season, w: 60 + (top[1] / wks.length) * 40, s: 'fact' });
  }
  // ---------- goodbyes ----------
  for (const x of regrets) {
    if (!['cut', 'keeper', 'trade'].includes(x.type) || x.score < 45) continue; const y = new Date(x.ts).getUTCFullYear(), verb = x.type === 'trade' ? `traded ${name(x.pid)} away` : `cut ${name(x.pid)}`, ttl = x.titles.filter((t) => t.m !== x.m);
    if (x.vs.outs) add({ id: `reg-${x.id}`, text: `${S(x.m)} ${verb} in ${y}. He has knocked ${S(x.m)} out of the playoffs ${times(x.vs.outs)} since${ttl.length ? `, and won the ${ttl.map((t) => t.season).join(' and ')} title for ${S(ttl[0].m)}` : ''}`, to: `/explore/player/${x.pid}?tab=regret`, who: [x.m, ...x.to.slice(0, 1).map((t) => t.m)], pid: x.pid, w: 74 + x.score * 0.22, s: 'calc', mix: true });
    else if (ttl.length) add({ id: `reg-${x.id}`, text: `${S(x.m)} ${verb} in ${y}. He won a title with ${S(ttl[0].m)} in ${ttl[0].season}`, to: `/explore/player/${x.pid}?tab=regret`, who: [x.m, ttl[0].m], pid: x.pid, w: 60 + x.score * 0.2, s: 'fact', mix: true });
    else if (x.after >= 350) add({ id: `reg-${x.id}`, text: `${S(x.m)} ${verb} in ${y}. He has started for ${n0(x.after)} points on other GLDL teams since`, to: `/explore/player/${x.pid}?tab=regret`, who: [x.m], pid: x.pid, w: 48 + x.score * 0.2, s: 'fact' });
  }
  // ---------- a close loss, and somebody he used to have in the other lineup ----------
  const let_go = (m: string, pid: string, ts: number) => gm.exits.filter((e) => e.m === m && e.pid === pid && e.ts < ts).sort((a, b) => b.ts - a.ts)[0];
  for (const g of G.games) {
    if (!g.final || g.winner === 'tie' || !g.winner) continue; const L = g.winner === 'a' ? g.b : g.a, W = L === g.a ? g.b : g.a, d = W.points - L.points; if (d > 6) continue; const lm = L.people.join('+');
    const p = G.wr.filter((w) => w.season === g.season && g.weeks.includes(w.week) && w.roster === W.rosterId).flatMap((w) => w.starters.map((pid) => ({ pid, week: w.week, pts: w.pp[pid] ?? 0 }))).map((x) => ({ ...x, e: let_go(lm, x.pid, G.week(g.season, x.week)?.from ?? 0) })).filter((x) => x.e && x.pts >= Math.max(10, d)).sort((a, b) => b.pts - a.pts)[0]; if (!p) continue;
    add({ id: `ex-${g.id}`, text: `${name(p.pid)}, ${p.e!.kind === 'trade' ? 'traded away' : 'let go'} by ${S(lm)} in ${new Date(p.e!.ts).getUTCFullYear()}, scored ${n0(p.pts)} against ${him(lm)} in a ${num(d)}-point loss to ${S(W.people.join('+'))} in ${g.season}`, to: gameHref(g), who: [lm, W.people.join('+')], pid: p.pid, season: g.season, w: 58 + (6 - d) * 3 + (g.type === 'playoff' ? 14 : 0) + (g.season === cur ? 4 : 0), s: 'fact', mix: true });
  }
  // ---------- one lineup spot from a title ----------
  for (const l of gm.lines) for (const p of l.po) {
    if (p.label !== 'Championship' && p.label !== 'Semifinal') continue; const sd = G.seasons.find((s) => s.season === l.season)!, slots = (sd.league.roster_positions ?? []).filter((x) => !['BN', 'IR', 'TAXI'].includes(x)); let best: { a: string; b: string; g: number; w: number } | null = null;
    for (const w of G.wr.filter((x) => x.season === l.season && x.roster === l.rid && p.weeks.includes(x.week))) { const st = new Set(w.starters), bench = w.players.filter((x) => !st.has(x)); w.starters.forEach((s, i) => { for (const b of bench) { if (!G.pos(b).some((q) => (SLOT_ELIGIBLE[slots[i]] ?? [slots[i]]).includes(q))) continue; const gain = (w.pp[b] ?? 0) - (w.pp[s] ?? 0); if (gain > p.by && (!best || gain > best.g)) best = { a: b, b: s, g: gain, w: w.week }; } }); }
    const b = best as { a: string; b: string; g: number; w: number } | null; if (b) add({ id: `one-${l.season}-${l.rid}-${p.label}`, text: `One lineup spot decided ${p.label === 'Championship' ? `the ${l.season} title` : `a ${l.season} semifinal`}: ${name(b.a)} for ${name(b.b)} in Week ${b.w} would have beaten ${S(p.opp)} for ${S(l.m)}${p.fair ? '' : ', though nothing before kickoff said so'}`, to: p.to, who: [l.m, p.opp], season: l.season, w: p.label === 'Championship' ? 92 : 76, s: 'if', mix: true });
  }
  // ---------- nemeses ----------
  for (const t of nem.teams) { const x = t.list[0]; if (x && x.score >= 40 && x.n >= 3 && x.norm != null) add({ id: `nem-${t.m}`, text: `${name(x.pid)} averages ${rate(x.avg)} points against ${S(t.m)} in ${x.n} meetings${x.avg - x.norm >= 3 ? `, ${(x.avg - x.norm).toFixed(1)} more than his usual` : ''}${x.outs ? `, and has knocked ${him(t.m)} out of the playoffs ${times(x.outs)}` : ''}`, to: `/explore/heartbreak?tab=nem-against&who=${t.m.split('+')[0]}`, who: [t.m], pid: x.pid, w: 48 + x.score * 0.4 + (now.has(t.m) ? 4 : 0), s: 'calc' }); }
  // ---------- injuries, and injuries with the schedule ----------
  const all = tax.seasons.filter((s) => s.full).flatMap((s) => s.teams.map((t) => ({ s, t }))), worst = [...all].sort((a, b) => b.t.per - a.t.per)[0];
  if (worst) add({ id: 'inj-worst', text: `No team has been hurt more by injuries than ${S(worst.t.m)}’s in ${worst.s.season}: about ${n0(worst.t.cost)} points lost, even after replacements`, to: `/teams?tab=injuries&season=${worst.s.season}`, who: [worst.t.m], season: worst.s.season, w: 72, s: 'est' });
  for (const { s, t } of all) {
    const [a, b] = t.odds.po, big = [...t.spells].sort((x, y) => y.cost - x.cost)[0];
    if (!t.real.made && b >= 0.6 && b - a >= 0.2) add({ id: `both-${s.season}-${t.rid}`, text: `${S(t.m)} missed the ${s.season} playoffs. Keep ${his(t.m)} team healthy and shuffle the schedule, and ${pl(t.m) ? 'they make' : 'he makes'} them ${pctOf(b * 1000, 1000)} of the time${a >= 0.05 ? `, up from ${pctOf(a * 1000, 1000)} with the injuries` : ''}`, to: `/team/${s.season}/${t.rid}?tab=injuries`, who: [t.m], season: s.season, w: 70 + b * 18, s: 'sim', mix: true });
    if (t.real.title === false && t.healthy[1].title && big) add({ id: `inj-title-${s.season}-${t.rid}`, text: `With a healthy ${name(big.pid)}, ${S(t.m)} most likely wins the ${s.season} title`, to: `/team/${s.season}/${t.rid}?tab=injuries`, who: [t.m], pid: big.pid, season: s.season, w: 90, s: 'est', mix: true });
    if (big && big.cost >= 60) add({ id: `inj-${s.season}-${big.pid}`, text: `Losing ${name(big.pid)} in ${s.season} cost ${S(t.m)} about ${n0(big.cost)} points, even after replacements`, to: `/explore/player/${big.pid}?tab=hurt`, who: [t.m], pid: big.pid, season: s.season, w: 50 + big.cost * 0.2, s: 'est' });
  }
  // ---------- good decisions, bad luck ----------
  const expT = new Map<string, number>(); for (const u of unis) if (u.post) for (const t of u.teams) { const m = T.mgr(u.season, Number(t.id)); expT.set(m, (expT.get(m) ?? 0) + t.ti / u.sims); }
  for (const g of gm.managers) { const o = g.grades.find((x) => x.key === 'overall'), e = expT.get(g.m) ?? 0, w = won.get(g.m)?.length ?? 0; if (!o) continue;
    if (o.rank <= 4 && w === 0 && e >= 0.5) add({ id: `luck-${g.m}`, text: `${S(g.m)} ${has(g.m)} the ${o.rank === 1 ? 'best' : `No. ${o.rank}`} grade of every GLDL manager and no titles. Across every schedule those seasons could have had, ${his(g.m)} teams win ${e.toFixed(1)}`, to: '/hall?tab=titles', who: [g.m], w: 86, s: 'sim', mix: true });
    if (w >= 1 && e > 0 && w - e >= 0.8) add({ id: `won-${g.m}`, text: `${S(g.m)} ${has(g.m)} ${w === 1 ? 'a title' : `${w9(w)} titles`} from teams that win ${e.toFixed(1)} on average`, to: '/hall?tab=titles', who: [g.m], w: 74, s: 'sim', mix: true }); }
  // ---------- older players who fell off, and the ones who might ----------
  if (I.bombs) {
    const f = I.bombs, B = '/players/values?tab=bombs', when = (ts: number) => new Date(ts).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'America/New_York' }), H = handling(f.off), lost = (h: (typeof H)[number]) => h.held.reduce((s, x) => s + Math.max(0, x.worth[0] - x.worth[1]), 0);
    for (const x of f.off) for (const o of x.out) if (o.id && o.m !== x.held && o.v >= 1500 && x.worth[1] <= o.v * 0.5) add({ id: `sold-${x.p}`, text: `${S(o.m)} traded ${name(x.p)} to ${S(o.to)} in ${when(o.ts)}, when he was worth ${n0(o.v)}. He fell off in ${x.s}${x.open ? '' : `, and a year later he was worth ${n0(x.worth[1])}`}`, to: `/explore/trade/${o.id}`, who: [o.m, o.to], pid: x.p, season: x.s, w: 60 + Math.min(30, (o.v - x.worth[1]) / 160), s: 'fact' });
    for (const x of f.off) if (x.held && x.worth[0] - x.worth[1] >= 2000) add({ id: `boom-${x.p}`, text: `${name(x.p)} was worth ${n0(x.worth[0])} going into ${x.s}, then fell off with ${S(x.held)} holding him. ${x.open && x.s === f.season ? 'Now he’s' : 'A year later he was'} worth ${n0(x.worth[1])}`, to: `${B}&bomb-tab=off`, who: [x.held], pid: x.p, season: x.s, w: 58 + Math.min(24, (x.worth[0] - x.worth[1]) / 220), s: 'fact' });
    const w = [...H].sort((a, b) => lost(b) - lost(a))[0]; if (w && lost(w) >= 3000) add({ id: 'burned', text: `No GLDL manager has been burned more by aging stars than ${S(w.m)}: ${w9(w.held.length)} fell off on ${his(w.m)} roster, ${n0(lost(w))} of trade value gone`, to: `${B}&bomb-tab=off`, who: [w.m], w: 72, s: 'calc' });
    const [fell, back] = Object.values(f.odds).reduce(([a, b], x) => [a + x.fell, b + x.back], [0, 0]); if (fell) add({ id: 'cliff', text: `Since ${f.from}, ${fell} older NFL starters lost more than a third of their scoring in a season. ${back} of them ever got back`, to: `${B}&bomb-tab=off`, who: [], w: 62, s: 'fact' });
    for (const t of [...f.now].filter((x) => x.g >= 8 && x.ppg != null && x.ppg >= 0.8 * x.usual).sort((a, b) => blast(b) - blast(a)).slice(0, 7)) add({ id: `tick-${t.p}`, text: `${name(t.p)} is ${t.age} and still giving ${S(T.mgr(cur, t.rid))} ${n0(t.ppg!)} points a game. ${{ RB: 'Running backs', WR: 'Receivers', TE: 'Tight ends', QB: 'Quarterbacks' }[t.pos]} like him are gone within two seasons ${Math.round(t.gone[1] * 100)}% of the time`, to: B, who: [T.mgr(cur, t.rid)], pid: t.p, season: f.season, w: 64, s: 'est' });
  }
  // ---------- drafts and trades ----------
  for (const s of G.seasons) { const l = gm.drafts.filter((d) => d.season === s.season && d.since - d.usual >= 900).sort((a, b) => b.since - b.usual - (a.since - a.usual))[0]; if (l) { const like = gm.drafts.filter((d) => d.season === s.season && d.n < l.n && d.since < l.since).length; add({ id: `steal-${s.season}`, text: `${S(l.m)} took ${name(l.pid)} at ${l.label} in ${l.season}. He’s been worth more than ${like ? `${w9(like)} of the ${w9(l.n - 1)} players taken before him` : 'that spot usually brings'}`, to: `/draft?tab=history&season=${l.season}`, who: [l.m], pid: l.pid, season: l.season, w: 56 + Math.min(22, (l.since - l.usual) / 180), s: 'calc' }); } }
  const steal = gm.trades.filter((t) => t.call === 'good' && t.withM.length === 1).sort((a, b) => b.since[0] - b.since[1] - (a.since[0] - a.since[1])).slice(0, 4);
  // the best thing on each side: a pick counts as the player taken with it
  const lead = (l: string[], ts: number) => { const a = [...l].sort((x, y) => T.sinceOf(y as never, ts) - T.sinceOf(x as never, ts))[0]; if (!a) return null; const d = a.startsWith('pick:') ? T.drafted.get(a as never) : null; return d ? `the pick that became ${name(d.pid)}` : a.startsWith('player:') ? name(a.slice(7)) : 'a pick'; };
  steal.forEach((t, i) => { const g = lead(t.got, t.ts), v = lead(t.gave, t.ts); if (g) add({ id: `deal-${t.id}`, text: `${i ? 'One of the most one-sided trades in league history' : 'The most one-sided trade in league history so far'}: ${S(t.m)} got ${g}${t.got.length > 1 ? ' and more' : ''} from ${S(t.withM[0])} in ${t.season}${v ? ` for ${v}${t.gave.length > 1 ? ' and more' : ''}` : ''}`, to: `/explore/trade/${t.id}`, who: [t.m, t.withM[0]], season: t.season, w: 82 - i * 7, s: 'calc' }); });
  // ---------- rosters that could have been ----------
  for (const r of rebuilt) { if (!r.now || !now.has(r.m)) continue; const v = (x: { players: { v: number }[] }) => x.players.reduce((s, p) => s + p.v, 0), a = v(r.real as never), b = v(r.fair as never); if (!a || !b) continue; const k = b / a - 1; if (k >= 0.25) add({ id: `reb-${r.m}`, text: `Had ${S(r.m)} made the sensible choice every time, today’s roster would be worth about ${Math.round(k * 100)}% more`, to: `/explore/report?who=${r.m.split('+')[0]}&tab=rebuilt`, who: [r.m], w: 58 + Math.min(20, k * 30), s: 'if' }); else if (k <= -0.05) add({ id: `reb-${r.m}`, text: `${S(r.m)} ${has(r.m)} built a better roster than the sensible choice every time would have`, to: `/explore/report?who=${r.m.split('+')[0]}&tab=rebuilt`, who: [r.m], w: 64, s: 'if' }); }
  // a player's story once, and no manager in more than a few
  const seen = new Set<string>(), per = new Map<string, number>(); return out.sort((a, b) => b.w - a.w).filter((d) => { const k = d.pid ? `${d.pid}|${d.who[0]}` : d.id; if (seen.has(k)) return false; const n = per.get(d.who[0]) ?? 0; if (n >= 14) return false; seen.add(k); per.set(d.who[0], n + 1); return true; }).map((d) => ({ ...d, w: Math.round(d.w) }));
}
/** A steady order for a day: the strongest first, but a different start each day. */
export function pickFor(list: Discovery[], me: string | null, day: number, who?: string): Discovery[] {
  const mine = (d: Discovery) => !!me && d.who.some((m) => m.split('+').includes(me)), l = who ? list.filter((d) => d.who.some((m) => m.split('+').includes(who))) : list, h = (d: Discovery) => { let x = day * 2654435761; for (const c of d.id) x = (x ^ c.charCodeAt(0)) * 16777619 >>> 0; return (x >>> 0) / 4294967296; };
  return [...l].sort((a, b) => b.w + (mine(b) ? 12 : 0) + h(b) * 26 - (a.w + (mine(a) ? 12 : 0) + h(a) * 26));
}
