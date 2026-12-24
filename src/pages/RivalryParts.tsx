// Rivalry center summary for the head-to-head page: series score with a split bar, tale of the tape,
// last five meetings with the current streak, season-by-season wins and the closest finish.
import { Link } from 'react-router-dom';
import type { PersonId } from '../data/league';
import { personName, type Game, shortLabel } from '../lib/model';
import { margin, vsScore, whole, plural } from '../lib/format';
import { TeamBadge, teamColor, teamInk } from '../components/kit';
import { gameHref, gameWhen, isSeries, weekly } from '../lib/games';

export interface Meet { g: Game; pa: number; pb: number; d: number; post: boolean }
export function meetings(a: PersonId, games: Game[]): Meet[] {
  return games.filter((g) => g.final).map((g) => { const A = g.a.people.includes(a) ? g.a : g.b, B = A === g.a ? g.b : g.a; return { g, pa: A.points, pb: B.points, d: A.points - B.points, post: g.type !== 'regular' }; });
}
const first = (p: PersonId) => shortLabel(personName(p));
const words = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const link = (g: Game) => gameHref(g);

/** Current streak from the latest game backwards. */
export function streak(ms: Meet[]): { who: 'a' | 'b' | null; n: number } {
  let who: 'a' | 'b' | null = null, n = 0;
  for (const m of [...ms].reverse()) { const w = m.d > 0 ? 'a' : m.d < 0 ? 'b' : null; if (!w) break; if (who && w !== who) break; who = w; n++; }
  return { who, n };
}

export function RivalrySummary({ a, b, ms, onSeason }: { a: PersonId; b: PersonId; ms: Meet[]; onSeason: (s: string) => void }) {
  if (!ms.length) return <div className="card empty">No finished games between these two with these filters.</div>;
  const wa = ms.filter((m) => m.d > 0).length, wb = ms.filter((m) => m.d < 0).length, t = ms.length - wa - wb;
  const st = streak(ms);
  // scores by single week; margins from games one week decided (2022–2025 playoff rounds were two-week totals)
  const wks = meetings(a, weekly(ms.map((m) => m.g))), one = ms.some((m) => !isSeries(m.g)) ? ms.filter((m) => !isSeries(m.g)) : ms;
  const avg = (k: 'pa' | 'pb') => wks.reduce((s, m) => s + m[k], 0) / wks.length;
  const best = (k: 'pa' | 'pb') => Math.max(...wks.map((m) => m[k]));
  const pw = (side: 1 | -1) => ms.filter((m) => m.post && Math.sign(m.d) === side).length;
  const closest = [...one].sort((x, y) => Math.abs(x.d) - Math.abs(y.d))[0];
  const seasons = [...new Set(ms.map((m) => m.g.season))].sort().reverse();
  const tape: [string, string, string, number][] = [
    ['Avg. points', whole(avg('pa')), whole(avg('pb')), Math.sign(avg('pa') - avg('pb'))],
    ['Playoff wins', String(pw(1)), String(pw(-1)), Math.sign(pw(1) - pw(-1))],
    ['Best score', whole(best('pa')), whole(best('pb')), Math.sign(best('pa') - best('pb'))],
    ['Biggest win', one.some((m) => m.d > 0) ? margin(Math.max(...one.map((m) => m.d))) : '—', one.some((m) => m.d < 0) ? margin(Math.max(...one.map((m) => -m.d))) : '—', 0],
  ];
  const last5 = ms.slice(-5);
  const lead = wa > wb ? `${first(a)} leads the series` : wb > wa ? `${first(b)} leads the series` : 'The series is tied';
  const cl = link(closest.g);
  return (
    <div className="rc">
      <div className="rc-vs"><div><TeamBadge people={[a]} size="lg" /><b>{personName(a)}</b></div><span>VS</span><div><TeamBadge people={[b]} size="lg" /><b>{personName(b)}</b></div></div>
      <div className="rc-score"><b>{wa} – {wb}</b>{t > 0 && <small> ({t} tie{t > 1 ? 's' : ''})</small>}<span>{lead}</span></div>
      <div className="rc-bar" role="img" aria-label={`${first(a)} ${plural(wa, 'win')}, ${first(b)} ${plural(wb, 'win')}`}><i style={{ flex: wa || 0.0001, background: teamColor([a]), color: teamInk([a]) }}><em>{wa}</em></i><i style={{ flex: wb || 0.0001, background: teamColor([b]), color: teamInk([b]) }}><em>{wb}</em></i></div>
      <h2 className="ww-h">Tale of the tape</h2>
      <div className="card rc-tape">{tape.map(([k, x, y, s]) => <div key={k}><b className={s > 0 ? 'hi' : ''}>{x}</b><span>{k}</span><b className={s < 0 ? 'hi' : ''}>{y}</b></div>)}</div>
      <h2 className="ww-h">Last {last5.length === 1 ? 'meeting' : `${words[last5.length]} meetings`}</h2>
      <div className="rc-last">{last5.map((m) => { const l = link(m.g); const w = m.d > 0 ? a : m.d < 0 ? b : null; const inner = <><b>{w ? initials(w) : 'TIE'}</b><small>{m.g.season}<br />W{m.g.weeks.join('–')}</small></>; const paint = w ? { background: teamColor([w]), color: teamInk([w]) } : undefined; return l ? <Link key={m.g.id} to={l} className="rc-chip" style={paint}>{inner}</Link> : <span key={m.g.id} className="rc-chip" style={paint}>{inner}</span>; })}</div>
      {st.n > 1 && <p className="center small">{first(st.who === 'a' ? a : b)} has won {st.n <= 10 ? words[st.n] : st.n} straight.</p>}
      {st.n === 1 && <p className="center small">{first(st.who === 'a' ? a : b)} won the last meeting.</p>}
      <h2 className="ww-h">Season history</h2>
      <div className="card rc-seasons">
        <div className="rc-srow head"><span>Season</span><span>{first(a)} wins</span><span>{first(b)} wins</span><span /></div>
        {seasons.map((s) => { const x = ms.filter((m) => m.g.season === s); return <button key={s} className="rc-srow" onClick={() => onSeason(s)}><span>{s}</span><span>{x.filter((m) => m.d > 0).length}</span><span>{x.filter((m) => m.d < 0).length}</span><span>›</span></button>; })}
      </div>
      <h2 className="ww-h">Closest finish</h2>
      <div className="card rc-close">
        <div className="muted small">{closest.g.season} · {gameWhen(closest.g)}{isSeries(closest.g) ? ' (two-week total)' : ''}</div>
        <div className="lk-score"><span>{personName(a)}</span><b>{vsScore(closest.pa, closest.pb)}</b></div>
        <div className="lk-score"><span>{personName(b)}</span><b>{vsScore(closest.pb, closest.pa)}</b></div>
        <div className="rc-margin"><span>{margin(Math.abs(closest.d))} pts</span>{cl && <Link to={cl}>View box score ›</Link>}</div>
      </div>
    </div>
  );
}
function initials(p: PersonId) { return personName(p).split(/\s+/).map((x) => x[0]).join('').slice(0, 2).toUpperCase(); }
