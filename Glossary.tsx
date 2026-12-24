// Stat glossary (audit, Dec 2026): every advanced number in one place, grouped, filterable, each with the page that
// shows it. Entries open by their key (#luck), which is where the ⓘ buttons beside stats link to.
import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { GROUPS, KIND_LABEL, KIND_TRUST, STAT_MORE, STATS } from '../lib/glossary';

export default function Glossary() {
  const [q, setQ] = useState('');
  const { hash } = useLocation();
  const want = hash.replace('#', '');
  useEffect(() => { if (want) setTimeout(() => document.getElementById(`stat-${want}`)?.scrollIntoView({ block: 'start' }), 60); }, [want]);
  const hit = (s: string) => !q || s.toLowerCase().includes(q.trim().toLowerCase());
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow">Reference</div><h1>Stat glossary</h1></div></div>
      <p className="muted">What every number on the site means. Tap one for how it’s worked out.</p>
      <input className="rd-q" type="search" placeholder="Filter, e.g. luck, value, carry" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filter stats" />
      <div className="gl-key small"><span className="gl-kind result">Result</span> straight from the games · <span className="gl-kind estimate">Estimate</span> a model’s best guess · <span className="gl-kind hindsight">Hindsight</span> worked out after the games</div>
      {GROUPS.map((g) => {
        const list = STATS.filter((s) => s.group === g && hit(`${s.name} ${s.short} ${s.how}`));
        if (!list.length) return null;
        return (
          <section key={g}>
            <h2 className="gm-h">{g}</h2>
            <div className="gl-list">{list.map((s) => (
              <details key={s.key} id={`stat-${s.key}`} className={`gl-item jump-target ${want === s.key ? 'on' : ''}`} open={want === s.key || !!q.trim() || undefined}>
                <summary><b>{s.name}</b><span className={`gl-kind ${s.kind}`}>{KIND_LABEL[s.kind]}</span><small>{s.short}</small></summary>
                <dl className="gl-card"><div><dt>What it measures</dt><dd>{s.short}</dd></div><div><dt>How it’s worked out</dt><dd>{s.how}</dd></div>{STAT_MORE[s.key] && <><div><dt>What it uses</dt><dd>{STAT_MORE[s.key].uses}</dd></div><div><dt>What time it covers</dt><dd>{STAT_MORE[s.key].covers}</dd></div></>}<div><dt>How far to trust it</dt><dd>{KIND_TRUST[s.kind]}</dd></div>{STAT_MORE[s.key] && <><div><dt>Its limits</dt><dd>{STAT_MORE[s.key].limits}</dd></div><div><dt>Why it matters</dt><dd>{STAT_MORE[s.key].why}</dd></div></>}<div><dt>Where it’s shown</dt><dd><Link to={s.to}>Open the page ›</Link></dd></div></dl>
              </details>))}
            </div>
          </section>
        );
      })}
    </>
  );
}
