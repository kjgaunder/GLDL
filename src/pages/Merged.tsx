// Merged pages (league decision, Dec 2026): features that answered the same question now live on one page, each as
// a section under jump cards. The hosted pages keep all their tools, with their old tabs stacked as parts of one
// scroll (a jump card for each part); their old addresses open the right part. Season, manager and team are
// shared by every part, so the viewing bar sets them once for the whole page.
import { lazy, Suspense, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { JSection } from '../components/JumpCards';
import { PageTabs, type PTab } from '../components/PageTabs';
import { Embedded } from '../components/nav';
import { Skeleton } from '../components/kit';
import { useAll, useRows } from './exploreData';
import { recordBook } from '../lib/history';
import { teamPeopleLabel } from '../lib/model';
import { gameHref } from '../lib/games';

const Heartbreak = lazy(() => import('./Heartbreak'));
const Villains = lazy(() => import('./Villains'));
const Nemeses = lazy(() => import('./Nemeses'));
const RosterChurn = lazy(() => import('./RosterChurn'));
const RevolvingDoor = lazy(() => import('./RevolvingDoor'));
const StashTracker = lazy(() => import('./StashTracker'));
const RosterOrigins = lazy(() => import('./RosterOrigins'));
const SpoilerReport = lazy(() => import('./SpoilerReport'));

const Host = ({ name, children }: { name: string; children: React.ReactNode }) => <Embedded name={name} tabs><Suspense fallback={<Skeleton rows={4} />}>{children}</Suspense></Embedded>;
function Head({ eyebrow, title, intro }: { eyebrow: string; title: string; intro: string }) {
  return <div className="pagehead"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p className="muted intro">{intro}</p></div></div>;
}

// The first round's Power rankings page (power, odds and luck) lives on the Teams page now (Combined.tsx, fourth
// round); its old addresses open the same parts there (ToStrength in src/components/ToSection.tsx).

/** History · Close games & villains (Dec 22, 2026): the heartbreaks and the closest finishes, then the players who did
 *  the most damage and who each manager can't stop, then (fourth round) the Spoiler report: wins by teams already
 *  eliminated and what each one changed. The old Villains, nemeses and Spoiler report addresses open their parts here. */
export function CloseGames() {
  const all = useAll(); const rows = useRows(all.data);
  const closest = useMemo(() => (all.data ? recordBook(all.data.games, rows.filter((r) => r.coverage !== 'partial'), (p) => teamPeopleLabel(p))['Closest games'] ?? [] : null), [all.data, rows]);
  return <>
    <Head eyebrow="History" title="Close games & nemeses" intro="The heartbreaks, and the players who caused them." />
    <PageTabs tabs={CLOSE_TABS} label="Parts of close games and villains">
    <JSection id="heartbreak" title="Heartbreak Index" eager><Host name="hb"><Heartbreak /></Host></JSection>
    <JSection id="closest" title="Closest games ever">
      {!closest ? <Skeleton rows={4} /> : <div className="card">{closest.map((r, i) => r.game ? <Link key={i} className="sched-row" to={gameHref(r.game)}><span className="mono" style={{ width: 70, flex: 'none' }}>{r.value}</span><span style={{ flex: 1 }}><b>{r.who}</b><span className="muted" style={{ display: 'block', fontSize: 12.5 }}>{r.label}{r.detail ? ` · ${r.detail}` : ''}</span></span></Link> : null)}</div>}
    </JSection>
    <JSection id="villains" title="GLDL Villains"><Host name="vil"><Villains /></Host></JSection>
    <JSection id="nemeses" title="Fantasy nemeses"><Host name="nem"><Nemeses /></Host></JSection>
    <JSection id="spoilers" title="Spoiler report"><Embedded name="spo" tabs><Suspense fallback={<Skeleton rows={4} />}><SpoilerReport /></Suspense></Embedded></JSection>
    </PageTabs>
  </>;
}

const T1 = (id: string, title: string, also: string[] = [], full = title): PTab => ({ id, title, parts: [{ id, title: full === title ? title : full, also }] });
// a tab for each; the parts inside keep the names old links use (?tab=nem-against)
const CLOSE_TABS: PTab[] = [
  T1('heartbreak', 'Heartbreak', ['hb-events', 'hb-franchise', 'hb-cats', 'hb-how']), T1('closest', 'Closest ever'),
  T1('nemeses', 'Nemeses', ['nem-against', 'nem-mine', 'nem-league']), T1('villains', 'Villains', ['vil-rank', 'vil-profile', 'vil-timeline', 'vil-how']), T1('spoilers', 'Spoilers'),
];
const MOVE_TABS: PTab[] = [
  T1('churn', 'Roster churn', ['churn-overview', 'churn-timeline', 'churn-acq', 'churn-league']), T1('revolving', 'Revolving Door', ['rev-boards', 'rev-journey', 'rev-pair']),
  T1('stash', 'Stashes', ['stash-waiting', 'stash-breakouts', 'stash-released']), T1('origins', 'Roster origins'),
];

export function PlayerMovement() {
  return <>
    <Head eyebrow="Players" title="Roster building" intro="Who moves, who sticks, and where rosters came from." />
    <PageTabs tabs={MOVE_TABS} label="Parts of roster building">
    <JSection id="churn" title="Roster churn" eager><Host name="churn"><RosterChurn /></Host></JSection>
    <JSection id="revolving" title="Revolving Door"><Host name="rev"><RevolvingDoor /></Host></JSection>
    <JSection id="stash" title="Stash tracker"><Host name="stash"><StashTracker /></Host></JSection>
    {/* roster origins (Dec 22, 2026): its own tabs, under its own key */}
    <JSection id="origins" title="Roster origins"><Embedded name="orig" tabs><Suspense fallback={<Skeleton rows={4} />}><RosterOrigins /></Suspense></Embedded></JSection>
    </PageTabs>
  </>;
}
