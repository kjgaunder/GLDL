// A profile for each incoming rookie (4.3). Sleeper doesn't carry college players, so until the NFL Draft a profile
// is built from what the site holds itself: where the public rankings have him, what a pick like him is worth in
// GLDL, when he would go in the league's draft and which teams need his position. College facts (size, age, stats)
// appear only where they were looked up from a named source (data/prospectFacts.ts); otherwise the page says so.
import { useMemo } from 'react';
import { Link, useParams } from 'react-router-dom';
import { PROSPECTS_2027, PROSPECTS_AS_OF, PROSPECTS_CHECKED, PROSPECTS_SOURCES, type Prospect } from '../data/prospects2027';
import { PROSPECT_FACTS } from '../data/prospectFacts';
import { liveProspect } from '../lib/espnCollege';
import { useAsync } from '../lib/hooks';
import { relTime } from '../lib/time';
import { rookieCurve } from '../lib/mockDraft';
import { useValues } from './valueData';
import { useLeague } from '../lib/context';
import { usePosRanks } from '../components/TeamDynasty';
import { teamPeopleLabel } from '../lib/model';
import { ordinal } from '../lib/format';

export const prospectSlug = (name: string) => name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const prospectHref = (name: string) => `/explore/prospect/${prospectSlug(name)}`;
export const findProspect = (slug: string | undefined) => PROSPECTS_2027.find((p) => prospectSlug(p.name) === slug);
/** Where a rookie ranked `rank` goes if the league drafts straight down the consensus list: "1.03", "2.01". */
export const draftSpot = (rank: number, teams: number) => `${Math.ceil(rank / teams)}.${String(((rank - 1) % teams) + 1).padStart(2, '0')}`;
const listOf = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`);
const POS_NAME: Record<string, string> = { QB: 'quarterback', RB: 'running back', WR: 'receiver', TE: 'tight end' };

export default function ProspectPage() {
  const { slug } = useParams(), p = findProspect(slug);
  const V = useValues(), { current } = useLeague(), P = usePosRanks();
  const curve = useMemo(() => rookieCurve(V.vals, PROSPECTS_2027.length + 40, V.curve?.curve), [V.vals, V.curve]);
  // class, size and this season's line straight from ESPN when it answers; the hand-checked numbers otherwise
  const live = useAsync(() => (p ? liveProspect(p.name, p.school, p.pos) : Promise.resolve(null)), [p?.name]).data ?? null;
  if (!p) return <div className="empty">No rookie by that name in the 2027 class. <Link to="/draft?tab=mock">The mock draft lists everyone ›</Link></div>;
  const teams = current.data?.teams ?? [], n = teams.length || 10;
  const same = PROSPECTS_2027.filter((x) => x.pos === p.pos), posRank = same.findIndex((x) => x.name === p.name) + 1;
  const value = curve.values[p.rank - 1] ?? null, f = PROSPECT_FACTS[p.name];
  const need = P ? teams.map((t) => { const s = P.score.find((x) => x.rid === t.rosterId); return s ? { t, r: P.rk(p.pos, 'st', (s[p.pos] as Record<string, number>).st) } : null; }).filter((x): x is { t: (typeof teams)[number]; r: number } => !!x).sort((a, b) => b.r - a.r).slice(0, 3) : [];
  const near = (list: Prospect[]) => { const i = list.findIndex((x) => x.name === p.name); return list.slice(Math.max(0, i - 2), i + 3); };
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow"><Link to="/draft?tab=mock">2027 rookie class</Link></div><h1>{p.name}</h1><p className="muted" style={{ margin: 0 }}><span className={`pos ${p.pos}`}>{p.pos}</span> {p.school} <span className="tag">Incoming rookie</span></p></div></div>
      <div className="stat">
        <div><b>{ordinal(p.rank)}</b><span>of {PROSPECTS_2027.length} in the consensus</span></div>
        <div><b>{p.pos}{posRank}</b><span>among {POS_NAME[p.pos]}s</span></div>
        <div><b>{p.lists} of 4</b><span>ranking lists include him</span></div>
        <div><b>{draftSpot(p.rank, n)}</b><span>pick, straight down the list</span></div>
        {value != null && value > 0 && <div><b>≈{Math.round(value).toLocaleString()}</b><span>estimated GLDL value</span></div>}
      </div>
      <p className="muted small">The value is an estimate: what the {ordinal(p.rank)} rookie in a class has been worth in GLDL ({curve.basis === 'rookies' ? 'from this year’s rookies' : curve.basis === 'picks' ? 'from past picks at that spot' : 'from his rank'}), not a rating of {p.name} himself.{p.lists < 2 ? ' Only one of the four lists has him, so his spot is the least certain.' : ''}</p>
      <section>
        <div className="sechead"><h2>The player</h2></div>
        {f || live ? <div className="card pad">
          <dl className="gl-card" style={{ margin: 0, padding: 0, border: 0, background: 'none' }}>
            {(live?.classYear ?? f?.classYear) && <div><dt>Class</dt><dd>{live?.classYear ?? f?.classYear}</dd></div>}{(live?.height || live?.weight || f?.height || f?.weight) && <div><dt>Size</dt><dd>{(live?.height || live?.weight ? [live.height, live.weight] : [f?.height, f?.weight]).filter(Boolean).join(', ')}</dd></div>}{f?.age && <div><dt>Age</dt><dd>{f.age}</dd></div>}
            {live?.line && <div><dt>{live.season ?? 'This season'} <span className="tag">live</span></dt><dd>{live.line}</dd></div>}
            {f?.stats?.filter((s) => !(live?.line && s.season === live.season)).map((s) => <div key={s.season}><dt>{s.season}</dt><dd>{s.line}</dd></div>)}{f?.nflRound && <div><dt>NFL draft range</dt><dd>{f.nflRound}</dd></div>}{f?.note && <div><dt>Note</dt><dd>{f.note}</dd></div>}
          </dl>
          {live && <p className="muted small" style={{ marginBottom: 0 }}>{listOf([live.classYear && 'class', (live.height || live.weight) && 'size', live.line && `the ${live.season ?? 'season'} line`].filter((x): x is string => !!x)).replace(/^./, (c) => c.toUpperCase())}: ESPN, read {relTime(new Date(), new Date(live.at))}. These update on their own.</p>}
          {f && <p className="muted small" style={{ marginBottom: 0 }}>{live ? 'Checked by hand before that: ' : 'Source: '}{f.source}. Checked {f.checked}.{!live?.line && f.stats?.some((x) => x.season === '2026') ? ' A bowl or playoff game played after the 2026 line was read isn’t in it.' : ''}{f.nflRound?.includes('WalterFootball') ? ' The draft range and any size from WalterFootball are that site’s estimates.' : ''}</p>}
        </div> : <div className="card empty">College stats, size and age haven’t been added for {p.name} yet. Sleeper doesn’t carry college players, so these are looked up by hand and shown with their source. After the NFL Draft he gets a full player page.</div>}
      </section>
      {need.length > 0 && <section>
        <div className="sechead"><h2>Who needs a {POS_NAME[p.pos]}</h2></div>
        <div className="card lr-list">{need.map(({ t, r }) => <div key={t.rosterId} className="lr-row" style={{ gridTemplateColumns: 'minmax(0, 1fr) auto' }}><div><b><Link to={`/team/${current.data!.season}/${t.rosterId}`}>{teamPeopleLabel(t.people)}</Link></b><small>{ordinal(r)} of {n} in {POS_NAME[p.pos]} starters today</small></div></div>)}</div>
        <p className="muted small">The three GLDL teams weakest at his position right now, by their starters.</p>
      </section>}
      <section>
        <div className="sechead"><h2>Around him in the class</h2><Link to="/draft?tab=mock" className="eyebrow">Mock draft ›</Link></div>
        <div className="grid g2">
          <div className="card pad"><h3 style={{ marginTop: 0 }}>Overall</h3>{near(PROSPECTS_2027).map((x) => <div key={x.name} className="ev"><div className="what">{x.rank}. {x.name === p.name ? <b>{x.name}</b> : <Link to={prospectHref(x.name)}>{x.name}</Link>}</div><div className="muted small">{x.pos} · {x.school}</div></div>)}</div>
          <div className="card pad"><h3 style={{ marginTop: 0 }}>{p.pos}s</h3>{near(same).map((x) => <div key={x.name} className="ev"><div className="what">{p.pos}{same.indexOf(x) + 1}. {x.name === p.name ? <b>{x.name}</b> : <Link to={prospectHref(x.name)}>{x.name}</Link>}</div><div className="muted small">{x.school}</div></div>)}</div>
        </div>
      </section>
      <p className="muted small">Rankings: the site’s consensus of {PROSPECTS_SOURCES}, as of {PROSPECTS_AS_OF}. Checked {PROSPECTS_CHECKED} for players returning to college or transferring. Underclassmen decide in January, so the class will still change.</p>
    </>
  );
}
