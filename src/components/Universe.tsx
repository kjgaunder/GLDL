// The Alternate Schedule Universe on screen: how each season spreads out over every schedule it could have had, one team's
// range of records, any single alternate season played out in full, and the titles each manager "should" have.
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAll } from '../pages/exploreData';
import { liveParams } from '../lib/query';
import { useMyPerson } from '../lib/gameday';
import { mKey, mName, mShort, useUniverse, useUniverses } from '../lib/gmData';
import { uniInput } from '../lib/universeData';
import { altSchedule, playSeason, type SeasonPlay, type UniInput, type Universe, type UniTeam } from '../lib/universe';
import { biggest, changes, kindness, pctIn, pctOf, rec, uniFacts } from '../lib/universeText';
import type { AllData } from '../lib/allData';
import type { Team } from '../lib/model';
import { DataTable, Skeleton, TeamBadge } from './kit';
import { DataNote, SureTag } from './Calls';
import { plural, scorePair } from '../lib/format';

/** ends a sentence without doubling the period in "Kyle G." */
const dot = (s: string) => (s.endsWith('.') ? s : `${s}.`);
const teamsOf = (all: AllData | undefined, season: string) => new Map((all?.seasons.find((s) => s.season === season)?.teams ?? []).map((t) => [String(t.rosterId), t]));
export const nameIn = (T: Map<string, Team>) => (id: string) => { const t = T.get(id); return t ? mShort(mKey(t.people)) : '—'; };

/** One team's season over every schedule: how often each record came up, with the real one lit. */
export function RecordSpread({ u, id, name, plain }: { u: Universe; id: string; name: string; plain?: boolean }) {
  const t = u.teams.find((x) => x.id === id), [pick, setPick] = useState<number | null>(null); if (!t) return null;
  const lo = Math.min(t.w, t.hist.findIndex((x) => x > 0)), hi = Math.max(t.w, t.hist.findLastIndex((x) => x > 0)), wins = Array.from({ length: hi - lo + 1 }, (_, i) => lo + i), max = Math.max(...t.hist), at = pick ?? t.w, k = kindness(t), d = t.w - t.avg;
  const lab = (n: number) => (n ? pctOf(n, u.sims) : '0%');
  return (
    <div className="spr">
      <div className="spr-plot" role="img" aria-label={`${name}: ${wins.map((w) => `${rec(w, u.weeks)} in ${lab(t.hist[w])}`).join(', ')}. The real record was ${rec(t.w, u.weeks)}.`}>
        {wins.map((w) => <button key={w} type="button" className={`${w === t.w ? 'real' : ''} ${w === at ? 'at' : ''}`} onClick={() => setPick(w)} aria-label={`${rec(w, u.weeks)}: ${lab(t.hist[w])}`}><em>{t.hist[w] / u.sims >= 0.03 || w === t.w ? (t.hist[w] ? pctIn(t.hist[w], u.sims) : '0%') : ''}</em><i style={{ height: `${Math.max(t.hist[w] ? 1.5 : 0, (t.hist[w] / max) * 100)}%` }} /><span>{rec(w, u.weeks)}</span></button>)}
      </div>
      <p className="spr-say"><b>{rec(at, u.weeks)}</b> {at === t.w ? (u.full ? 'is what really happened.' : 'is the record so far.') : ''} It comes up in {lab(t.hist[at])} of {u.sims.toLocaleString('en-US')} schedules.{at === t.w ? ` The average is ${t.avg.toFixed(1)} wins, so the real schedule ${Math.abs(d) < 0.25 ? 'neither helped nor hurt' : d > 0 ? `was worth ${d.toFixed(1)} extra` : `cost ${(-d).toFixed(1)}`}.` : ''}</p>
      {!plain && <dl className="spr-dl">
        <div><dt>How the real one compared</dt><dd>{k.text}{k.key !== 'typical' ? <small>harder than {t.harder >= 0.985 ? 'nearly all' : `${Math.round(t.harder * 100)}%`} of them</small> : ''}</dd></div>
        <div><dt>Best possible</dt><dd>{rec(t.best, u.weeks)}{t.bestSeen < t.best ? <small>most seen in a simulation: {rec(t.bestSeen, u.weeks)}</small> : <small>and it came up</small>}</dd></div>
        <div><dt>Worst possible</dt><dd>{rec(t.worst, u.weeks)}{t.worstSeen > t.worst ? <small>fewest seen in a simulation: {rec(t.worstSeen, u.weeks)}</small> : <small>and it came up</small>}</dd></div>
        {u.full && <div><dt>Made the playoffs</dt><dd>{pctOf(t.po, u.sims)}<small>really {t.made ? 'made them' : 'missed'}</small></dd></div>}
        {u.post && <div><dt>Won the title</dt><dd>{pctOf(t.ti, u.sims)}<small>{u.champion === id ? 'really won it' : 'really didn’t'}</small></dd></div>}
        {u.full && <div><dt>Finished first / last</dt><dd>{pctOf(t.first, u.sims)} / {pctOf(t.last, u.sims)}</dd></div>}
      </dl>}
      {!plain && !!t.swings.length && <p className="small"><b>Weeks that moved it most:</b> {t.swings.slice(0, 3).map((s) => `Week ${s.week}, ${s.d > 0 ? `a win that ${Math.round(s.d * 100)}% of the league would have denied ${name.includes(' & ') ? 'them' : 'him'}` : `a loss with a score that beats ${Math.round(-s.d * 100)}% of the league`}`).join('; ')}.</p>}
    </div>
  );
}

function OddsTable({ u, T, me, pick, sel }: { u: Universe; T: Map<string, Team>; me: string | null; pick: (id: string) => void; sel: string }) {
  const nm = nameIn(T), n = u.sims, div = u.teams.some((t) => t.div > 0), P = (k: keyof UniTeam, label: string, info: string, hideMobile?: boolean) => ({ key: String(k), label, info, hideMobile, num: true as const, value: (t: UniTeam) => t[k] as number, render: (t: UniTeam) => pctIn(t[k] as number, n) });
  return <DataTable rows={u.teams} rowKey={(t) => t.id} initial={{ key: 'avg', dir: 'desc' }} caption={`${u.season} over every schedule`} rowClass={(t) => (t.id === sel ? 'me' : t.id === me ? 'mine' : undefined)}
    cols={[
      { key: 'who', label: 'Manager', value: (t) => nm(t.id), desc: false, render: (t) => <button type="button" className="linkish" onClick={() => pick(t.id)}>{nm(t.id)}</button> },
      { key: 'w', label: 'Real', num: true, value: (t) => t.w, render: (t) => rec(t.w, u.weeks), info: 'The real regular-season record.' },
      { key: 'avg', label: 'Average', num: true, value: (t) => t.avg, render: (t) => t.avg.toFixed(1), info: 'Average wins over all the simulated schedules.' },
      ...(u.full ? [P('po', 'Playoffs', 'How often this team makes the playoffs.')] : []), ...(u.full && div ? [P('div', 'Division', 'How often it wins its division and the bye.')] : []), ...(u.post ? [P('fin', 'Final', 'How often it reaches the Championship.', true), P('ti', 'Title', 'How often it wins it all, using every team’s real playoff scores.')] : []),
      ...(u.post || (u.full && div) ? [P('toil', 'Toilet Bowl', 'How often it plays in the Toilet Bowl final.', true)] : []), ...(u.full ? [P('pun', 'Punished', 'How often it takes the season’s punishment, by that season’s rule.', true)] : []),
      { key: 'harder', label: 'Schedule', num: true, hideMobile: true, value: (t) => t.harder, render: (t) => `${Math.round(t.harder * 100)}%`, info: 'How hard the real schedule was: the share of possible schedules that would have given more wins (ties count half). 50% is typical.' },
    ]} legend="Tap a name to see that team’s range." />;
}

// ---------- one alternate season ----------
interface Saved { season: string; seed: number; label: string; at: number }
const KEY = 'gldl.altSeasons';
const readSaved = (): Saved[] => { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') as Saved[]; } catch { return []; } };
export function AltSeason({ U, u, T, me, seed, open }: { U: UniInput; u: Universe | null; T: Map<string, Team>; me: string | null; seed: number | null; open: (seed: number | null) => void }) {
  const nm = nameIn(T), [week, setWeek] = useState(1), [saved, setSaved] = useState(readSaved), [note, setNote] = useState('');
  const real = useMemo(() => playSeason(U, U.real), [U]), sched = useMemo(() => (seed == null ? null : altSchedule(U, seed)), [U, seed]), alt = useMemo(() => (sched ? playSeason(U, sched) : null), [U, sched]), mine = u?.teams.find((t) => t.id === me);
  const roll = () => { setWeek(1); setNote(''); open(1 + Math.floor(Math.random() * 999_999)); }, put = (l: Saved[]) => { setSaved(l); try { localStorage.setItem(KEY, JSON.stringify(l)); } catch { setNote('This browser won’t keep saved seasons.'); } };
  const link = () => `${location.origin}${location.pathname}#/explore/whatif-rosters?tab=alt&season=${U.season}&alt=${seed}`;
  const shareIt = async () => { const url = link(), text = alt ? `GLDL ${U.season}, but with a different schedule: ${alt.champion ? `${nm(alt.champion)} wins it all.` : 'see who makes it.'}` : ''; try { if (navigator.share) await navigator.share({ title: `GLDL ${U.season}, season #${seed}`, text, url }); else { await navigator.clipboard.writeText(url); setNote('Link copied.'); } } catch { /* closed the share sheet */ } };
  const mySaved = saved.filter((s) => s.season === U.season), isSaved = mySaved.some((s) => s.seed === seed);
  return (
    <div className="alts">
      <div className="alts-acts">
        <button type="button" className="btn-gold" onClick={roll}>{alt ? 'Play another season' : `Play a different ${U.season}`}</button>
        {mine && <><button type="button" className="chip" onClick={() => { setWeek(1); open(mine.seeds.best); }}>{nm(mine.id)}’s best ({rec(mine.bestSeen, U.reg.length)})</button><button type="button" className="chip" onClick={() => { setWeek(1); open(mine.seeds.worst); }}>{nm(mine.id)}’s worst ({rec(mine.worstSeen, U.reg.length)})</button>{mine.seeds.title != null && u?.champion !== mine.id && <button type="button" className="chip" onClick={() => { setWeek(1); open(mine.seeds.title); }}>One {nm(mine.id)} wins</button>}</>}
        {u?.final && <button type="button" className="chip" onClick={() => { setWeek(1); open(u.final!.seed); }}>The most common final</button>}
        {u?.field && !u.final && <button type="button" className="chip" onClick={() => { setWeek(1); open(u.field!.seed); }}>The most common playoffs</button>}
      </div>
      {seed != null && !alt && <div className="notice">That number doesn’t make a valid schedule. Try another.</div>}
      {alt && <Season U={U} alt={alt} real={real} nm={nm} T={T} me={me} week={week} setWeek={setWeek} />}
      {alt && <div className="alts-acts end">
        <button type="button" className="chip" disabled={isSaved} onClick={() => put([{ season: U.season, seed: seed!, label: alt.champion ? `${nm(alt.champion)} wins it all` : `${nm(alt.table[0].id)} finishes first`, at: Date.now() }, ...saved].slice(0, 30))}>{isSaved ? 'Saved' : 'Save this season'}</button>
        <button type="button" className="chip" onClick={() => void shareIt()}>Share it</button><button type="button" className="chip" onClick={() => open(null)}>Close</button><span className="small muted">Season #{seed}{note ? ` · ${note}` : ''}</span>
      </div>}
      {!!mySaved.length && <div className="alts-saved"><h4>Saved {U.season} seasons</h4>{mySaved.map((s) => <div key={s.seed}><button type="button" className="linkish" onClick={() => { setWeek(1); open(s.seed); }}>#{s.seed}: {s.label}</button><button type="button" className="x" aria-label={`Remove season ${s.seed}`} onClick={() => put(saved.filter((x) => x !== s))}>×</button></div>)}</div>}
    </div>
  );
}
function Season({ U, alt, real, nm, T, me, week, setWeek }: { U: UniInput; alt: SeasonPlay; real: SeasonPlay; nm: (id: string) => string; T: Map<string, Team>; me: string | null; week: number; setWeek: (w: number) => void }) {
  const big = biggest(real, alt), W = U.reg.length, w = Math.min(week, W), upto = (id: string) => { let a = 0, b = 0; for (const wk of alt.weeks.slice(0, w)) for (const g of wk) { if (g.a !== id && g.b !== id) continue; const [m, o] = g.a === id ? [g.as, g.bs] : [g.bs, g.as]; if (m > o) a++; else if (o > m) b++; } return `${a}–${b}`; }, realR = (id: string) => real.table.find((x) => x.id === id)!;
  const d1 = (id: string) => T.get(id)?.division, groups = U.divisional ? [1, 2].map((d) => alt.table.filter((t) => d1(t.id) === d).sort((a, b) => a.seed - b.seed)) : [alt.table];
  return (
    <>
      <div className="alts-top">
        {alt.champion ? <div className="champ"><span>Champion</span><b>{nm(alt.champion)}</b><small>{alt.champion === real.champion ? 'the same as in real life' : real.champion ? `really ${nm(real.champion)}` : ''}</small></div> : <div className="champ"><span>First place</span><b>{nm(alt.table[0].id)}</b><small>{alt.table[0].w}–{alt.table[0].l}; the playoffs aren’t over yet</small></div>}
        {alt.punished && <div><span>Punished</span><b>{nm(alt.punished)}</b><small>{alt.punished === real.punished ? 'the same' : real.punished ? `really ${nm(real.punished)}` : ''}</small></div>}
        <div><span>Biggest gain</span><b>{big.up.length ? big.up.map((x) => nm(x.id)).slice(0, 2).join(', ') : 'Nobody'}</b><small>{big.up.length ? `+${plural(big.up[0].d, 'win')}` : ''}</small></div>
        <div><span>Biggest drop</span><b>{big.down.length ? big.down.map((x) => nm(x.id)).slice(0, 2).join(', ') : 'Nobody'}</b><small>{big.down.length ? `−${plural(-big.down[0].d, 'win')}` : ''}</small></div>
      </div>
      <ul className="gm-pts">{changes(real, alt, nm, U.season).map((t) => <li key={t}>{t}</li>)}</ul>
      {groups.map((g, i) => <div key={i} className="tbl-wrap card"><table className="tbl alts-t"><thead><tr><th>#</th><th>{U.divisional ? `Division ${i + 1}` : 'Standings'}</th><th className="num">Record</th><th className="num">Really</th><th /></tr></thead><tbody>{g.map((t) => { const r = realR(t.id), inn = alt.playoffs.includes(t.id), was = real.playoffs.includes(t.id); return <tr key={t.id} className={t.id === me ? 'me' : ''}><td>{t.seed}</td><td>{nm(t.id)}</td><td className="num"><b>{t.w}–{t.l}</b></td><td className="num muted">{r.w}–{r.l}</td><td>{inn && !was ? <span className="vd vd-good">In</span> : !inn && was ? <span className="vd vd-mistake">Out</span> : inn ? <span className="vd vd-fair">Playoffs</span> : null}</td></tr>; })}</tbody></table></div>)}
      <div className="alts-wk"><button type="button" className="chip" disabled={w <= 1} onClick={() => setWeek(w - 1)} aria-label="Week before">‹</button><label><span className="sr-only">Week</span><select value={w} onChange={(e) => setWeek(Number(e.target.value))}>{Array.from({ length: W }, (_, i) => <option key={i} value={i + 1}>Week {i + 1}</option>)}</select></label><button type="button" className="chip" disabled={w >= W} onClick={() => setWeek(w + 1)} aria-label="Next week">›</button></div>
      <div className="alts-g">{alt.weeks[w - 1].map((g) => { const [a, b] = g.as >= g.bs ? [g.a, g.b] : [g.b, g.a]; return <div key={g.a + g.b} className={a === me || b === me ? 'me' : ''}><TeamBadge people={T.get(a)?.people ?? []} size="sm" /><b>{nm(a)}</b><small>{upto(a)}</small><span>{scorePair(Math.max(g.as, g.bs), Math.min(g.as, g.bs))}</span><TeamBadge people={T.get(b)?.people ?? []} size="sm" /><em>{nm(b)}</em><small>{upto(b)}</small></div>; })}</div>
      {!!alt.games.length && <><h4 className="gm-h">The postseason</h4><div className="alts-g">{alt.games.map((g) => { const [hi, lo] = g.w === g.a ? [g.as, g.bs] : [g.bs, g.as]; return <div key={g.name + g.a} className={g.w === me || g.l === me ? 'me' : ''}><TeamBadge people={T.get(g.w)?.people ?? []} size="sm" /><b>{nm(g.w)}</b><small>{g.name}</small><span>{scorePair(hi, lo)}</span><TeamBadge people={T.get(g.l)?.people ?? []} size="sm" /><em>{nm(g.l)}</em><small>Week{g.weeks.length > 1 ? `s ${g.weeks.join('–')}` : ` ${g.weeks[0]}`}</small></div>; })}</div></>}
    </>
  );
}

/** History · What if · Alternate seasons. */
export function AlternateSeasons() {
  const all = useAll(), [sp, setSp] = useSearchParams(), [me] = useMyPerson(), seasons = all.data?.seasons.map((s) => s.season) ?? [], season = seasons.includes(sp.get('season') ?? '') ? sp.get('season')! : seasons[0] ?? '';
  const uq = useUniverse(season), u = uq.data, T = useMemo(() => teamsOf(all.data, season), [all.data, season]), U = useMemo(() => (all.data && season ? uniInput(all.data, season) : null), [all.data, season]);
  const mine = [...T.values()].find((t) => me && t.people.includes(me)), want = sp.get('who'), whoT = [...T.values()].find((t) => want && t.people.includes(want as never)), sel = String((whoT ?? mine ?? [...T.values()][0])?.rosterId ?? ''), alt = sp.get('alt'), nm = nameIn(T);
  const set = (k: string, v: string | null) => setSp((p) => { const n = liveParams(p); if (v == null) n.delete(k); else n.set(k, v); return n; }, { replace: true });
  if (!all.data) return <Skeleton rows={6} />; if (!U) return <div className="card empty">No finished weeks in {season} yet.</div>;
  const facts = u ? uniFacts(u, nm).slice(0, 3) : [];
  return (
    <>
      <div className="pp-sel" style={{ margin: '0 0 12px' }}><select aria-label="Season" value={season} onChange={(e) => setSp((p) => { const n = liveParams(p); n.set('season', e.target.value); n.delete('alt'); return n; }, { replace: true })}>{seasons.map((s) => <option key={s} value={s}>Season {s}</option>)}</select></div>
      {!!facts.length && <ul className="uf">{facts.map((f) => <li key={f.rid + f.kind}><TeamBadge people={T.get(f.rid)?.people ?? []} size="sm" /><span>{f.text}</span></li>)}</ul>}
      <AltSeason key={season} U={U} u={u ?? null} T={T} me={sel} seed={alt ? Number(alt) : null} open={(s) => set('alt', s == null ? null : String(s))} />
      {u ? <>
        <h3 className="gm-h">{nm(sel)}’s {season}, over {u.sims.toLocaleString('en-US')} schedules</h3>
        <div className="pp-sel"><select aria-label="Team" value={sel} onChange={(e) => set('who', T.get(e.target.value)!.people[0])}>{[...T.values()].map((t) => <option key={t.rosterId} value={t.rosterId}>{mName(mKey(t.people))}</option>)}</select></div>
        <RecordSpread u={u} id={sel} name={nm(sel)} />
        <h3 className="gm-h">Every team</h3>
        <OddsTable u={u} T={T} me={mine ? String(mine.rosterId) : null} sel={sel} pick={(id) => set('who', T.get(id)!.people[0])} />
        {(u.field || u.final) && <p className="small">{u.field && <><b>Most common playoff field</b> ({pctOf(u.field.n, u.sims)}): {dot(u.field.ids.map(nm).join(', '))} </>}{u.final && <><b>Most common final</b> ({pctOf(u.final.n, u.sims)}): {dot(u.final.ids.map(nm).join(' against '))}</>}</p>}
      </> : uq.loading ? <Skeleton rows={5} /> : <div className="card empty">The saved simulations for {season} didn’t load. You can still play single seasons above.</div>}
      <DataNote><SureTag s="sim" /> Every team keeps the points it really scored each week; only who it played changes. Schedules follow the season’s own rules: {U.divisional ? 'ten teams in two divisions, 14 weeks, the real Week 1 rivalry games, division opponents twice, everyone else once, and at least three weeks between rematches (the real 2026 schedule had a few closer than that).' : 'eight teams and 13 weeks, every opponent once in Weeks 1–7 and the first six again in the same order, as Sleeper built them.'} Playoff games use every team’s real scores from those weeks, even teams that were already out and may not have set a lineup. The same season number always gives the same season. <Link to="/hall?tab=titles&part=expected">Titles won against titles expected ›</Link></DataNote>
    </>
  );
}

/** The Hall · titles: rings won against rings the schedules say each manager should have. */
export function ExpectedTitles() {
  const all = useAll(), done = all.data?.seasons.map((s) => s.season) ?? [], q = useUniverses(done), us = (q.data ?? []).filter((u) => u.post);
  const rows = useMemo(() => { const m = new Map<string, { m: string; won: number; exp: number; best: { s: string; p: number } | null; n: number }>(); for (const u of us) { const T = teamsOf(all.data, u.season); for (const t of u.teams) { const k = mKey(T.get(t.id)?.people ?? []); if (!k) continue; const r = m.get(k) ?? { m: k, won: 0, exp: 0, best: null, n: 0 }, p = t.ti / u.sims; r.n++; r.exp += p; if (u.champion === t.id) r.won++; else if (!r.best || p > r.best.p) r.best = { s: u.season, p }; m.set(k, r); } } return [...m.values()]; }, [us, all.data]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!us.length) return q.loading || all.loading ? <Skeleton rows={5} /> : null;
  const E = us.flatMap((u) => { const T = teamsOf(all.data, u.season), nm = nameIn(T); return u.teams.map((t) => ({ u, t, who: nm(t.id), po: t.po / u.sims, ti: t.ti / u.sims, champ: u.champion === t.id })); }), top = (f: (x: (typeof E)[number]) => boolean, by: (x: (typeof E)[number]) => number) => E.filter(f).sort((a, b) => by(b) - by(a))[0];
  const items: [string, (typeof E)[number] | undefined, (x: (typeof E)[number]) => string][] = [
    ['Luckiest champion', top((x) => x.champ, (x) => -x.ti), (x) => `won the ${x.u.season} title, which happens in ${pctOf(x.t.ti, x.u.sims)} of its possible schedules`],
    ['Most certain champion', top((x) => x.champ, (x) => x.ti), (x) => `wins the ${x.u.season} title in ${pctOf(x.t.ti, x.u.sims)} of schedules`],
    ['Most often denied', top((x) => !x.champ, (x) => x.ti), (x) => `would have won ${x.u.season} in ${pctOf(x.t.ti, x.u.sims)} of schedules`],
    ['Best team to miss the playoffs', top((x) => !x.t.made, (x) => x.po), (x) => `missed in ${x.u.season} despite making them in ${pctOf(x.t.po, x.u.sims)}`],
    ['Weakest team to make them', top((x) => x.t.made, (x) => -x.po), (x) => `made them in ${x.u.season}, which happens in ${pctOf(x.t.po, x.u.sims)}`],
  ];
  return (
    <>
      <p className="gm-lead">Every finished season, replayed over 10,000 schedules it could have had. The scores stay real. Only who played whom changes.</p>
      <DataTable rows={rows} rowKey={(r) => r.m} initial={{ key: 'exp', dir: 'desc' }} caption="Titles won and expected" cols={[
        { key: 'who', label: 'Manager', value: (r) => mShort(r.m), desc: false },
        { key: 'won', label: 'Won', num: true, value: (r) => r.won, render: (r) => <b>{r.won}</b> },
        { key: 'exp', label: 'Expected', num: true, value: (r) => r.exp, render: (r) => r.exp.toFixed(1), info: 'The share of schedules each season’s team wins the title in, added up.' },
        { key: 'd', label: 'Difference', num: true, value: (r) => r.won - r.exp, render: (r) => <span className={r.won - r.exp >= 0.05 ? 'up2' : r.won - r.exp <= -0.05 ? 'dn2' : ''}>{Math.abs(r.won - r.exp) < 0.05 ? '0.0' : `${r.won - r.exp > 0 ? '+' : '−'}${Math.abs(r.won - r.exp).toFixed(1)}`}</span> },
        { key: 'near', label: 'Best without a ring', value: (r) => r.best?.p ?? 0, render: (r) => (r.best && r.best.p >= 0.005 ? `${r.best.s}, ${Math.round(r.best.p * 100)}%` : '—'), info: 'The season he didn’t win that he’d have won most often.' },
      ]} />
      <dl className="uf-dl">{items.map(([l, x, f]) => x && <div key={l}><dt>{l}</dt><dd><Link to={`/explore/whatif-rosters?tab=alt&season=${x.u.season}&who=${teamsOf(all.data, x.u.season).get(x.t.id)?.people[0] ?? ''}`}><b>{x.who}</b></Link> {f(x)}.</dd></div>)}</dl>
      <DataNote><SureTag s="sim" /> {us.map((u) => u.season).sort().join(', ')}. The 2026 season joins once its Championship is over.</DataNote>
    </>
  );
}
