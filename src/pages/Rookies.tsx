// Next season's rookie class in one place (4.4): the whole list to pick from, and a short strip of the same players
// that the stats, values and search pages can show or hide. Every name opens that rookie's profile. The facts are
// the looked-up ones in data/prospectFacts.ts; a blank means it hasn't been looked up, never a guess.
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { PROSPECTS_2027, PROSPECTS_AS_OF, PROSPECTS_CHECKED, PROSPECTS_SOURCES, type Prospect } from '../data/prospects2027';
import { PROSPECT_FACTS, PROSPECT_STATS_THROUGH } from '../data/prospectFacts';
import { draftSpot, prospectHref } from './Prospect';
import { rookieCurve } from '../lib/mockDraft';
import { useValues } from './valueData';
import { useLeague } from '../lib/context';
import { usePref } from '../lib/hooks';
import { posMatch } from '../lib/posFilter';
import { DataTable } from '../components/kit';
import { PlayerCell } from '../components/nav';

export const CLASS_YEAR = '2027';
/** "94 catches, 1,572 yards, 20 touchdowns in 14 games" → short enough for a table cell */
export const shortLine = (line: string) => line.replace(/ rushing touchdowns?/, ' TD').replace(/ touchdowns?/, ' TD').replace(/ interceptions?/, ' INT').replace(/ in (\d+) games?/, ' · $1 G').replace(/ catches/, ' rec').replace(/ carries/, ' car').replace(/ yards/g, ' yd');
export const seasonLine = (name: string) => PROSPECT_FACTS[name]?.stats?.[0] ?? null;
export function useRookieValues() {
  const V = useValues();
  return useMemo(() => rookieCurve(V.vals, PROSPECTS_2027.length + 40, V.curve?.curve), [V.vals, V.curve]);
}
export function findRookies(q: string, pos = 'All'): Prospect[] {
  const t = q.trim().toLowerCase();
  return PROSPECTS_2027.filter((p) => posMatch(pos, p.pos) && (!t || p.name.toLowerCase().includes(t) || p.school.toLowerCase().includes(t)));
}

/** The whole class: every rookie, with what has been looked up about him. */
export default function RookieClass() {
  const [pos, setPos] = usePref('rookies.pos', 'All'), [q, setQ] = useState('');
  const curve = useRookieValues(), { current } = useLeague(), n = current.data?.teams.length || 10;
  const rows = findRookies(q, pos);
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow">Players · next season</div><h1>{CLASS_YEAR} rookie class</h1><p className="muted intro">Every incoming rookie. Tap a name for his profile.</p></div></div>
      <div className="card pad" style={{ marginBottom: 10 }}>
        <div className="chips" role="radiogroup" aria-label="Position">{['All', 'QB', 'RB', 'WR', 'TE'].map((x) => <button key={x} role="radio" aria-checked={pos === x} className={`chip ${pos === x ? 'on' : ''}`} onClick={() => setPos(x)}>{x}</button>)}</div>
        <input type="search" placeholder="Find a rookie or a school" aria-label="Find a rookie" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: '100%', fontSize: 16, marginTop: 8 }} />
      </div>
      {rows.length === 0 ? <div className="card empty">No rookie matches that.</div> : (
        <DataTable rows={rows} rowKey={(p) => p.name} initial={{ key: 'rank', dir: 'asc' }} limit={30} cols={[
          { key: 'rank', label: '#', num: true, value: (p) => p.rank, render: (p) => <span className="rk">{p.rank}</span> },
          { key: 'name', label: 'Rookie', className: 'namecol', value: (p) => p.name, render: (p) => <PlayerCell pid="" to={prospectHref(p.name)} name={p.name} pos={p.pos} line={[p.school, PROSPECT_FACTS[p.name]?.classYear].filter(Boolean).join(', ')} /> },
          { key: 'line', label: `${seasonLine(rows[0].name)?.season ?? '2026'} season`, value: (p) => seasonLine(p.name)?.line ?? '', render: (p) => { const s = seasonLine(p.name); return s ? <span className="small">{shortLine(s.line)}</span> : <span className="muted small">not added yet</span>; } },
          { key: 'spot', label: 'GLDL pick', value: (p) => p.rank, render: (p) => draftSpot(p.rank, n), info: 'Where he goes if the league drafts straight down this list.' },
          { key: 'value', label: 'Value', num: true, value: (p) => curve.values[p.rank - 1] ?? null, render: (p) => (curve.basis === 'rank' ? '—' : `≈${Math.round(curve.values[p.rank - 1] ?? 0).toLocaleString()}`), hideMobile: true, info: 'An estimate: what the rookie at this spot in a class has been worth in GLDL. Not a rating of the player himself.' },
          { key: 'size', label: 'Size', value: (p) => PROSPECT_FACTS[p.name]?.height ?? '', render: (p) => { const f = PROSPECT_FACTS[p.name]; return [f?.height, f?.weight].filter(Boolean).join(', ') || '—'; }, hideMobile: true },
          { key: 'nfl', label: 'NFL draft range', value: (p) => PROSPECT_FACTS[p.name]?.nflRound ?? '', render: (p) => <span className="small">{PROSPECT_FACTS[p.name]?.nflRound?.replace(', as WalterFootball projects it', '') ?? '—'}</span>, hideMobile: true },
          { key: 'lists', label: 'Lists', num: true, value: (p) => p.lists, render: (p) => `${p.lists} of 4`, hideMobile: true, info: 'How many of the four public rankings include him.' },
        ]} />
      )}
      <p className="muted small">Order: the site’s consensus of {PROSPECTS_SOURCES}, as of {PROSPECTS_AS_OF}; checked {PROSPECTS_CHECKED} for players returning to college or transferring. Season lines run through {PROSPECT_STATS_THROUGH}; a profile reads newer numbers from ESPN when it can. NFL draft ranges are WalterFootball’s projections unless the profile says otherwise. <Link to="/draft?tab=mock">Mock draft ›</Link></p>
    </>
  );
}

/** A short list of next season's rookies for a player page, with a switch to hide it. The choice is remembered. */
export function ProspectStrip({ pos = 'All', q = '', max = 6 }: { pos?: string; q?: string; max?: number }) {
  const [show, setShow] = usePref('players.prospects', true), curve = useRookieValues();
  if (pos === 'K' || pos === 'DEF') return null;
  const list = findRookies(q, pos);
  if (!show) return <p className="rk-off small"><span className="muted">{CLASS_YEAR} rookies are hidden.</span> <button className="linkbtn" onClick={() => setShow(true)} aria-pressed={false}>Show them</button></p>;
  return (
    <section className="card rk-strip" aria-label={`${CLASS_YEAR} rookie class`}>
      <div className="rk-h"><h3>Next season’s rookies <span className="tag">{CLASS_YEAR} class</span></h3><button className="chip" onClick={() => setShow(false)} aria-pressed>Hide</button></div>
      {list.length === 0 ? <p className="muted small" style={{ margin: '0 12px 10px' }}>No {CLASS_YEAR} rookie matches.</p> : list.slice(0, max).map((p) => { const s = seasonLine(p.name); return (
        <Link key={p.name} to={prospectHref(p.name)} className="rk-row"><span className="rk">{p.rank}</span><span className={`pos ${p.pos}`}>{p.pos}</span><span className="rk-who"><b>{p.name}</b><small>{p.school}{s ? ` · ${shortLine(s.line)}` : ''}</small></span>{curve.basis !== 'rank' && <span className="rk-val">≈{Math.round(curve.values[p.rank - 1] ?? 0).toLocaleString()}</span>}</Link>
      ); })}
      <Link to="/players/rookies" className="rk-all">{list.length > max ? `All ${list.length} ›` : 'The whole class ›'}</Link>
    </section>
  );
}
