// Merged pages (league decision, Dec 2026): features that answered the same question now live on one page, each as
// a section under jump cards. The hosted pages keep all their tools, with their old tabs stacked as parts of one
// scroll (a jump card for each part); their old addresses open the right part. Season, manager and team are
// shared by every part, so the viewing bar sets them once for the whole page.
import { lazy, Suspense, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { JSection, JumpCards } from '../components/JumpCards';
import { Embedded } from '../components/nav';
import { Skeleton } from '../components/kit';
import { useAll, useRows } from './exploreData';
import { recordBook } from '../lib/history';
import { teamPeopleLabel } from '../lib/model';
import { gameHref } from '../lib/gameLink';

const Heartbreak = lazy(() => import('./Heartbreak'));
const Villains = lazy(() => import('./Villains'));
const Nemeses = lazy(() => import('./Nemeses'));
const RosterChurn = lazy(() => import('./RosterChurn'));
const RevolvingDoor = lazy(() => import('./RevolvingDoor'));
const StashTracker = lazy(() => import('./StashTracker'));
const RosterOrigins = lazy(() => import('./RosterOrigins'));
const SpoilerReport = lazy(() => import('./SpoilerReport'));

const Host = ({ name, children }: { name: string; children: React.ReactNode }) => <Embedded name={name}><Suspense fallback={<Skeleton rows={4} />}>{children}</Suspense></Embedded>;
function Head({ eyebrow, title, intro }: { eyebrow: string; title: string; intro: string }) {
  return <div className="pagehead"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p className="muted" style={{ margin: 0 }}>{intro}</p></div></div>;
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
    <Head eyebrow="History" title="Close games & villains" intro="The heartbreaks, the escapes and the closest finishes in league history, the players who did the most damage and who each manager can’t stop, and the eliminated teams that still decided a race." />
    <JumpCards items={[
      { id: 'hb-events', at: 'heartbreak', group: 'Close games', title: 'Heartbreak rankings', sub: 'The most painful losses' },
      { id: 'hb-franchise', at: 'heartbreak', group: 'Close games', title: 'By franchise', sub: 'Each manager’s heartbreak' },
      { id: 'hb-cats', at: 'heartbreak', group: 'Close games', title: 'Categories', sub: 'Worst title loss, cruelest elimination…' },
      { id: 'closest', group: 'Close games', title: 'Closest ever', sub: 'Smallest margins in GLDL history' },
      ...VILLAIN_CARDS,
      { id: 'spoilers', group: 'Spoiler report', title: 'Spoiler report', sub: 'Eliminated teams that still decided a race' },
    ]} />
    <JSection id="heartbreak" cap={1100} capWhat="Show the whole Heartbreak Index" title="Heartbreak Index" eager><Host name="hb"><Heartbreak /></Host></JSection>
    <JSection id="closest" cap={1100} capWhat="Show all the closest games" title="Closest games ever">
      {!closest ? <Skeleton rows={4} /> : <div className="card">{closest.map((r, i) => r.game ? <Link key={i} className="sched-row" to={gameHref(r.game, all.data?.raw[r.game.season]?.raw)}><span className="mono" style={{ width: 70, flex: 'none' }}>{r.value}</span><span style={{ flex: 1 }}><b>{r.who}</b><span className="muted" style={{ display: 'block', fontSize: 12.5 }}>{r.label}{r.detail ? ` · ${r.detail}` : ''}</span></span></Link> : null)}</div>}
    </JSection>
    <JSection id="villains" cap={1100} capWhat="Show all of GLDL Villains" title="GLDL Villains"><Host name="vil"><Villains /></Host></JSection>
    <JSection id="nemeses" cap={1100} capWhat="Show all the nemeses" title="Fantasy nemeses"><Host name="nem"><Nemeses /></Host></JSection>
    <JSection id="spoilers" cap={1100} capWhat="Show all of the spoiler report" title="Spoiler report"><Embedded name="spo" tabs><Suspense fallback={<Skeleton rows={4} />}><SpoilerReport /></Suspense></Embedded></JSection>
  </>;
}

const VILLAIN_CARDS = [
  { id: 'vil-rank', at: 'villains', group: 'GLDL Villains', title: 'Rankings', sub: 'Who did the most damage, and the titles' },
  { id: 'vil-profile', at: 'villains', group: 'GLDL Villains', title: 'Villain profile', sub: 'One manager’s villains and victims' },
  { id: 'vil-timeline', at: 'villains', group: 'GLDL Villains', title: 'Damage timeline', sub: 'Every damaging win, newest first' },
  { id: 'nem-against', at: 'nemeses', group: 'Fantasy nemeses', title: 'Who torches them', sub: 'Opposing players who score big against one manager' },
  { id: 'nem-mine', at: 'nemeses', group: 'Fantasy nemeses', title: 'Their best players', sub: 'Who carried them, by opponent' },
  { id: 'nem-league', at: 'nemeses', group: 'Fantasy nemeses', title: 'League-wide', sub: 'Biggest player-vs-manager splits' },
];

/** The first round's Villains and nemeses page; its address opens Close games & villains now. */
export function PlayersWhoHurt() {
  return <>
    <Head eyebrow="History" title="Villains and nemeses" intro="The players who did the most damage, and who each manager can’t stop." />
    <JumpCards items={VILLAIN_CARDS} />
    <JSection id="villains" cap={1100} capWhat="Show all of GLDL Villains" title="GLDL Villains" eager><Host name="vil"><Villains /></Host></JSection>
    <JSection id="nemeses" cap={1100} capWhat="Show all the nemeses" title="Fantasy nemeses"><Host name="nem"><Nemeses /></Host></JSection>
  </>;
}

export function PlayerMovement() {
  return <>
    <Head eyebrow="Players" title="Roster building" intro="Who moves, who sticks and who gets stashed, and where each roster’s points came from: roster churn, the Revolving Door, the stash tracker and roster origins." />
    <JumpCards items={[
      { id: 'churn-overview', at: 'churn', group: 'Roster churn', title: 'Moves and tenure', sub: 'How often a manager changes the roster' },
      { id: 'churn-timeline', at: 'churn', group: 'Roster churn', title: 'Roster timeline', sub: 'One season, week by week' },
      { id: 'churn-acq', at: 'churn', group: 'Roster churn', title: 'What the moves produced', sub: 'Pickups and trades, ranked by points' },
      { id: 'churn-league', at: 'churn', group: 'Roster churn', title: 'Every manager', sub: 'Adds, trades and stays side by side' },
      { id: 'rev-boards', at: 'revolving', group: 'Revolving Door', title: 'Leaderboards', sub: 'Players who moved the most' },
      { id: 'rev-journey', at: 'revolving', group: 'Revolving Door', title: 'Player journey', sub: 'Every stop one player made' },
      { id: 'rev-pair', at: 'revolving', group: 'Revolving Door', title: 'Between two teams', sub: 'Players two franchises swap' },
      { id: 'stash-waiting', at: 'stash', group: 'Stash tracker', title: 'Waiting list', sub: 'Bench stashes and their first starts' },
      { id: 'stash-breakouts', at: 'stash', group: 'Stash tracker', title: 'Breakouts', sub: 'Stashes that paid off' },
      { id: 'stash-released', at: 'stash', group: 'Stash tracker', title: 'Released early', sub: 'Let go before the payoff' },
      { id: 'origins', group: 'Roster origins', title: 'Where the points came from', sub: 'Draft, trades, pickups; tenure; former players' },
    ]} />
    <JSection id="churn" cap={1100} capWhat="Show all of roster churn" title="Roster churn" eager><Host name="churn"><RosterChurn /></Host></JSection>
    <JSection id="revolving" cap={1100} capWhat="Show all of the Revolving Door" title="Revolving Door"><Host name="rev"><RevolvingDoor /></Host></JSection>
    <JSection id="stash" cap={1100} capWhat="Show the whole stash tracker" title="Stash tracker"><Host name="stash"><StashTracker /></Host></JSection>
    {/* roster origins (Dec 22, 2026): its own tabs, under its own key */}
    <JSection id="origins" cap={1100} capWhat="Show all of roster origins" title="Roster origins"><Embedded name="orig" tabs><Suspense fallback={<Skeleton rows={4} />}><RosterOrigins /></Suspense></Embedded></JSection>
  </>;
}
