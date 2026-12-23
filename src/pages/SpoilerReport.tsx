import { liveParams } from '../lib/query';
// Spoiler report: wins by teams already mathematically eliminated, and what each one changed. Every game is
// replayed with only that result reversed (the winner keeps his score; the loser gets it plus 0.01).
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAll } from './exploreData';
import { personName, teamPeopleLabel, type Game, shortTeam } from '../lib/model';
import { ctxFor, eliminationWeeks, field, ifReversed, type Change } from '../lib/replay';
import { gameHref } from '../lib/gameLink';
import { usePageTab, useParamKey } from '../components/nav';
import { DataStatus } from '../components/ui';
import { Skeleton } from '../components/kit';
import { margin, vsScore } from '../lib/format';

interface Spoil { g: Game; season: string; week: number; winner: Game['a']; loser: Game['a']; elimAfter: number; changes: Change[]; spots: number; byes: number; regW: number }
const ord = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;

export default function SpoilerReport() {
  const all = useAll();
  const [sp, setSp] = useSearchParams();
  const [tab, bar] = usePageTab([{ key: 'upsets', label: 'Upsets' }, { key: 'manager', label: 'By manager' }, { key: 'seeds', label: 'Seed changes' }]);
  // on Close games & villains its own filters get its prefix; season and the manager (who) follow the whole page
  const K = useParamKey();
  const set = (k: string, v: string | null) => setSp((p) => { const n = liveParams(p); if (v == null) n.delete(K(k)); else n.set(K(k), v); return n; }, { replace: true });
  const list = useMemo(() => {
    if (!all.data) return null;
    const out: Spoil[] = [];
    for (const sd of all.data.seasons) {
      const regAll = all.data.games.filter((g) => g.season === sd.season && g.type === 'regular');
      if (!regAll.length || !regAll.every((g) => g.final)) continue;
      const ctx = ctxFor(sd, all.data.games), base = field(ctx), elim = eliminationWeeks(ctx, regAll);
      const regW = (sd.league.settings.playoff_week_start || 15) - 1;
      for (const g of ctx.reg) {
        if (g.winner === 'tie' || !g.winner) continue;
        const winner = g.winner === 'a' ? g.a : g.b, loser = g.winner === 'a' ? g.b : g.a;
        const e = elim.get(winner.key); if (e == null || e >= g.weeks[0]) continue;
        const rv = ifReversed(ctx, g, base);
        out.push({ g, season: sd.season, week: g.weeks[0], winner, loser, elimAfter: e, changes: rv.changes, spots: rv.spots, byes: rv.byes, regW });
      }
    }
    return out;
  }, [all.data]);
  if (!all.data || !list) return <><Head /><DataStatus states={[all]} /><Skeleton rows={4} h={60} /></>;
  const seasons = [...new Set(list.map((x) => x.season))].sort().reverse();
  const season = sp.get('season') ?? 'all', win = Number(sp.get(K('last')) ?? 3), team = sp.get('who') ?? '';
  const people = [...new Set(list.flatMap((x) => [...x.winner.people, ...x.loser.people]))].sort((a, b) => personName(a).localeCompare(personName(b)));
  const rows = list.filter((x) => (season === 'all' || x.season === season) && (win === 0 || x.week > x.regW - win) && (!team || x.winner.people.includes(team) || x.loser.people.includes(team) || x.changes.some((c) => all.data!.seasons.find((s) => s.season === x.season)?.teams.find((t) => t.key === c.key)?.people.includes(team))));
  const nm = (season: string, k: string, short = false) => (short ? shortTeam : teamPeopleLabel)(all.data!.seasons.find((s) => s.season === season)?.teams.find((t) => t.key === k)?.people ?? []);
  return (
    <>
      <Head />
      <DataStatus states={[all]} />
      {bar}
      <div className="pp-sel">
        <select aria-label="Seasons" value={season} onChange={(e) => set('season', e.target.value === 'all' ? null : e.target.value)}><option value="all">{seasons.length > 1 ? `${seasons[seasons.length - 1]}–${seasons[0]}` : 'All seasons'}</option>{seasons.map((s) => <option key={s} value={s}>{s}</option>)}</select>
        <select aria-label="Weeks" value={win} onChange={(e) => set('last', e.target.value === '3' ? null : e.target.value)}><option value={1}>Final week</option><option value={2}>Final 2 weeks</option><option value={3}>Final 3 weeks</option><option value={0}>Whole season</option></select>
        <select aria-label="Manager" value={team} onChange={(e) => set('who', e.target.value || null)}><option value="">All managers</option>{people.map((p) => <option key={p} value={p}>{personName(p)}</option>)}</select>
      </div>
      {tab === 'upsets' && <Upsets rows={rows} nm={nm} raw={all.data.raw} />}
      {tab === 'manager' && <ByManager rows={rows} people={people} nm={nm} />}
      {tab === 'seeds' && <Seeds rows={rows.filter((x) => x.changes.length)} nm={nm} raw={all.data.raw} />}
      <p className="small muted">Only finished regular seasons. A team counts as eliminated only when every remaining result was checked (16 or fewer games left), so earlier weeks may not show up. Only the one result is reversed in each replay; everything else stays as played.</p>
    </>
  );
}

function Head() { return <div className="pagehead"><div><div className="eyebrow"><Link to="/hall">League history</Link></div><h1>Spoiler report</h1></div></div>; }
type Nm = (season: string, k: string, short?: boolean) => string;

function Upsets({ rows, nm, raw }: { rows: Spoil[]; nm: Nm; raw: Record<string, { raw: Record<number, import('../lib/sleeper').SMatchup[]> }> }) {
  const [by, setBy] = useState<'spots' | 'byes' | 'margin'>('spots');
  const [open, setOpen] = useState<string | null>(null);
  const sorted = [...rows].sort((a, b) => (by === 'spots' ? b.spots - a.spots || b.byes - a.byes : by === 'byes' ? b.byes - a.byes || b.spots - a.spots : (a.winner.points - a.loser.points) - (b.winner.points - b.loser.points)));
  return (
    <>
      <h2 className="ww-h">Out of contention, still deciding it</h2>
      <p className="small">Wins by teams already eliminated before kickoff.</p>
      <div className="lk-cards"><div><b>{rows.length}</b><span>wins</span></div><div><b>{rows.reduce((t, x) => t + x.spots, 0) / 2}</b><span>playoff spots changed</span></div><div><b>{rows.reduce((t, x) => t + x.byes, 0) / 2}</b><span>byes changed</span></div></div>
      <div className="sob-h"><h2 className="ww-h">Biggest impact</h2><select aria-label="Sort" value={by} onChange={(e) => setBy(e.target.value as 'spots')}><option value="spots">Playoff spots</option><option value="byes">Byes</option><option value="margin">Closest games</option></select></div>
      {!sorted.length ? <div className="card empty">No spoiler wins for these filters.</div> : <div className="sob-mgr">{sorted.map((x, i) => { const k = x.g.id; const isOpen = (open ?? (i === 0 ? k : '')) === k; return (
        <div key={k} className={`card ${isOpen ? 'open' : ''}`}>
          <button className="sob-mh" onClick={() => setOpen(isOpen ? '' : k)} aria-expanded={isOpen}><b>{x.season} · Week {x.week}</b><span className="small">{x.spots ? 'Playoff spot changed' : x.byes ? 'Bye changed' : x.changes.length ? 'Seeds changed' : 'No change'}</span><em>{isOpen ? '▲' : '▼'}</em></button>
          {isOpen && <SpoilCard x={x} nm={nm} raw={raw} />}
        </div>); })}</div>}
    </>
  );
}

function SpoilCard({ x, nm, raw }: { x: Spoil; nm: Nm; raw: Record<string, { raw: Record<number, import('../lib/sleeper').SMatchup[]> }> }) {
  const w = teamPeopleLabel(x.winner.people), l = teamPeopleLabel(x.loser.people);
  const f = (s: string) => (s === w ? shortTeam(x.winner.people) : s === l ? shortTeam(x.loser.people) : s);
  const gained = x.changes.find((c) => c.inBefore && !c.inAfter), lostBye = x.changes.find((c) => c.byeBefore && !c.byeAfter);
  return (
    <div className="sob-mb">
      <div className="sc-tbl"><span className="hd">Team</span><span className="hd" /><span className="hd">Score</span>
        <span className="sc-r"><b>{w}</b><span /><b className="win">{vsScore(x.winner.points, x.loser.points)}</b></span>
        <span className="sc-r"><b>{l}</b><span /><b>{vsScore(x.loser.points, x.winner.points)}</b></span>
      </div>
      <p className="sob-say need">{f(w)} was eliminated after Week {x.elimAfter}.</p>
      {x.changes.length > 0 ? <>
        <h4>If {f(l)} had won</h4>
        <div className="sc-tbl"><span className="hd">Team</span><span className="hd">Actual</span><span className="hd">With a win</span>
          {x.changes.map((c) => <span key={c.key} className="sc-r"><b>{nm(x.season, c.key)}</b><span>{ord(c.before)}{c.div ? ` (Div ${c.div})` : ''}</span><b>{ord(c.after)}{c.inAfter !== c.inBefore ? (c.inAfter ? ' · in' : ' · out') : c.byeAfter !== c.byeBefore ? (c.byeAfter ? ' · bye' : ' · no bye') : ''}</b></span>)}
        </div>
        {gained && <p className="sob-say">{f(w)}’s {margin(x.winner.points - x.loser.points)}-point win put {nm(x.season, gained.key, true)} in the playoffs.</p>}
        {!gained && lostBye && <p className="sob-say">{f(w)}’s win gave {nm(x.season, lostBye.key, true)} the bye.</p>}
      </> : <p className="small">Reversing it wouldn’t have changed any seed.</p>}
      <div className="sob-h"><Link to={gameHref(x.g, raw[x.season]?.raw)}>View box score ›</Link><Link to={`/league?tab=picture&pic-tab=stand&season=${x.season}`}>See tiebreakers ›</Link></div>
    </div>
  );
}

function ByManager({ rows, people, nm }: { rows: Spoil[]; people: string[]; nm: Nm }) {
  const by = people.map((p) => { const mine = rows.filter((x) => x.winner.people.includes(p)); const victims = new Map<string, number>(); for (const x of mine) for (const c of x.changes) if ((c.inBefore && !c.inAfter) || (c.byeBefore && !c.byeAfter)) { /* helped */ } else if ((!c.inBefore && c.inAfter) || (!c.byeBefore && c.byeAfter)) { const n = nm(x.season, c.key, true); victims.set(n, (victims.get(n) ?? 0) + 1); } return { p, wins: mine.length, spots: mine.reduce((t, x) => t + x.spots / 2, 0), byes: mine.reduce((t, x) => t + x.byes / 2, 0), victims }; }).filter((x) => x.wins).sort((a, b) => b.spots - a.spots || b.byes - a.byes || b.wins - a.wins);
  return (
    <>
      <h2 className="ww-h">The spoilers</h2>
      {!by.length ? <div className="card empty">No spoiler wins for these filters.</div> :
        <div className="card nm-lgl">{by.map((x) => <div key={x.p} className="nm-lg"><span><b>{personName(x.p)}</b><small>{x.victims.size ? `Cost: ${[...x.victims].map(([n, c]) => `${n}${c > 1 ? ` ×${c}` : ''}`).join(', ')}` : 'No spots or byes changed'}</small></span><span className="small">{x.spots} spot{x.spots === 1 ? '' : 's'} · {x.byes} bye{x.byes === 1 ? '' : 's'}</span><em>{x.wins}</em></div>)}</div>}
      <p className="small muted">“Cost” names the teams that would have gotten a playoff spot or bye if the spoiler had lost.</p>
    </>
  );
}

function Seeds({ rows, nm, raw }: { rows: Spoil[]; nm: Nm; raw: Record<string, { raw: Record<number, import('../lib/sleeper').SMatchup[]> }> }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <>
      <h2 className="ww-h">Every seed a spoiler moved</h2>
      {!rows.length ? <div className="card empty">No spoiler win changed a seed for these filters.</div> : <div className="sob-mgr">{rows.map((x) => (
        <div key={x.g.id} className={`card ${open === x.g.id ? 'open' : ''}`}>
          <button className="sob-mh" onClick={() => setOpen(open === x.g.id ? null : x.g.id)}><span><b>{x.season} · Week {x.week}</b><small>{shortTeam(x.winner.people)} over {shortTeam(x.loser.people)}</small></span><span className="small">{x.changes.length} seed{x.changes.length === 1 ? '' : 's'}</span><em>{open === x.g.id ? '▲' : '▼'}</em></button>
          {open === x.g.id && <SpoilCard x={x} nm={nm} raw={raw} />}
        </div>))}</div>}
    </>
  );
}
