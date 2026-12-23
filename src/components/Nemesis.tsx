// League nemeses on screen: a manager's worst enemies among NFL players, the warning before a game, and the managers a
// player has tormented. Every number opens the games behind it.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { usePlayers } from '../pages/exploreData';
import { playerName, playerPositions } from '../lib/allData';
import { mPeople, mShort, useNemeses } from '../lib/gmData';
import { isNemesis, ROLE, type Nemesis, type Role } from '../lib/nemesis';
import { Skeleton } from './kit';
import { DataNote } from './Calls';
import { plural, rate } from '../lib/format';
import { him, isDefId, pw, verb } from '../lib/pronoun';

const f1 = rate;
const PART = ['Beats his normal', 'Losses he decided', 'Playoffs', 'Consistency', 'How often'], MAX = [30, 25, 25, 10, 10];
const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);

/** What he has done to this manager, in a sentence. `you` speaks to the reader. */
export function nemesisLine(x: Nemesis, m: string, you?: boolean): string {
  const W = pw(x.pid), who = you ? 'you' : mShort(m), p = mPeople(m), bits: string[] = [];
  if (x.outs) bits.push(`knocked ${you ? 'you' : him(p)} out of the playoffs ${times(x.outs)}`);
  if (x.finals) bits.push(`beaten ${you ? 'you' : him(p)} in a final`);
  if (!x.outs && x.decided) bits.push(`decided ${plural(x.decided, 'loss')} ${W.self}`);
  return `Averages ${f1(x.avg)} points against ${who} in ${plural(x.n, 'meeting')}${x.norm != null ? `, ${Math.abs(x.over) < 0.5 ? 'right at' : `${f1(Math.abs(x.over))} ${x.over > 0 ? 'above' : 'below'}`} ${W.his} normal` : ''}. ${you ? 'You are' : `${who} ${verb(p, 'is', 'are')}`} ${x.w}\u2060–\u2060${x.l} in those games.${bits.length ? ` ${W.He} has ${bits.join(' and ')}.` : ''}`;
}
/** Each meeting: his points as a bar, his normal as a tick, losses in color. Tap one for the game. */
export function Meets({ x }: { x: Nemesis }) {
  const max = Math.max(10, ...x.meets.map((y) => Math.max(y.pts, y.norm ?? 0)));
  return (
    <div className="mt-wrap"><div className="mt" style={{ ['--n' as string]: x.meets.length }}>{x.meets.map((y, i) => <Link key={i} to={y.to} className={y.won === false ? 'l' : ''} title={`${y.season} ${y.label}: ${y.pts} points for ${mShort(y.by)}${y.norm != null ? `, normally ${y.norm}` : ''}. ${y.won == null ? 'A tie' : y.won ? `Won by ${y.margin}` : `Lost by ${y.margin}`}.`}><em>{Math.round(y.pts)}</em><i style={{ height: `${Math.max(0, (y.pts / max) * 100)}%` }} />{y.norm != null && <u style={{ bottom: `${(y.norm / max) * 100}%` }} />}<span>{y.season.slice(2)}<small>{y.type === 'playoff' ? 'PO' : y.week}</small></span></Link>)}</div>
      <p className="mt-key"><span><i className="l" />Loss</span><span><i />Win</span><span><u />{pw(x.pid).His} normal that season</span></p></div>
  );
}
function Card({ x, m, name, open, toggle }: { x: Nemesis; m: string; name: string; open: boolean; toggle: () => void }) {
  const W = pw(x.pid);
  return (
    <article className="card rg">
      <button type="button" className="rg-h" aria-expanded={open} onClick={toggle}><b className="rg-s">{x.score}</b><span className="rg-n"><b>{name}</b><small>{plural(x.n, 'meeting')}, {f1(x.avg)} a game{x.norm != null ? `, normally ${f1(x.norm)}` : ''}</small></span><span className="nem-r">{x.w}–{x.l}</span></button>
      {open && <div className="rg-b">
        <p className="rg-t" style={{ margin: '10px 0' }}>{nemesisLine(x, m)}</p>
        <Meets x={x} />
        <ul className="gm-pts">
          {x.decided > 0 && <li>{plural(x.decided, 'loss')} came by less than {W.he} scored above {W.his} normal: with an ordinary day, {mShort(m)} {verb(mPeople(m), 'wins', 'win')} {x.decided === 1 ? 'it' : 'them'}.</li>}
          {x.po > 0 && <li>{f1(x.poPts)} points in {plural(x.po, 'playoff week')} against {him(mPeople(m))}.</li>}
          {x.beat.length > 1 && <li>Has beaten {him(mPeople(m))} for {x.beat.map(mShort).join(', ')}.</li>}
          {x.since && <li>Used to be {mShort(m)}’s. Since leaving: {f1(x.since.pts)} points in {plural(x.since.n, 'meeting')}, {plural(x.since.l, 'loss')}.</li>}
        </ul>
        <div className="rg-p">{PART.map((p, i) => <div key={p}><span>{isDefId(x.pid) ? p.replace('his', 'its').replace(' he ', ' it ') : p}</span><i><u style={{ width: `${(x.parts[i] / MAX[i]) * 100}%` }} /></i><b>{x.parts[i]}<small> of {MAX[i]}</small></b></div>)}</div>
        <p className="small"><Link to={`/explore/player/${x.pid}?tab=rivals`}>{name} against every manager ›</Link></p>
      </div>}
    </article>
  );
}

/** Close games & villains · nemeses: one manager's list, with the title each one holds. */
export function NemesisBoard({ m }: { m: string }) {
  const q = useNemeses(), players = usePlayers(), name = (p: string) => playerName(players.data, p), [open, setOpen] = useState<string | null>(null), [n, setN] = useState(6), T = q.data?.teams.find((t) => t.m === m);
  if (!T) return q.loading ? <Skeleton rows={4} /> : null; const top = T.list[0]; if (!top) return <div className="card empty">Not enough games yet.</div>;
  const roles = (Object.keys(ROLE) as Role[]).filter((r) => T.roles[r]);
  return (
    <>
      <div className="nem-top"><span>{mShort(m)}’s nemesis</span><h3><Link to={`/explore/player/${top.pid}`}>{name(top.pid)}</Link></h3><p>{nemesisLine(top, m)}</p></div>
      <Meets x={top} />
      {!!roles.length && <dl className="nem-roles">{roles.map((r) => { const x = T.list.find((y) => y.pid === T.roles[r])!; return <div key={r}><dt>{ROLE[r].name}</dt><dd><button type="button" className="linkish" onClick={() => { setOpen(x.pid); setN(Math.max(n, T.list.indexOf(x) + 1)); requestAnimationFrame(() => document.getElementById(`nem-${x.pid}`)?.scrollIntoView({ block: 'center' })); }}>{name(x.pid)}</button><small>{ROLE[r].what.replace(/\byours\b/g, `${mShort(m)}’s`).replace(/\byou\b/g, him(mPeople(m)))}</small></dd></div>; })}</dl>}
      <h3 className="gm-h">By nemesis score</h3>
      {T.list.slice(0, n).map((x) => <div key={x.pid} id={`nem-${x.pid}`}><Card x={x} m={m} name={name(x.pid)} open={open === x.pid} toggle={() => setOpen(open === x.pid ? null : x.pid)} /></div>)}
      {T.list.length > n && <button type="button" className="capped-btn" onClick={() => setN(T.list.length)}>Show all {T.list.length}</button>}
      <details className="emb-how"><summary>How the score works</summary><p className="small">Only points in an opposing starting lineup count. “Normal” is what he averaged in his other NFL games that season under GLDL scoring, so a star isn’t a nemesis just for being a star. Beating his normal is worth up to 30, losses he decided up to 25, playoffs up to 25, how often he beats his normal up to 10, and how often they’ve met up to 10. Fewer than five meetings count for less.</p></details>
      <DataNote>Through Week {q.data!.week.week} of {q.data!.week.season}. The lists of most points against each manager are below.</DataNote>
    </>
  );
}

/** Before a game: opposing players with real history against each side. */
export function NemesisAlerts({ a, b, players: only, mine }: { a: { m: string; pids: string[] }; b: { m: string; pids: string[] }; players?: Record<string, import('../lib/sleeper').SPlayer>; /** the viewer's own key, to say "you" */ mine?: string | null }) {
  const q = useNemeses(), P = usePlayers(), name = (p: string) => playerName(only ?? P.data, p);
  const rows = [[a, b], [b, a]].flatMap(([me, opp]) => (q.data?.teams.find((t) => t.m === me.m)?.list ?? []).filter((x) => opp.pids.includes(x.pid) && isNemesis(x)).map((x) => ({ x, m: me.m }))).sort((u, v) => Number(v.m === mine) - Number(u.m === mine) || v.x.score - u.x.score).slice(0, 4);
  if (!rows.length) return null;
  return (
    <section className="nem-al"><h3>Nemesis alert</h3>{rows.map(({ x, m }) => <div key={x.pid + m}><b className="rg-s">{x.score}</b><p><Link to={`/explore/heartbreak?tab=nem-against&who=${mPeople(m)[0]}`}><b>{name(x.pid)}</b></Link> <span className="muted small">{playerPositions(only ?? P.data, x.pid)[0] ?? ''}</span><br />{nemesisLine(x, m, m === mine)}</p></div>)}</section>
  );
}

/** A player's page: every manager he has made suffer. */
export function WhoHeHurts({ pid }: { pid: string }) {
  const q = useNemeses(), [open, setOpen] = useState<string | null>(null), l = (q.data?.teams ?? []).flatMap((t) => { const x = t.list.find((y) => y.pid === pid); return x && x.score >= 20 ? [{ t, x }] : []; }).sort((a, b) => b.x.score - a.x.score), roles = (q.data?.teams ?? []).flatMap((t) => (Object.entries(t.roles) as [Role, string][]).filter(([, p]) => p === pid).map(([r]) => ({ r, m: t.m })));
  if (!l.length) return null;
  return (
    <>
      {!!roles.length && <p>{roles.map(({ r, m }) => `${mShort(m)}’s ${ROLE[r].name.replace('The ', '')}`).join(', ')}.</p>}
      {l.map(({ t, x }) => <Card key={t.m} x={x} m={t.m} name={`Against ${mShort(t.m)}`} open={open === t.m} toggle={() => setOpen(open === t.m ? null : t.m)} />)}
    </>
  );
}
/** One line and a link, for a team page. */
export function TeamNemesis({ m }: { m: string }) {
  const q = useNemeses(), P = usePlayers(), T = q.data?.teams.find((t) => t.m === m), x = T?.list[0]; if (!x) return null;
  return <Link className="card pad lookb" to={`/explore/heartbreak?tab=nem-against&who=${mPeople(m)[0]}`}><span>Nemesis</span><b>{playerName(P.data, x.pid)}</b><p>{nemesisLine(x, m)}</p></Link>;
}
