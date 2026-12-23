// One discovery at a time, from everything the site has worked out about the league, each linked to its evidence. Yours
// come up first. On a manager's or team's page it keeps to them.
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useInsights } from '../lib/gmData';
import { pickFor } from '../lib/discover';
import { useMyPerson } from '../lib/gameday';

export function DidYouKnow({ who, season, max = 12 }: { who?: string; season?: string; max?: number }) {
  const q = useInsights(), [me] = useMyPerson(), [i, setI] = useState(0), day = Math.floor(Date.now() / 864e5), all = q.data?.list;
  const list = useMemo(() => (all ? pickFor(season ? all.filter((d) => d.season === season) : all, me, day, who).slice(0, max) : []), [all, me, day, who, season, max]); if (!list.length) return null;
  const d = list[i % list.length];
  return (
    <section className="dyk" aria-label="Did you know?">
      <header><h3>Did you know?</h3>{list.length > 1 && <button type="button" onClick={() => setI((i + 1) % list.length)} aria-label="Another one">Another <span aria-hidden="true">{(i % list.length) + 1}/{list.length}</span></button>}</header>
      <Link key={d.id} to={d.to}><span>{d.text}</span><em>See how</em></Link>
    </section>
  );
}
