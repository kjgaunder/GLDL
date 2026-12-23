// Storylines: the story engine's findings for a team, manager, player or game, shown the same way everywhere.
// The best few lead; the rest open on request, grouped by category. Each line links to the analysis behind it.
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAll, useMoves, usePlayers } from '../pages/exploreData';
import { loadWeekStats } from '../pages/statsData';
import { useAsync } from '../lib/hooks';
import { BASIS_LABEL, CAT_LABEL, type Cat, type Ctx, type Story } from '../lib/stories';

/** League data for the story engine; lineups and transactions join in once they load. */
export function useStoryCtx(): { C: Ctx | null; loadingMore: boolean } {
  const all = useAll(); const moves = useMoves(all.data); const players = usePlayers();
  const C = useMemo<Ctx | null>(() => (all.data ? { all: all.data, moves: moves.data, players: players.data } : null), [all.data, moves.data, players.data]);
  return { C, loadingMore: !!all.data && (moves.loading || players.loading) };
}

export function Storylines({ items, max = 5, title = 'Storylines', empty, loading }: { items: Story[] | null; max?: number; title?: string; empty?: string; loading?: boolean }) {
  const [open, setOpen] = useState(false);
  if (!items) return <section className="sl"><div className="sechead"><h2>{title}</h2></div><div className="card pad muted small">Reading the league’s history…</div></section>;
  const uniq = items.filter((s, i) => items.findIndex((x) => x.text === s.text) === i);
  if (!uniq.length) return empty ? <section className="sl"><div className="sechead"><h2>{title}</h2></div><div className="card pad muted small">{empty}</div></section> : null;
  // the strongest of each kind first, so five stories aren't five versions of the same one
  const lead = uniq.filter((s, i) => uniq.findIndex((x) => x.cat === s.cat) === i), top = [...lead, ...uniq.filter((s) => !lead.includes(s))].slice(0, max), rest = uniq.filter((s) => !top.includes(s));
  const groups = [...new Set(rest.map((s) => s.cat))] as Cat[];
  return (
    <section className="sl">
      <div className="sechead"><h2>{title}</h2>{loading && <span className="muted small">adding lineup and trade stories…</span>}</div>
      <ol className="sl-list">{top.map((s) => <Line key={s.id + (s.team ?? '') + (s.season ?? '')} s={s} />)}</ol>
      {rest.length > 0 && <>
        <button className="sl-more" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Fewer storylines' : `All storylines (${uniq.length})`}</button>
        {open && groups.map((c) => <div key={c} className="sl-group"><h3>{CAT_LABEL[c]}</h3><ol className="sl-list">{rest.filter((s) => s.cat === c).map((s) => <Line key={s.id + (s.team ?? '') + (s.season ?? '')} s={s} />)}</ol></div>)}
      </>}
    </section>
  );
}

function Line({ s }: { s: Story }) {
  const body = <><span className="sl-cat">{CAT_LABEL[s.cat]}{s.basis !== 'result' && <i className={`sl-basis ${s.basis}`}>{BASIS_LABEL[s.basis]}</i>}</span><span className="sl-text">{s.text}</span>{s.to && <span className="sl-go">{s.toLabel ?? 'More'} ›</span>}</>;
  return <li className={`sl-item c-${s.cat}`}>{s.to ? <Link to={s.to}>{body}</Link> : <div>{body}</div>}</li>;
}

/** Full weekly stat lines for some seasons, loaded after the page has drawn (league decision: always load). */
export function useSeasonStats(C: Ctx | null, seasons: string[]) {
  const key = seasons.join(',');
  return useAsync(async () => {
    if (!C || !seasons.length) return null;
    // wait for the page's own data first, so the stats never hold up what's on screen
    await new Promise((r) => setTimeout(r, 400));
    const out = new Map<string, Awaited<ReturnType<typeof loadWeekStats>>['stats']>();
    await Promise.all(seasons.map(async (s) => {
      const weeks = [...new Set(C.all.games.filter((g) => g.season === s && g.final && g.weeks.length === 1).map((g) => g.weeks[0]))].sort((a, b) => a - b);
      if (weeks.length) out.set(s, (await loadWeekStats(s, weeks)).stats);
    }));
    return out;
  }, [!!C, key]);
}
