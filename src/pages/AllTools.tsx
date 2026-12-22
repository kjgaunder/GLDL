// Every page on the site in one place, grouped the way the tabs are, with a filter. Built from the navigation
// itself, so new pages show up here automatically.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { HUBS } from '../components/hubs';
import { EXTRA } from '../components/Search';

const desc = new Map(EXTRA.map(([to, l]) => [to.split('?')[0], l.includes(':') ? l.slice(l.indexOf(':') + 1).trim() : '']));

export default function AllTools() {
  const [q, setQ] = useState('');
  const hit = (s: string) => !q || s.toLowerCase().includes(q.toLowerCase());
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow"><Link to="/more">League office</Link></div><h1>Every page</h1></div></div>
      <input className="rd-q" placeholder="Filter pages, e.g. trade, playoff, draft" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filter pages" />
      {HUBS.map((h) => {
        const items = h.tabs.flatMap((t) => (t.views?.length ? t.views.map(([to, label]) => ({ to, label, tab: t.label })) : [{ to: t.to, label: t.label, tab: '' }])).filter((x) => hit(`${x.label} ${x.tab} ${desc.get(x.to) ?? ''} ${h.title}`));
        if (!items.length) return null;
        return (
          <section key={h.key}>
            <h2 className="ww-h">{h.title}</h2>
            <div className="card nm-lgl">{items.map((x) => <Link key={x.to} to={x.to} className="nm-lg"><span><b>{x.label}</b><small>{[x.tab && x.tab !== x.label ? x.tab : '', desc.get(x.to)].filter(Boolean).join(' · ')}</small></span><span /><em>›</em></Link>)}</div>
          </section>);
      })}
    </>
  );
}
