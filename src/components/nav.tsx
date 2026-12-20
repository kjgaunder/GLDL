// Navigation helpers shared by the detail pages: tabs inside a page, "Related" cards at the bottom,
// and a Sleeper-style player row.
import type { ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight } from '@phosphor-icons/react';
import { playerName } from '../lib/allData';

export interface TabDef { key: string; label: string; count?: number }

/** Tabs kept in the address (?tab=) so the back button and shared links land on the same tab. */
export function usePageTab(tabs: TabDef[], param = 'tab'): [string, ReactNode] {
  const [sp, setSp] = useSearchParams();
  const cur = tabs.some((t) => t.key === sp.get(param)) ? sp.get(param)! : tabs[0].key;
  const bar = (
    <div className="page-tabs" role="tablist">
      {tabs.map((t) => (
        <button key={t.key} role="tab" aria-selected={cur === t.key} className={cur === t.key ? 'on' : ''}
          onClick={() => setSp((p) => { const n = new URLSearchParams(p); if (t.key === tabs[0].key) n.delete(param); else n.set(param, t.key); return n; }, { replace: true })}>
          {t.label}{t.count != null && <span className="pt-count">{t.count}</span>}
        </button>
      ))}
    </div>
  );
  return [cur, bar];
}

export interface RelatedItem { to: string; title: string; sub?: string }
/** "Related" cards at the end of a page: the obvious next places to go from here. */
export function Related({ items, title = 'Related' }: { items: (RelatedItem | null | undefined | false)[]; title?: string }) {
  const list = items.filter(Boolean) as RelatedItem[];
  if (!list.length) return null;
  return (
    <section className="related">
      <div className="sechead"><h2>{title}</h2></div>
      <div className="related-grid">
        {list.map((r) => (
          <Link key={r.to + r.title} to={r.to} className="card related-card">
            <span><b>{r.title}</b>{r.sub && <span className="muted small">{r.sub}</span>}</span>
            <ArrowRight size={18} weight="bold" aria-hidden="true" />
          </Link>
        ))}
      </div>
    </section>
  );
}

/** A player row like Sleeper's: position pill, name with team underneath, one big number on the right. */
export function PlayerRow({ pid, name, pos, sub, value, valueLabel, tag, slot }: { pid: string; name: string; pos: string; sub?: ReactNode; value?: ReactNode; valueLabel?: string; tag?: ReactNode; slot?: string }) {
  return (
    <Link to={`/explore/player/${pid}`} className="prow">
      <span className={`pos ${slot ?? pos}`}>{slot === 'SUPER_FLEX' ? 'WRTQ' : slot === 'FLEX' ? 'WRT' : slot ?? pos}</span>
      <span className="prow-main"><span className="prow-name">{name}{tag}</span>{sub && <span className="prow-sub">{sub}</span>}</span>
      {value != null && <span className="prow-val"><b>{value}</b>{valueLabel && <span>{valueLabel}</span>}</span>}
    </Link>
  );
}

/** A player's name that opens his page. */
export function PLink({ pid, players }: { pid: string; players?: Record<string, { full_name?: string; first_name?: string; last_name?: string; position?: string }> }) {
  return <Link to={`/explore/player/${pid}`} className="plink">{playerName(players as never, pid)}</Link>;
}
