// The Perfect GM (Dec 2026): a manager's whole record of decisions, kept in three views that never mix. What he did,
// what was reasonable with what was known that day, and what perfect hindsight would have done. Grades first, then every
// pick, trade, pickup, lineup and cut behind them, the roster better decisions would have built, and the ones that got away.
import { useMemo, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAll, useMoves, usePlayers } from './exploreData';
import { playerName, playerPositions } from '../lib/allData';
import { useMyPerson } from '../lib/gameday';
import { liveParams } from '../lib/query';
import { isPick, parsePick, pickName } from '../lib/moves';
import { teamPeopleLabel } from '../lib/model';
import { useGm, useRebuilt, useRegrets, dayText, mKey, mName, monthOf, mPeople, mShort, onDay } from '../lib/gmData';
import { GRADES, WEIGHT, type Alt, type DraftCall, type Exit, type GmFile, type GradeKey, type LineSeason, type TradeSide, type WireSeason } from '../lib/gm';
import { GRADE_HOW, GRADE_NAME, GRADE_SHORT, gradeLine, mine, reasonFor } from '../lib/gmText';
import type { AltRoster, Change, Rebuilt } from '../lib/rebuilt';
import { Against, DataNote, Letter, SureTag, VerdictKey, VerdictTag, Versus } from '../components/Calls';
import { RegretList } from '../components/Regrets';
import { DataTable, Skeleton, TeamBadge } from '../components/kit';
import { PageTabs, type PTab } from '../components/PageTabs';
import { JSection, jumpTo } from '../components/JumpCards';
import { PLink } from '../components/nav';
import { ordinal, plural } from '../lib/format';
import { cap, his, he } from '../lib/pronoun';
import { SeasonLineups } from './ManagerReport';

const n0 = (x: number) => Math.round(x).toLocaleString('en-US'), sg = (x: number) => `${x >= 0 ? '+' : '−'}${n0(Math.abs(x))}`;
const TABS: PTab[] = [
  { id: 'grades', title: 'Grades', parts: [{ id: 'card', title: 'Grades' }, { id: 'league', title: 'Every manager' }] },
  { id: 'drafting', title: 'Drafting', parts: [{ id: 'picks', title: 'Drafting' }] },
  { id: 'trading', title: 'Trading', parts: [{ id: 'trades', title: 'Trading' }] },
  { id: 'lineup', title: 'Lineups', parts: [{ id: 'calls', title: 'Lineups' }, { id: 'weeks', title: 'Season by week' }] },
  { id: 'waivers', title: 'Waivers & cuts', parts: [{ id: 'wire', title: 'Pickups' }, { id: 'cuts', title: 'Cuts' }] },
  { id: 'rebuilt', title: 'Rebuilt roster', parts: [{ id: 'roster', title: 'Rebuilt roster' }] },
  { id: 'away', title: 'Got away', parts: [{ id: 'regrets', title: 'The ones that got away' }] },
];
const ALIAS = { lineups: 'lineup', draft: 'drafting', regret: 'away' };
export const TAB_OF: Record<GradeKey, string> = { draft: 'drafting', trade: 'trading', wire: 'waivers', lineup: 'lineup', keep: 'cuts', build: 'rebuilt', future: 'rebuilt' };

export default function PerfectGM() {
  const all = useAll(), players = usePlayers(), gm = useGm(), [sp, setSp] = useSearchParams(), [me] = useMyPerson(), f = gm.data;
  // an old link named a season and a roster; the page is about the manager now
  const old = sp.get('team') && all.data ? all.data.seasons.find((s) => s.season === (sp.get('season') ?? all.data!.seasons[0].season))?.teams.find((t) => String(t.rosterId) === sp.get('team')) : undefined, want = sp.get('who');
  const row = f?.managers.find((x) => want && mPeople(x.m).includes(want)) ?? (old ? f?.managers.find((x) => x.m === mKey(old.people)) : undefined) ?? f?.managers.find((x) => me && mPeople(x.m).includes(me)) ?? f?.managers[0];
  const set = (k: string, v: string | null) => setSp((p) => { const n = liveParams(p); n.delete('team'); if (v == null) n.delete(k); else n.set(k, v); return n; }, { replace: true });
  const name = (pid: string) => playerName(players.data, pid);
  if (!f || !row) return <><Head />{gm.loading ? <Skeleton rows={6} h={60} /> : <div className="card empty">The saved grades didn’t load. Check your connection and try again.</div>}</>;
  const people = mPeople(row.m), cur = all.data?.seasons[0].teams.flatMap((t) => [mKey(t.people)]) ?? [], sorted = [...f.managers].sort((a, b) => Number(cur.includes(b.m)) - Number(cur.includes(a.m)) || mName(a.m).localeCompare(mName(b.m)));
  return (
    <>
      <Head who={<select aria-label="Manager" value={people[0]} onChange={(e) => set('who', e.target.value)}>{sorted.map((x) => <option key={x.m} value={mPeople(x.m)[0]}>{mName(x.m)}{cur.length && !cur.includes(x.m) ? ' (former)' : ''}</option>)}</select>} />
      <Hero f={f} m={row.m} />
      <PageTabs tabs={TABS} alias={ALIAS} label={`${mName(row.m)}’s decisions`}>
        <JSection id="card" title="Grades" eager><Card f={f} m={row.m} name={name} /></JSection>
        <JSection id="league" title="Every manager"><LeagueCard f={f} m={row.m} pick={(m) => set('who', mPeople(m)[0])} /></JSection>
        <JSection id="picks" title="Drafting"><Drafting f={f} m={row.m} name={name} /></JSection>
        <JSection id="trades" title="Trading"><Trading f={f} m={row.m} name={name} /></JSection>
        <JSection id="calls" title="Lineups"><Lineups f={f} m={row.m} /></JSection>
        <JSection id="weeks" title="Season by week"><SeasonLineups people={people} /></JSection>
        <JSection id="wire" title="Pickups"><Wire f={f} m={row.m} name={name} /></JSection>
        <JSection id="cuts" title="Cuts"><Cuts f={f} m={row.m} name={name} /></JSection>
        <JSection id="roster" title="Rebuilt roster"><RebuiltRoster m={row.m} name={name} pos={(p) => playerPositions(players.data, p)[0] ?? ''} /></JSection>
        <JSection id="regrets" title="The ones that got away"><RegretList m={row.m} /></JSection>
      </PageTabs>
      <DataNote>Values are weekly superflex market values from DynastyProcess (built on FantasyPros’ rankings), through {dayText(f.valued)}. Lineups are graded against Sleeper’s projections, through Week {f.week.week} of {f.week.season}. Schedule luck and injuries never count for or against a grade.</DataNote>
    </>
  );
}
function Head({ who }: { who?: ReactNode }) {
  return <div className="pagehead"><div><div className="eyebrow">Every decision, graded</div><h1>The Perfect GM</h1></div>{who && <div className="pp-sel" style={{ margin: 0 }}>{who}</div>}</div>;
}
function Hero({ f, m }: { f: GmFile; m: string }) {
  const row = f.managers.find((x) => x.m === m)!, g = row.grades.find((x) => x.key === 'overall'), people = mPeople(m), a = row.seasons[0], b = row.seasons[row.seasons.length - 1];
  return (
    <section className="gmh" data-crumb={`${mName(m)}: The Perfect GM`}>
      <TeamBadge people={people} size="lg" />
      <div className="gmh-n"><b>{mName(m)}</b><span>{a === b ? a : `${a}–${b}`}{g ? ` · ${ordinal(g.rank)} of ${g.of} managers` : ''}</span></div>
      {g ? <Letter l={g.letter} size="lg" /> : <span className="gmh-none">Not enough moves yet</span>}
      <p>{gradeLine(g, mName(m))}{row.seasons.length === 1 ? ' One season is a small sample, so expect this to move.' : ''}</p>
    </section>
  );
}

// ---------- grades ----------
function Card({ f, m, name }: { f: GmFile; m: string; name: (p: string) => string }) {
  const row = f.managers.find((x) => x.m === m)!;
  return (
    <>
      <div className="gmc">{GRADES.map((k) => {
        const g = row.grades.find((x) => x.key === k), r = reasonFor(f, m, k, name), at = TAB_OF[k];
        return (
          <article key={k} className="gmc-r">
            <div className="gmc-l">{g ? <Letter l={g.letter} /> : <span className="muted">—</span>}</div>
            <div className="gmc-b">
              <h3><button type="button" onClick={() => jumpTo(at === 'rebuilt' ? 'roster' : at === 'drafting' ? 'picks' : at === 'trading' ? 'trades' : at === 'waivers' ? 'wire' : at === 'lineup' ? 'calls' : at)}>{GRADE_NAME[k]} ›</button>{g && <span className="muted small">{ordinal(g.rank)} of {g.of}</span>}</h3>
              <p>{g ? r.text : 'Not enough of these yet to grade.'}</p>
              {g && <div className="gmc-h"><span>On the day</span><Against v={g.judgment} label="On the day" /><span>How it turned out</span><Against v={g.results} label="How it turned out" /></div>}
              {(r.best || r.worst) && <p className="small gmc-x">{r.best && <span><b>Best:</b> {r.best.kind === 'trade' ? <Link to={`/explore/trade/${r.best.id}`}>{r.best.text}</Link> : r.best.text}</span>}{r.worst && <span><b>{k === 'keep' ? 'Costliest' : 'Worst'}:</b> {r.worst.kind === 'trade' ? <Link to={`/explore/trade/${r.worst.id}`}>{r.worst.text}</Link> : r.worst.text}</span>}</p>}
            </div>
          </article>
        );
      })}</div>
      <details className="emb-how"><summary>How the grades work</summary>
        <p className="small">Every grade is half how the choices looked on the day and half how they turned out, each measured against all {f.managers.length} managers in GLDL history. The line in the middle of a bar is the average; blue to the right is better, orange to the left is worse. A B is average, and each full step above or below is about two thirds of a standard deviation.</p>
        <dl className="gmc-how">{GRADES.map((k) => <div key={k}><dt>{GRADE_NAME[k]} <span className="muted">{Math.round(WEIGHT[k] * 100)}% of the overall grade</span></dt><dd><b>On the day:</b> {GRADE_HOW[k].looked}. <b>Turned out:</b> {GRADE_HOW[k].turned}.</dd></div>)}</dl>
        <p className="small">Left out: commissioner fixes, a cut undone within three days, the 2025 roster released when its manager left, the 2026 compensation picks, and players taken in the supplemental draft.</p>
      </details>
    </>
  );
}
function LeagueCard({ f, m, pick }: { f: GmFile; m: string; pick: (m: string) => void }) {
  const rows = f.managers, g = (x: GmFile['managers'][number], k: string) => x.grades.find((y) => y.key === k);
  return <DataTable rows={rows} rowKey={(r) => r.m} initial={{ key: 'overall', dir: 'desc' }} rowClass={(r) => (r.m === m ? 'me' : undefined)} caption="Grades for every manager"
    cols={[
      { key: 'who', label: 'Manager', value: (r) => mName(r.m), desc: false, render: (r) => <button type="button" className="linkish" onClick={() => { pick(r.m); window.scrollTo(0, 0); }}>{mShort(r.m)}</button> },
      { key: 'overall', label: 'Overall', value: (r) => g(r, 'overall')?.score ?? null, desc: true, render: (r) => (g(r, 'overall') ? <Letter l={g(r, 'overall')!.letter} size="sm" /> : '—') },
      ...GRADES.map((k) => ({ key: k, label: GRADE_SHORT[k], value: (r: GmFile['managers'][number]) => g(r, k)?.score ?? null, desc: true, render: (r: GmFile['managers'][number]) => (g(r, k) ? <span className={`ltr-t ltr-${g(r, k)!.letter[0].toLowerCase()}`}>{g(r, k)!.letter}</span> : <span className="muted">—</span>) })),
      { key: 'n', label: 'Seasons', num: true, value: (r) => r.seasons.length },
    ]} legend="Tap a name to open that manager." />;
}

// ---------- drafting ----------
const FILTERS = [['all', 'All'], ['good', 'Good calls'], ['bad', 'Questionable & mistakes'], ['hindsight', 'Hindsight']] as const;
type Fl = (typeof FILTERS)[number][0];
const keepFl = (v: string, x: Fl) => x === 'all' || (x === 'bad' ? v === 'questionable' || v === 'mistake' : v === x);
const Chips = ({ v, set, n }: { v: Fl; set: (f: Fl) => void; n: (f: Fl) => number }) => <div className="chips gm-fl">{FILTERS.map(([k, l]) => <button key={k} type="button" className={`chip ${v === k ? 'on' : ''}`} aria-pressed={v === k} disabled={!n(k)} onClick={() => set(k)}>{l} {n(k)}</button>)}</div>;
function Drafting({ f, m, name }: { f: GmFile; m: string; name: (p: string) => string }) {
  const [fl, setFl] = useState<Fl>('all'), [open, setOpen] = useState<string | null>(null), [every, setEvery] = useState(false), list = mine(f.drafts, m).sort((a, b) => b.season.localeCompare(a.season)); if (!list.length) return <div className="card empty">No draft picks yet.</div>;
  const seasons = [...new Set(list.map((x) => x.season))], short = !every && fl === 'all' && seasons.length > 3, shown = short ? seasons.slice(0, 2) : seasons;
  return (
    <>
      <p className="gm-lead">{reasonFor(f, m, 'draft', name).text}</p>
      <Chips v={fl} set={setFl} n={(k) => list.filter((x) => keepFl(x.call, k)).length} />
      {shown.map((s) => { const L = list.filter((x) => x.season === s && keepFl(x.call, fl)); return L.length ? <div key={s} className="gm-yr"><h3>{s}</h3>{L.map((x) => <DraftRow key={x.id} x={x} name={name} open={open === x.id} toggle={() => setOpen(open === x.id ? null : x.id)} />)}</div> : null; })}
      {short && <button type="button" className="capped-btn" onClick={() => setEvery(true)}>Earlier drafts: {seasons.slice(2).join(', ')}</button>}
      <p className="small muted">Tap a pick to see who was still on the board. “That day” is his market value when the draft started; “since” is his average market value from then to now, so one hot month doesn’t decide it.</p>
      <VerdictKey />
    </>
  );
}
function DraftRow({ x, name, open, toggle }: { x: DraftCall; name: (p: string) => string; open: boolean; toggle: () => void }) {
  const alt = (a: Alt, k: 'then' | 'since') => <li key={a.pid}><PLinkName pid={a.pid} name={name(a.pid)} /><span className="muted">{a.label}, {mShort(a.m)}</span><b>{n0(a[k])}</b></li>;
  return (
    <div className={`gmr ${open ? 'open' : ''}`}>
      <button type="button" className="gmr-h" aria-expanded={open} onClick={toggle}><span className="gmr-k">{x.label}</span><span className="gmr-n"><b>{name(x.pid)}</b><small>{n0(x.then)} that day, {n0(x.since)} since</small></span><VerdictTag v={x.call} /></button>
      {open && <div className="gmr-b">
        <p>{x.why}</p>
        <div className="gm3"><div><b>{n0(x.pts)}</b><span>points since, started or not</span></div><div><b>{n0(x.started)}</b><span>started for this team</span></div>{!x.supp && <div><b>{n0(x.usual)}</b><span>what this spot usually brings</span></div>}</div>
        {x.need && <p className="small">Thinnest position that day, against the league: <b>{x.need}</b>.</p>}
        {!!x.best.length && <div className="gm2">
          <div><h4>Worth most that day <small>still on the board</small></h4><ul className="gm-alts">{x.best.map((a) => alt(a, 'then'))}</ul></div>
          <div><h4>Turned out best <small>only known now</small></h4><ul className="gm-alts">{x.hind.map((a) => alt(a, 'since'))}</ul></div>
        </div>}
        <p className="small"><Link to={`/explore/player/${x.pid}`}>{name(x.pid)}’s page ›</Link> <Link to={`/draft?tab=history&part=board&board-draft=${x.season}`}>The whole {x.season} board ›</Link></p>
      </div>}
    </div>
  );
}
const PLinkName = ({ pid, name }: { pid: string; name: string }) => <Link to={`/explore/player/${pid}`}>{name}</Link>;

// ---------- trading ----------
const assets = (l: string[], name: (p: string) => string) => l.map((a) => (isPick(a as never) ? pickName(a) : name(a.slice(7)))).join(', ') || 'nothing';
function Trading({ f, m, name }: { f: GmFile; m: string; name: (p: string) => string }) {
  const [fl, setFl] = useState<Fl>('all'), [n, setN] = useState(12), list = mine(f.trades, m).sort((a, b) => b.ts - a.ts), shown = list.filter((x) => keepFl(x.call, fl)), max = Math.max(...list.flatMap((x) => [...x.then, ...x.since]), 1);
  if (!list.length) return <div className="card empty">No trades yet.</div>;
  return (
    <>
      <p className="gm-lead">{reasonFor(f, m, 'trade', name).text}</p>
      <Chips v={fl} set={(x) => { setFl(x); setN(12); }} n={(k) => list.filter((x) => keepFl(x.call, k)).length} />
      {shown.slice(0, n).map((x) => <TradeRow key={x.id} x={x} name={name} max={max} />)}
      {shown.length > n && <button type="button" className="capped-btn" onClick={() => setN(shown.length)}>Show all {shown.length}</button>}
      <p className="small muted">Only trades that really happened are here. A used draft pick counts as the player taken with it. The trade’s own page has the points each side started and the whole trade tree.</p>
      <VerdictKey />
    </>
  );
}
/** One trade: who with, what moved and the call; the two scales and the reason when opened. */
export function TradeRow({ x, name, max, open: o0 }: { x: TradeSide; name: (p: string) => string; max: number; open?: boolean }) {
  const [open, setOpen] = useState(!!o0);
  return (
    <div className={`gmr ${open ? 'open' : ''}`}>
      <button type="button" className="gmr-h two" aria-expanded={open} onClick={() => setOpen(!open)}><span className="gmr-n"><b>{x.withM.map(mShort).join(' and ')}, {monthOf(x.ts)}</b><small>Got {assets(x.got, name)}</small><small>Gave {assets(x.gave, name)}</small></span><VerdictTag v={x.call} /></button>
      {open && <div className="gmr-b">
        <p>{x.why}{x.started > 0 ? ` What he got has started for ${n0(x.started)} points on this team.` : ''}{x.open ? ' Some of the picks in it haven’t been used yet.' : ''}</p>
        <div className="gm2"><div><h4>On the market that day</h4><Versus a={x.then[0]} b={x.then[1]} max={max} la="Got" lb="Gave" /></div><div><h4>Worth on average since</h4><Versus a={x.since[0]} b={x.since[1]} max={max} la="Got" lb="Gave" /></div></div>
        <p className="small"><Link to={`/explore/trade/${x.id}`}>Trade page, {onDay(x.ts)} ›</Link></p>
      </div>}
    </div>
  );
}

// ---------- lineups ----------
const fin = (a: { w: number; l: number; made: boolean; title: boolean | null }) => <>{a.w}–{a.l}{a.title ? <small>champion</small> : a.made ? <small>playoffs</small> : <small className="muted">missed</small>}</>;
function Lineups({ f, m }: { f: GmFile; m: string }) {
  const l = mine(f.lines, m).sort((a, b) => b.season.localeCompare(a.season)), people = mPeople(m); if (!l.length) return <div className="card empty">No finished games yet.</div>;
  const calls = (['mistake', 'questionable', 'hindsight'] as const).map((k) => [k, l.reduce((s, x) => s + x.calls[k], 0)] as const), pos = Object.entries(l.reduce<Record<string, number>>((o, x) => { for (const [p, v] of Object.entries(x.pos)) o[p] = (o[p] ?? 0) + v; return o; }, {})).sort((a, b) => b[1] - a[1]), po = l.flatMap((x) => x.po.map((y) => ({ ...y, season: x.season }))), swing = l.filter((x) => x.alt && ((x.alt.fair.made && !x.alt.real.made) || (x.alt.best.title && !x.alt.real.title))), g = l.reduce((s, x) => s + x.games, 0);
  return (
    <>
      <p className="gm-lead">{reasonFor(f, m, 'lineup', (p) => p).text}</p>
      <div className="tbl-wrap card"><table className="tbl gm-lt"><caption className="sr-only">Each season with other lineups</caption>
        <thead><tr><th>Season</th><th>Real</th><th>Projected</th><th>Perfect</th></tr></thead>
        <tbody>{l.map((x) => x.alt && <tr key={x.season}><td><b>{x.season}</b></td><td>{fin(x.alt.real)}</td><td className={x.alt.fair.w > x.alt.real.w ? 'up2' : x.alt.fair.w < x.alt.real.w ? 'dn2' : ''}>{fin(x.alt.fair)}</td><td>{fin(x.alt.best)}</td></tr>)}</tbody></table></div>
      <p className="small muted"><SureTag s="if" /> The same schedule and everyone else’s real scores, with only {his(people)} lineups changed. “Projected” is the lineup Sleeper’s projections pointed to before kickoff: a fair standard. “Perfect” needs to know the results first.</p>
      {!!swing.length && <ul className="gm-pts">{swing.map((x) => <li key={x.season}>{x.alt!.fair.made && !x.alt!.real.made ? <><b>{x.season}:</b> the projections’ own lineups would have gone {x.alt!.fair.w}–{x.alt!.fair.l} and made the playoffs.</> : <><b>{x.season}:</b> with every lineup right, {he(people)} would have won the title.</>}</li>)}</ul>}
      <h3 className="gm-h">Every missed swap, sorted by what was known</h3>
      <div className="gm3">{calls.map(([k, n]) => <div key={k}><b>{n}</b><span><VerdictTag v={k} /></span></div>)}</div>
      <h3 className="gm-h">Where the points were left</h3>
      <div className="gm-bars">{pos.slice(0, 6).map(([p, v]) => <div key={p}><span className={`pos ${p}`}>{p}</span><i><u style={{ width: `${(v / pos[0][1]) * 100}%` }} /></i><b>{(v / Math.max(1, g)).toFixed(1)}</b></div>)}</div>
      <p className="small muted">Points a game left on the bench at each position, over {plural(g, 'game')}, against the best lineup he could have set.</p>
      {!!po.length && <><h3 className="gm-h">Playoff games a different lineup would have won</h3><ul className="gm-pts">{po.map((y) => <li key={y.season + y.label}><Link to={y.to}><b>{y.season} {y.label.split(' · ')[0]}</b></Link>, lost to {mShort(y.opp)} by {y.by.toFixed(2)}. {y.fair ? 'The projections’ own lineup would have won it.' : 'Only hindsight wins this one: the projections’ lineup loses too.'}</li>)}</ul></>}
      <VerdictKey only={['hindsight', 'questionable', 'mistake']} />
    </>
  );
}

// ---------- waivers and cuts ----------
function Wire({ f, m, name }: { f: GmFile; m: string; name: (p: string) => string }) {
  const l = mine(f.wire, m).sort((a, b) => b.season.localeCompare(a.season)), rank = (x: WireSeason) => 1 + f.wire.filter((y) => y.season === x.season && y.par > x.par).length, n = (s: string) => f.wire.filter((y) => y.season === s).length;
  return (
    <>
      <p className="gm-lead">{reasonFor(f, m, 'wire', name).text}</p>
      {l.map((x) => (
        <article key={x.season} className="gmw">
          <h3>{x.season}<span className="muted small">{ordinal(rank(x))} of {n(x.season)} on the wire</span></h3>
          <p><b>{plural(x.adds, 'pickup')}</b> who started for {n0(x.started)} points. {x.empty === x.adds ? 'None of them ever started.' : x.empty ? `${x.empty} never started.` : ''}{x.best && <> Best: <PLinkName pid={x.best.pid} name={name(x.best.pid)} />, {n0(x.best.pts)} points{x.best.week ? `, added in Week ${x.best.week}` : ''}.</>}</p>
          {!!x.top.length && <details><summary>Better pickups that were there</summary><table className="tbl"><thead><tr><th>Week</th><th>Free agent</th><th className="num">Would have added, on paper</th><th className="num">Really</th></tr></thead><tbody>{x.top.map((t) => <tr key={`${t.week}${t.pid}`}><td>{t.week}</td><td><PLinkName pid={t.pid} name={name(t.pid)} /></td><td className="num">+{t.gain.toFixed(1)}</td><td className="num">{t.real >= 0 ? '+' : '−'}{Math.abs(t.real).toFixed(1)}</td></tr>)}</tbody></table></details>}
        </article>
      ))}
      <p className="small muted">“On paper” is how much one free agent would have raised the best lineup by Sleeper’s projections that week. GLDL uses waiver priority, not money, and Sleeper doesn’t keep losing claims, so a player someone else claimed first can’t be told apart from one nobody tried for.</p>
    </>
  );
}
/** Why a cut was judged the way it was, without repeating the numbers beside it. */
const cutWhy = (x: Exit, name: (p: string) => string) => {
  const bits: string[] = [];
  if (x.kind !== 'expansion') {
    if (/^Little value/.test(x.why)) bits.push('Little value then or since.');
    else if (/nobody was asking/.test(x.why)) bits.push('Nobody was asking for him yet.');
    if (x.kept && x.then - x.kept.then >= 350) bits.push(`${name(x.kept.pid)} (${n0(x.kept.then)}) stayed instead${x.kept.since >= x.since ? ', and has been worth more since' : ''}.`);
    if (/lost most of that value/.test(x.why)) bits.push('He has lost most of his value since.');
  }
  if (x.hurt) bits.push('He was hurt when he left.');
  if (x.next) bits.push(`${mShort(x.next.m)} had him next.`);
  return bits.join(' ');
};
const KIND: Record<Exit['kind'], string> = { cut: 'Cut', keeper: 'Cut before the draft', forced: 'Cut for the expansion', expansion: 'Taken in the supplemental draft', trade: 'Traded' };
function Cuts({ f, m, name }: { f: GmFile; m: string; name: (p: string) => string }) {
  const [fl, setFl] = useState<Fl>('all'), [n, setN] = useState(10), list = mine(f.exits, m).filter((x) => x.kind !== 'trade').sort((a, b) => b.since - a.since), shown = list.filter((x) => keepFl(x.call, fl)); if (!list.length) return <div className="card empty">No cuts that mattered yet.</div>;
  return (
    <>
      <p className="gm-lead">{reasonFor(f, m, 'keep', name).text}</p>
      <Chips v={fl} set={(x) => { setFl(x); setN(10); }} n={(k) => list.filter((x) => keepFl(x.call, k)).length} />
      <div>{shown.slice(0, n).map((x) => (
        <div key={x.id + x.pid} className="gmr"><div className="gmr-h"><span className="gmr-k">{x.season}</span><span className="gmr-n"><PLinkName pid={x.pid} name={name(x.pid)} /><small>{KIND[x.kind]}{x.kind === 'cut' && x.leg > 0 ? `, Week ${x.leg}` : ''}. Worth {n0(x.then)} that day, {n0(x.since)} since.</small><small>{cutWhy(x, name)}</small></span><VerdictTag v={x.call} /></div></div>
      ))}</div>
      {shown.length > n && <button type="button" className="capped-btn" onClick={() => setN(shown.length)}>Show all {shown.length}</button>}
      <p className="small muted">Sorted by what each has been worth since. Players who had little value then or later are left out.</p>
    </>
  );
}

// ---------- the rebuilt roster ----------
const VIEW: [keyof Pick<Rebuilt, 'real' | 'fair' | 'hind'>, string, string][] = [['real', 'Real', 'What he did'], ['fair', 'Realistic', 'Only what was known that day'], ['hind', 'Perfect', 'Knowing how everyone turned out']];
function RebuiltRoster({ m, name, pos }: { m: string; name: (p: string) => string; pos: (p: string) => string }) {
  const rb = useRebuilt(), r = rb.data?.teams.find((x) => x.m === m), [view, setView] = useState<'real' | 'fair' | 'hind'>('fair'), all = useAll(), moves = useMoves(all.data);
  const people = mPeople(m); if (!r) return rb.loading ? <Skeleton rows={5} /> : <div className="card empty">No rebuilt roster for this manager.</div>;
  const tot = (x: AltRoster) => x.value + x.capital, best = Math.max(tot(r.real), tot(r.fair), tot(r.hind)), V = r[view], realSet = new Set(r.real.players.map((p) => p.pid)), titles = (k: 'real' | 'fair' | 'hind') => r.years.filter((y) => y[k].title).length;
  const gap = tot(r.fair) - tot(r.real), pickLab = (a: string) => pickName(a, (() => { const p = parsePick(a as never), t = all.data?.seasons[0].teams.find((x) => x.rosterId === p.orig); return t && t.rosterId !== r.rid ? teamPeopleLabel(t.people) : undefined; })());
  const lab = (a: string) => (isPick(a as never) ? pickLab(a) : name(a.slice(7)));
  const say = (c: Change) => { const alt = c.alt.map(lab).join(', '), real = c.real.map(lab).join(', '); return c.kind === 'draft' ? <>Drafts <b>{alt}</b> at {c.label}{real ? <> instead of {real}</> : <> with a pick he really traded away</>}</> : c.kind === 'trade' ? <>Turns down a trade: keeps <b>{alt}</b>, never gets {real}</> : c.kind === 'add' ? <>Picks up <b>{alt}</b> instead of {real}</> : <>Keeps <b>{alt}</b> and cuts {real}</>; };
  return (
    <>
      <p className="gm-lead">{Math.abs(gap) < tot(r.real) * 0.05 ? `Going only by what was known each day would have left ${he(people) === 'they' ? 'them' : 'him'} with a roster worth about the same as ${his(people)} real one.` : gap > 0 ? `Going only by what was known each day would have built a roster worth ${Math.round((gap / tot(r.real)) * 100)}% more than ${his(people)} real one.` : `${cap(his(people))} real roster is worth ${Math.round((-gap / tot(r.fair)) * 100)}% more than going only by the market would have built.`} Perfect hindsight builds one worth {(tot(r.hind) / Math.max(1, tot(r.real))).toFixed(1)} times as much.</p>
      <div className="gm-rb">{VIEW.map(([k, l, how]) => <button key={k} type="button" className={view === k ? 'on' : ''} aria-pressed={view === k} onClick={() => setView(k)}><span>{l}</span><b>{n0(tot(r[k]))}</b><i><u style={{ width: `${(tot(r[k]) / best) * 100}%` }} /></i><small>{how}</small></button>)}</div>
      <div className="tbl-wrap card"><table className="tbl gm-cmp"><thead><tr><th>{r.now ? 'Today' : `End of ${r.to}`}</th>{VIEW.map(([k, l]) => <th key={k} className={`num ${view === k ? 'on' : ''}`}>{l}</th>)}</tr></thead><tbody>
        {([['Players’ value', (x: AltRoster) => n0(x.value)], ['Starting lineup’s value', (x) => n0(x.core)], ['Average age, best 15', (x) => x.age?.toFixed(1) ?? '—'], ['Quarterbacks', (x) => n0(x.pos.QB)], ['Running backs', (x) => n0(x.pos.RB)], ['Receivers', (x) => n0(x.pos.WR)], ['Tight ends', (x) => n0(x.pos.TE)], ['Future picks’ value', (x) => n0(x.capital)], ['First-round picks', (x) => String(x.picks.filter((a) => parsePick(a as never).round === 1).length)]] as [string, (x: AltRoster) => string][]).map(([l, g]) => <tr key={l}><td>{l}</td>{VIEW.map(([k]) => <td key={k} className={`num ${view === k ? 'on' : ''}`}>{g(r[k])}</td>)}</tr>)}
        <tr><td>Championships</td>{VIEW.map(([k]) => <td key={k} className={`num ${view === k ? 'on' : ''}`}>{titles(k)}</td>)}</tr>
      </tbody></table></div>
      <h3 className="gm-h">{VIEW.find((v) => v[0] === view)![1]} roster</h3>
      <ul className="gm-ros">{V.players.slice(0, 14).map((p) => <li key={p.pid} className={view !== 'real' && !realSet.has(p.pid) ? 'new' : ''}><span className={`pos ${pos(p.pid)}`}>{pos(p.pid)}</span><PLinkName pid={p.pid} name={name(p.pid)} /><b>{n0(p.v)}</b></li>)}</ul>
      {view !== 'real' && <p className="small muted">Highlighted players aren’t on the real roster.</p>}
      {view !== 'real' && !!r.changes[view].length && <><h3 className="gm-h">The choices that made the difference</h3><ol className="gm-chg">{r.changes[view].map((c, i) => <li key={c.id + i}><time>{onDay(c.ts)}</time><span>{say(c)}</span><b className={c.gain >= 0 ? 'up2' : 'dn2'}>{sg(c.gain)}</b></li>)}</ol><p className="small muted">The number is the difference in market value today.{r.voided[view] ? ` ${plural(r.voided[view], 'real trade')} couldn’t happen in this version, because he never had something that was in ${r.voided[view] === 1 ? 'it' : 'them'}.` : ''}</p></>}
      <h3 className="gm-h">Season by season</h3>
      <div className="tbl-wrap card"><table className="tbl gm-lt"><thead><tr><th>Season</th>{VIEW.map(([k, l]) => <th key={k}>{l}</th>)}</tr></thead><tbody>{[...r.years].reverse().map((y) => <tr key={y.season}><td><b>{y.season}</b></td>{VIEW.map(([k]) => <td key={k}>{fin(y[k])}<small className="muted">{Math.round(y[k].pts)} a week</small></td>)}</tr>)}</tbody></table></div>
      <p className="small muted"><SureTag s="if" /> All three use the lineup Sleeper’s projections pointed to each week, so the rosters are compared and not the lineup calls. That’s why “Real” can differ a little from the actual record.</p>
      <details className="emb-how"><summary>The rules it plays by</summary><ul className="small">
        <li>Drafts: at every pick he holds in that version, he takes the best player who was really still there.</li>
        <li>Trades: only the ones he really made. He can turn one down. If he no longer has a piece of it, it can’t happen, and neither can anything built on it. No trade is ever made up.</li>
        <li>Pickups: only when he really made one, and only a free agent nobody else claimed in the next two days.</li>
        <li>Roster spots: never more quarterbacks, backs, receivers and tight ends than he really held that day, which covers roster and keeper limits. No more than five quarterbacks.</li>
        <li>Realistic only changes a choice when another was clearly better on the market that day. Perfect uses what each player turned out to be worth.</li>
        <li>Every other team does what it really did. Kickers and defenses don’t change.</li>
      </ul></details>
      {!moves.data && null}
    </>
  );
}
export type { LineSeason };
export const useGmRow = (people: readonly string[]) => { const gm = useGm(); return useMemo(() => ({ f: gm.data ?? null, row: gm.data?.managers.find((x) => x.m === mKey(people)) ?? null }), [gm.data, people]); };
export { PLink };
export { useRegrets };
