// Every page on the site in one place, grouped the way the tabs are, with a filter. Built from the navigation
// itself, so new pages show up here automatically.
import { useContext, useState } from 'react';
import { EmbedCtx } from '../components/nav';
import { Link } from 'react-router-dom';
import { HUBS } from '../components/hubs';
import { pageDirectory, teamSections } from '../components/Search';
import { useKeeperWindow } from '../lib/keeperWindow';
import { useLeague } from '../lib/context';
import { useMyPerson } from '../lib/gameday';

// what each page is for, from the section hubs' cards (the same lines search shows)
const desc = new Map<string, string>();
for (const p of pageDirectory()) { const k = p.to.split(/[?#]/)[0]; if (!desc.has(k)) desc.set(k, p.sub); }

export default function AllTools() {
  const [q, setQ] = useState(''), [open, setOpen] = useState(!useContext(EmbedCtx)), list = open || q.trim().length > 1;
  const hit = (s: string) => !q || s.toLowerCase().includes(q.toLowerCase());
  const { current } = useLeague(); const [me] = useMyPerson();
  const cur = current.data;
  const team = cur ? cur.teams.find((t) => me && t.people.includes(me as never)) ?? null : null;
  const keepersOpen = useKeeperWindow(cur ?? undefined).open;
  const secs = teamSections(keepersOpen).filter(([, l]) => hit(`${l} team page`));
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow"><Link to="/s/office">Commissioner’s Office</Link></div><h1>Every page</h1></div></div>
      <input className="rd-q" placeholder="Filter pages, e.g. trade, playoff, draft" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Filter pages" />
      {!list && <button type="button" className="capped-btn" style={{ marginTop: 8 }} onClick={() => setOpen(true)}>Show every page</button>}
      {list && cur && team && secs.length > 0 && (
        <section>
          <h2 className="ww-h">On your team page</h2>
          <div className="card nm-lgl">{secs.map(([id, l]) => <Link key={id} to={`/team/${cur.season}/${team.rosterId}?tab=${id}`} className="nm-lg"><span><b>{l}</b><small>{team.teamName} · {cur.season}</small></span><span /><em>›</em></Link>)}</div>
        </section>
      )}
      {list && HUBS.map((h) => {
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
