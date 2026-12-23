// Stat glossary (audit, Dec 2026): every advanced number in one place, grouped, filterable, each with the page that
// shows it. Entries open by their key (#luck), which is where the ⓘ buttons beside stats link to.
import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { GROUPS, KIND_LABEL, STATS } from '../lib/glossary';

export default function Glossary() {
  const [q, setQ] = useState('');
  const { hash } = useLocation();
  const want = hash.replace('#', '');
  useEffect(() => { if (want) setTimeout(() => document.getElementById(`stat-${want}`)?.scrollIntoView({ block: 'start' }), 60); }, [want]);
  const hit = (s: string) => !q || s.toLowerCase().includes(q.trim().toLowerCase());
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow">Reference</div><h1>Stat glossary</h1></div></div>
      <p className="purpose">What every advanced number on the site means, how it’s worked out, and whether it’s a result, an estimate or hindsight. Each one links to the page that shows it, where “How it works” has the full detail.</p>
      <input className="rd-q" type="search" placeholder="Filter, e.g. luck, value, carry" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filter stats" />
      <div className="gl-key small"><span className="gl-kind result">Result</span> straight from the games · <span className="gl-kind estimate">Estimate</span> a model’s best guess · <span className="gl-kind hindsight">Hindsight</span> worked out after the games</div>
      {GROUPS.map((g) => {
        const list = STATS.filter((s) => s.group === g && hit(`${s.name} ${s.short} ${s.how}`));
        if (!list.length) return null;
        return (
          <section key={g}>
            <h2 className="ww-h">{g}</h2>
            <div className="gl-list">{list.map((s) => (
              <article key={s.key} id={`stat-${s.key}`} className={`card pad gl-item jump-target ${want === s.key ? 'on' : ''}`}>
                <div className="gl-top"><h3>{s.name}</h3><span className={`gl-kind ${s.kind}`}>{KIND_LABEL[s.kind]}</span></div>
                <p className="gl-short">{s.short}</p>
                <p className="small">{s.how}</p>
                <Link className="small" to={s.to}>Where it’s shown ›</Link>
              </article>))}
            </div>
          </section>
        );
      })}
    </>
  );
}
