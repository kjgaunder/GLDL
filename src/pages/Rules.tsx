import { Fragment, lazy, Suspense, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { PREFACE, rulebookByVersion, type Block, type Rule } from '../data/rulebook';
import { asset } from '../components/ui';
import { RuleVisual } from './RuleVisuals';
import { KEYWORDS, PLAIN, QUICK } from '../data/ruleGuide';
import { Embedded, usePageTab } from '../components/nav';
import { Skeleton } from '../components/kit';
// the scoring sandbox (fourth round of combining): test a scoring rule change on past games, next to the rules
const ScoringSandbox = lazy(() => import('./ScoringSandbox'));

function hl(text: string, q: string): ReactNode {
  if (!q) return text;
  const i = text.toLowerCase().indexOf(q.toLowerCase());
  if (i < 0) return text;
  return <>{text.slice(0, i)}<mark>{text.slice(i, i + q.length)}</mark>{hl(text.slice(i + q.length), q)}</>;
}
const ruleText = (r: Rule) => [r.id, r.title, ...r.blocks.flatMap((b) => (b.t === 'p' ? [b.text] : b.t === 'list' ? b.items : [...b.head, ...b.rows.flat()]))].join(' ');

/** Rule references inside text become links. */
function linkify(text: string, q: string, v = ''): ReactNode {
  const parts = text.split(/(\b[A-I][1-4](?:–[1-4])?\b)/g);
  return parts.map((p, i) => (/^[A-I][1-4]/.test(p) && i % 2 ? <Link key={i} to={`/rules/${p.slice(0, 2)}${v}`}>{p}</Link> : <Fragment key={i}>{hl(p, q)}</Fragment>));
}

export function BlockView({ b, q = '', v = '' }: { b: Block; q?: string; v?: string }) {
  if (b.t === 'p') return <p>{linkify(b.text, q, v)}</p>;
  if (b.t === 'list') return <ol style={{ paddingLeft: 20, margin: '8px 0' }}>{b.items.map((x, i) => <li key={i} style={{ margin: '4px 0' }}>{linkify(x, q, v)}</li>)}</ol>;
  return (
    <div className="tbl-wrap"><table className="tbl">
      <thead><tr>{b.head.map((h, i) => <th key={i} className={b.num?.includes(i) ? 'num' : ''}>{h}</th>)}</tr></thead>
      <tbody>{b.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className={b.num?.includes(j) ? 'num' : j === 0 ? 'mgr' : ''}>{hl(c, q)}</td>)}</tr>)}</tbody>
    </table></div>
  );
}

export default function Rules() {
  const { id } = useParams();
  const [q, setQ] = useState('');
  const [allQ, setAllQ] = useState(false);
  const [sp, setSp] = useSearchParams();
  const ver = sp.get('v') === '2026' ? '2026' : sp.get('v') === '2024' ? '2024' : '2027';
  const rb = rulebookByVersion(ver);
  const vq = ver === '2027' ? '' : `?v=${ver}`;
  const target = id?.toUpperCase();
  const [open, setOpen] = useState<Set<string>>(() => new Set(target ? [target] : []));
  useEffect(() => {
    if (!target) return;
    setOpen((s) => new Set([...s, target]));
    const t = setTimeout(() => document.getElementById(`rule-${target}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 50);
    return () => clearTimeout(t);
  }, [target]);
  const matches = useMemo(() => {
    if (q.trim().length < 2) return null;
    const ql = q.trim().toLowerCase();
    return new Set(rb.sections.flatMap((s) => s.rules).filter((r) => (ruleText(r) + ' ' + (ver === '2027' ? `${KEYWORDS[r.id] ?? ''} ${PLAIN[r.id] ?? ''}` : '')).toLowerCase().includes(ql)).map((r) => r.id));
  }, [q, rb, ver]);
  const qq = q.trim().length >= 2 ? q.trim() : '';
  const [tab, tabBar] = usePageTab([{ key: 'book', label: 'Rulebook' }, { key: 'sandbox', label: 'Scoring sandbox' }]);
  if (tab === 'sandbox' && !id) return (
    <>
      <div className="pagehead"><div><div className="eyebrow">League office</div><h1>Rules</h1></div></div>
      {tabBar}
      <p className="muted small" style={{ margin: '0 0 8px' }}>Change one scoring rule and see which past games and standings would change. A preview only: official scores never change.</p>
      <Embedded name="sbx" tabs><Suspense fallback={<Skeleton rows={6} />}><ScoringSandbox /></Suspense></Embedded>
    </>
  );

  return (
    <>
      <div className="pagehead">
        <div><div className="eyebrow">Rules and guidelines · {rb.version} · effective {rb.firstSeason} season</div><h1>Rulebook</h1></div>
        <div className="chips" role="tablist" aria-label="Rulebook version">
          <button role="tab" aria-selected={ver === '2027'} className={`chip ${ver === '2027' ? 'on' : ''}`} onClick={() => setSp({}, { replace: true })}>Current (2027–28)</button>
          <button role="tab" aria-selected={ver === '2026'} className={`chip ${ver === '2026' ? 'on' : ''}`} onClick={() => setSp({ v: '2026' }, { replace: true })}>2026–27 archive</button>
          <button role="tab" aria-selected={ver === '2024'} className={`chip ${ver === '2024' ? 'on' : ''}`} onClick={() => setSp({ v: '2024' }, { replace: true })}>2024 archive</button>
        </div>
      </div>
      {!id && tabBar}
      {ver === '2026' && (
        <details className="notice" style={{ marginBottom: 12 }}>
          <summary style={{ cursor: 'pointer' }}><b>Archived: 2026–27 Pre-Draft Edition.</b> The league follows the current rulebook, 2026 included. This edition is kept for reference and supplies the 2026 calendar dates. Where it differs from the current rules ›</summary>
          <ul style={{ margin: '8px 0 0', paddingLeft: 18, fontSize: 14 }}>
            {DIFFS_2026.map(([a, b], i) => <li key={i} style={{ margin: '4px 0' }}><b>This edition:</b> {a} <b>Current:</b> {b}</li>)}
          </ul>
        </details>
      )}
      {ver === '2024' && <div className="notice" style={{ marginBottom: 12 }}><b>Archived: 2024 Official Playing Rules</b> (eight-team league). Shown for history. Its standings order (Record › Points For › Points Against) is used for calculations on the eight-team seasons. Personal contact details from the original are left out.</div>}
      <div className="grid g2">
        <div>
          <label className="sr-only" htmlFor="rq">Search the rulebook</label>
          <input id="rq" className="rulesearch" type="search" placeholder="Search rules: trade deadline, IR, tiebreaker, C4…" value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="sec-jump" aria-label="Jump to a section">{rb.sections.map((s) => <a key={s.letter} href={`#sec-${s.letter}`} onClick={(e) => { e.preventDefault(); document.getElementById(`sec-${s.letter}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }} title={s.title}><b>{s.letter}</b><span>{s.title.split(/[,&]/)[0].trim()}</span></a>)}</div>
          {ver === '2027' && !matches && !target && (
            <section>
              <div className="sechead"><h2>Quick answers</h2><span className="eyebrow">Tap for the full rule</span></div>
              <div className={`qa-grid ${allQ ? '' : 'collapsed'}`}>{QUICK.map((x) => (
                <Link key={x.q} to={`/rules/${x.rule}`} className="card qa-card"><span className="qa-ic" aria-hidden="true">{x.icon}</span><b>{x.q}</b><span className="small">{x.a}</span><span className="mono small qa-id">{x.rule} ›</span></Link>
              ))}</div>
              {!allQ && <button className="chip qa-more" onClick={() => setAllQ(true)}>Show all {QUICK.length} quick answers</button>}
            </section>
          )}
          {matches && <div className="status" style={{ marginTop: 6 }} aria-live="polite">{matches.size} rule{matches.size === 1 ? '' : 's'} match “{q.trim()}”</div>}
          {rb.sections.map((s) => {
            const rules = s.rules.filter((r) => !matches || matches.has(r.id));
            if (!rules.length) return null;
            return (
              <section className="rsec" key={s.letter} id={`sec-${s.letter}`}>
                <h2><span className="L">{s.letter}</span>{s.title}</h2>
                {rules.map((r) => (
                  <details key={r.id} id={`rule-${r.id}`} className={`rule ${target === r.id ? 'hit' : ''}`} open={!!matches || open.has(r.id)}
                    onToggle={(e) => { const o = (e.target as HTMLDetailsElement).open; setOpen((st) => { const n = new Set(st); if (o) n.add(r.id); else n.delete(r.id); return n; }); }}>
                    <summary><span className="id">{r.id}</span><span className="ti">{hl(r.title, qq)}</span></summary>
                    <div className="body">
                      {ver === '2027' && PLAIN[r.id] && <div className="plain"><span className="eyebrow">In plain words</span><p>{hl(PLAIN[r.id], qq)}</p></div>}
                      {r.blocks.map((b, i) => <BlockView key={i} b={b} q={qq} v={vq} />)}
                      {ver === '2027' && <RuleVisual id={r.id} />}
                      <div className="mono muted" style={{ fontSize: 11 }}>Link: <Link to={`/rules/${r.id}${vq}`}>#/rules/{r.id}{vq}</Link> · {ver === '2027' ? `PDF p.${String(s.page).padStart(2, '0')}` : `section ${s.letter}, pg. ${s.page}`}</div>
                    </div>
                  </details>
                ))}
              </section>
            );
          })}
        </div>
        <aside className="grid" style={{ alignContent: 'start' }}>
          <div className="card pad">
            <h3>Contents</h3>
            <div style={{ marginTop: 6 }}>
              {rb.sections.map((s) => (
                <div key={s.letter} className="ev" style={{ gridTemplateColumns: '22px 1fr auto' }}>
                  <b style={{ fontFamily: 'var(--head)', fontStyle: 'italic', color: 'var(--red-ink)' }}>{s.letter}</b>
                  <span>{s.title}<br /><span className="mono" style={{ fontSize: 12 }}>{s.rules.map((r, i) => <Fragment key={r.id}>{i > 0 && ' · '}<Link to={`/rules/${r.id}${vq}`}>{r.id}</Link></Fragment>)}</span></span>
                  <span className="mono muted">{String(s.page).padStart(2, '0')}</span>
                </div>
              ))}
            </div>
            {rb.pdf && <p style={{ marginBottom: 0 }}><a href={asset(rb.pdf)} target="_blank" rel="noopener">Open the original PDF ›</a></p>}
          </div>
          <details className="card pad">
            <summary style={{ cursor: 'pointer', fontWeight: 700 }}>Preface · Since 2021</summary>
            {PREFACE.map((p, i) => <p key={i} style={{ fontSize: 14 }}>{p}</p>)}
          </details>
          <div className="notice info" style={{ fontSize: 13 }}>{ver === '2027' ? 'The current rules. The league follows them for the 2026 season, the Feb 2027 lottery and June 2027 keeper cuts, and onward until amended under A4. Eight-team seasons are shown as they were played.' : 'Kept for reference only.'}</div>
        </aside>
      </div>
    </>
  );
}

const DIFFS_2026: [string, string][] = [
  ['no divisions; top six overall make the playoffs and the bracket reseeds after the Wild Card round (D1).', 'two fixed divisions; top three per division, No. 1 seeds get byes, teams stay in division until Week 17 (C1, F1).'],
  ['Toilet Bowl is 7 vs 10 and 8 vs 9 overall (D2).', 'No. 4 vs No. 5 within each division (F2).'],
  ['ties go Win %, Points For, Points Against, coin flip (F7).', 'head-to-head among tied teams first, with restart (C4).'],
  ['schedule weighted by prior-year finish; no pair more than twice (C3, F9).', '8 division, 2 rivalry, 4 other games; no weighting (C2).'],
  ['Rivalry Week rivals are fixed every year, set at the meeting (F12).', 'Week 1 pairs matching prior Week-14 seeds (C2).'],
  ['picks 1.05–1.10 by reverse Championship bracket finish (E3).', 'Wild Card losers ordered by reverse regular season, so the fifth-place game doesn’t count (G2).'],
  ['traded lottery picks not addressed.', 'a traded pick keeps its original entries (G1).'],
  ['one auto-sub per week (F3).', 'two (D4).'],
  ['Suspended players qualify for IR (F2).', 'they don’t (D1).'],
  ['IR handling at keeper cuts not addressed (E4).', 'return IR players before cutting to 20 (D2).'],
  ['the Assistant has no ruling authority; penalties by Commissioner and Co-Commissioner (A2, A6).', 'the Assistant rules if the Co-Commissioner can’t; vetoes and succession spelled out (A1, E4).'],
  ['final waiver run Dec 23 (D3); preseason free agency through Sep 5 (B10).', 'Wednesday of Week 17; free agency until NFL opening day (E1).'],
  ['no coin flip or timed-out pick swap.', 'coin flip for 5–5 between two options, timed-out picks swap (G3).'],
];
