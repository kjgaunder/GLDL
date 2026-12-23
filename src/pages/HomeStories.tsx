// Home, offseason: the season just finished in storylines, then the signed-in manager's franchise report.
// Its own file so the story engine loads only when this section is shown.
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Storylines, useStoryCtx } from '../components/Storylines';
import { forSeason, franchiseReport } from '../lib/stories';
import { useMyPerson } from '../lib/gameday';

/** Offseason: the season just finished in storylines, then your own franchise report. */
export default function OffseasonStories({ season }: { season: string }) {
  const { C, loadingMore } = useStoryCtx();
  const [me] = useMyPerson();
  const league = useMemo(() => (C ? forSeason(C, season) : null), [C, season]);
  const mine = useMemo(() => (C && me ? franchiseReport(C, me).filter((r) => !r.pending).slice(0, 3) : null), [C, me]);
  return <>
    <Storylines items={league} max={5} title={`${season} in storylines`} loading={loadingMore} />
    {mine && mine.length > 0 && <section className="fr"><div className="sechead"><h2>Your franchise report</h2><Link className="eyebrow" to={`/explore/manager/${me}?tab=report`}>All questions ›</Link></div>
      <ol className="fr-list">{mine.map((r) => <li key={r.q}><h3>{r.q}</h3><p>{r.a}</p>{r.to && <Link to={r.to}>{r.toLabel ?? 'More'} ›</Link>}</li>)}</ol></section>}
    <div className="chips"><Link className="chip" to="/hall">Trophy room ›</Link><Link className="chip" to="/explore/records">Record book ›</Link><Link className="chip" to={`/explore/season/${season}`}>{season} season page ›</Link></div>
  </>;
}

