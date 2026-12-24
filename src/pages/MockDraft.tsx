// Draft Central · Mock draft (Dec 2026): run the GLDL draft against the computer with the real incoming class.
// Before the NFL draft the rookies are the 2027 prospect list (the site's blend of public rankings, source and date
// shown); once Sleeper lists the class on NFL teams, Sleeper's rookies. The pool always holds what the real draft
// offers besides (G3): every likely keeper cut (the Keeper tracker's) and the best free agents. Nothing is saved.
import { prospectHref } from './Prospect';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { teamPeopleLabel, type SeasonData } from '../lib/model';
import { teamIdFor } from '../lib/backend';
import { useLeague } from '../lib/context';
import { whole } from '../lib/format';
import { Skeleton, TeamBadge } from '../components/kit';
import { useValues } from './valueData';
import { PROSPECTS_2027, PROSPECTS_AS_OF, PROSPECTS_CHECKED, PROSPECTS_SOURCES } from '../data/prospects2027';
import {
  countSleeperRookies, FREE_AGENT_COUNT, gradeByRank, gradeOf, keeperPlans, LIMIT, poolSource, prospectPool, rookieCurve, seeded, simulate, sleeperRookiePool, slotsFrom, undoMine, veteranPool,
  type MockPick, type PoolPlayer, type TeamCount,
} from '../lib/mockDraft';

type Order = { pick: string; original: string; current: string }[][];
const ROUNDS = [2, 3, 4, 7];
const POS = ['All', 'QB', 'RB', 'WR', 'TE', 'K', 'DEF'];
const KINDS = [['all', 'Everyone'], ['rookies', 'Rookies'], ['cuts', 'Likely cuts'], ['free', 'Free agents']] as const;
type Kind = (typeof KINDS)[number][0];
const kindOf = (p: PoolPlayer): Kind => (p.rookie ? 'rookies' : p.cut ? 'cuts' : 'free');
const PACE = 420; // ms between computer picks while it drafts toward your pick

export default function MockDraft({ cur, order, draftSeason, myId, label, projected }: { cur: SeasonData; order: Order | null; draftSeason: string; myId?: string; label: (id: string) => string; projected: boolean }) {
  const V = useValues();
  const { nfl } = useLeague();
  const teams = useMemo(() => cur.teams.map((t) => ({ id: teamIdFor(t.people), rid: t.rosterId, name: teamPeopleLabel(t.people) })), [cur]);
  const nameByRid = useMemo(() => new Map(teams.map((t) => [t.rid, t.name])), [teams]);
  const peopleOf = useMemo(() => new Map(cur.teams.map((t) => [teamIdFor(t.people), t.people as string[]])), [cur]);
  const [allPicks, setAllPicks] = useState(false);
  const ridOf = (id: string) => teams.find((t) => t.id === id)?.rid;
  const [me, setMe] = useState(myId ?? teams[0]?.id ?? '');
  useEffect(() => { if (myId) setMe(myId); }, [myId]);
  const [rounds, setRounds] = useState(3);
  const [surprises, setSurprises] = useState<0 | 1 | 2>(1);
  const [picks, setPicks] = useState<MockPick[] | null>(null); // null = not started
  const [running, setRunning] = useState(false);
  const [pos, setPos] = useState('All');
  const [kind, setKind] = useState<Kind>('all');
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1e9));
  const rng = useRef(seeded(seed));
  const top = useRef<HTMLDivElement>(null);
  const fast = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  const nflSeason = nfl.data?.league_season ?? nfl.data?.season;
  const players = V.players.data;
  const sleeperCount = countSleeperRookies(players, draftSeason, nflSeason);
  const source = poolSource(draftSeason, '2027', sleeperCount);
  const rostered = useMemo(() => new Set(cur.rosters.flatMap((r) => [...(r.players ?? []), ...(r.reserve ?? []), ...(r.taxi ?? [])])), [cur]);
  // each team's likely keepers and cuts by the Keeper tracker's rule (best 20 by long-term value, 5-QB limit)
  const plans = useMemo(() => keeperPlans(cur.rosters, V.vals, players), [cur, V.vals, players]);
  const curve = useMemo(() => rookieCurve(V.vals, PROSPECTS_2027.length + 40, V.curve?.curve), [V.vals, V.curve]);
  // prospects are priced off last year's rookies or past GLDL picks; without either their numbers are only a ranking
  // shape, and veterans' values couldn't be put on the same scale, so veterans need both
  const valuesOk = !!(players && V.vals);
  const vetsReady = valuesOk && (source !== 'prospects' || curve.basis !== 'rank');
  const pool = useMemo<PoolPlayer[]>(() => {
    const rookies = source === 'sleeper' && players && V.vals ? sleeperRookiePool(players, V.vals, rostered, draftSeason, nflSeason) : source === 'prospects' ? prospectPool(PROSPECTS_2027, curve.values) : [];
    // the real draft's other players (G3): every likely cut and the best free agents
    const old = vetsReady ? veteranPool(players!, V.vals!, plans, rostered, new Set(rookies.map((p) => p.id))) : [];
    return [...rookies, ...old];
  }, [source, players, V.vals, rostered, draftSeason, nflSeason, curve, plans, vetsReady]);
  // the top incoming rookie: where "Rookie profiles" on the setup card starts (his page lists the rest of the class)
  const topRookie = pool.filter((x) => x.rookie && x.id.startsWith('prospect:')).sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999))[0]?.name;
  const kinds = KINDS.filter(([k]) => k === 'all' || pool.some((p) => kindOf(p) === k));
  const counts = useMemo(() => ({ rookies: pool.filter((p) => p.rookie).length, cuts: pool.filter((p) => p.cut).length, free: pool.filter((p) => !p.rookie && !p.cut).length }), [pool]);
  const byId = useMemo(() => new Map(pool.map((p) => [p.id, p])), [pool]);
  const slots = useMemo(() => (order ? slotsFrom(order, rounds) : []), [order, rounds]);
  const showValues = source === 'prospects' ? curve.basis !== 'rank' : valuesOk;
  // each team's QBs, kickers and defenses among its likely keepers (D1 limits)
  const base = useMemo(() => {
    const m = new Map<string, TeamCount>();
    for (const t of teams) { const c: TeamCount = { QB: 0, K: 0, DEF: 0 }; for (const pid of plans.get(t.rid)?.keep ?? []) { const p = V.vals?.get(pid)?.pos; if (p && p in c) c[p as keyof TeamCount]++; } m.set(t.id, c); }
    return (id: string) => m.get(id) ?? { QB: 0, K: 0, DEF: 0 };
  }, [teams, plans, V.vals]);

  const run = (from: MockPick[], untilMine = true, steps = Infinity) => simulate(slots, from, me, pool, base, rounds, surprises, rng.current, untilMine, steps);
  // the computer drafts one pick at a time toward yours, so the room feels live (instantly with reduced motion)
  useEffect(() => {
    if (!running || !picks) return;
    const next = slots[picks.length];
    if (!next || next.team === me) { setRunning(false); return; }
    const t = setTimeout(() => setPicks((p) => (p ? run(p, true, 1) : p)), fast ? 0 : PACE);
    return () => clearTimeout(t);
  }, [running, picks, slots, me, fast]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!order) return <div className="card empty">The mock draft uses the Draft Central board, which appears once there are standings.</div>;
  if (!V.vals && (V.loading || V.players.loading)) return <Skeleton rows={4} />;
  if (!pool.length) return (
    <div className="card pad">
      <h3 style={{ marginTop: 0 }}>{source === 'none' ? `The ${draftSeason} class isn’t listed yet` : 'Nobody to draft yet'}</h3>
      <p className="small">{source === 'none' ? 'The site has rankings for the 2027 class only; after the NFL draft, Sleeper’s own rookies fill this in by themselves. ' : ''}Likely cuts and free agents need player values, which didn’t load.</p>
    </div>
  );

  const taken = new Set((picks ?? []).map((p) => p.id));
  const onClock = picks ? slots[picks.length] : undefined;
  const done = !!picks && !onClock;
  const mineSlots = slots.filter((s) => s.team === me);
  const myNext = picks ? mineSlots.find((s) => s.overall > picks.length) : mineSlots[0];
  const myTurn = !!onClock && onClock.team === me && !running;
  const myPicks = (picks ?? []).filter((p) => p.mine).map((p) => ({ ...p, slot: slots[p.overall - 1], player: byId.get(p.id)! })).filter((p) => p.player);
  const myCount = (() => { const c = { ...base(me) }; for (const p of myPicks) if (p.player.pos in c) c[p.player.pos as keyof TeamCount]++; return c; })();
  const avail = pool.filter((p) => !taken.has(p.id) && (pos === 'All' || p.pos === pos) && (kind === 'all' || kindOf(p) === kind)).sort((a, b) => b.value - a.value || (a.rank ?? 999) - (b.rank ?? 999));
  // who took whom: everything from your last pick on (before your first, everything so far), in draft order
  const lastMine = (picks ?? []).map((p) => p.mine).lastIndexOf(true);
  const since = (picks ?? []).slice(Math.max(0, lastMine));
  const meName = teams.find((t) => t.id === me)?.name ?? '';

  const start = () => {
    const s = Math.floor(Math.random() * 1e9); setSeed(s); rng.current = seeded(s); setPos('All'); setKind('all'); setAllPicks(false); setPicks([]); setRunning(true);
    // the setup card goes away, so bring the draft room's clock and latest picks into view
    requestAnimationFrame(() => top.current?.scrollIntoView?.({ block: 'start', behavior: fast ? 'auto' : 'smooth' }));
  };
  const take = (p: PoolPlayer) => { if (!picks || !myTurn) return; setPicks([...picks, { overall: onClock!.overall, id: p.id, mine: true }]); setRunning(true); };
  const skip = () => { if (!picks) return; setPicks(run(picks)); setRunning(false); };
  const undo = () => { if (!picks) return; setRunning(false); setPicks(undoMine(picks)); };
  // the best player for your team by the same rules the computer uses, without its surprises
  const autoMine = () => { if (!picks || !myTurn) return; const best = simulate(slots, picks, me, pool, base, rounds, false, rng.current, false, 1); setPicks(best.map((x, i) => (i === picks.length ? { ...x, mine: true } : x))); setRunning(true); };
  const grade = done && showValues ? gradeOf(myPicks.map((p) => ({ overall: p.overall, value: p.player.value })), pool) : null;
  // values didn't load: grade by the ranking instead (spots gained against each pick number)
  const rankGrade = done && !showValues ? gradeByRank(myPicks.map((p) => ({ overall: p.overall, rank: p.player.rank ?? p.overall }))) : null;
  const letter = grade?.letter ?? rankGrade?.letter;
  const est = source === 'prospects' ? ' est.' : '';
  const myRid = ridOf(me);
  const where = (p: PoolPlayer) => (p.rookie ? p.from : `${p.from} · ${!p.cut ? 'free agent' : p.cutRid === myRid ? 'your likely cut' : `likely cut by ${nameByRid.get(p.cutRid!) ?? 'another team'}`}`);
  const qbOver = myCount.QB >= LIMIT.QB;

  // one row per pick: the number, the team's mark, the player in full, and who took him
  const row = (s: (typeof slots)[number], newest: boolean) => {
    const p = picks?.[s.overall - 1], pl = p && byId.get(p.id), mine = s.team === me;
    return <li key={s.overall} className={`md-pk ${mine ? 'me' : ''} ${pl ? '' : 'open'} ${newest ? 'new' : ''}`}>
      <b className="md-pk-n">{s.label}</b>
      <TeamBadge people={peopleOf.get(s.team) ?? []} size="sm" />
      <span className="md-pk-w">
        <span className="md-pk-p">{pl ? <><PName p={pl} /> <i>{pl.pos}</i></> : <em>{onClock?.overall === s.overall ? 'On the clock' : 'Still to pick'}</em>}</span>
        <small>{mine ? 'You' : label(s.team)}{pl?.rookie && pl.rank ? ` · ranked #${pl.rank}` : ''}{p?.passed ? <em className="md-reach"> · {p.passed >= 12 ? 'Way off the board' : 'Reach'}</em> : null}</small>
      </span>
    </li>;
  };
  const showAll = done || allPicks;
  const board = picks && <section className="md-picks">
    <div className="sechead"><h2>{done ? 'Every pick' : showAll ? 'Every pick so far' : lastMine >= 0 ? 'Since your pick' : 'Picks so far'}</h2>
      {done ? <span className="eyebrow">{slots.length} picks</span> : <button className="chip" aria-pressed={allPicks} onClick={() => setAllPicks((x) => !x)}>{allPicks ? 'Latest only' : `All ${picks.length} ${picks.length === 1 ? 'pick' : 'picks'}`}</button>}</div>
    {showAll
      ? Array.from({ length: rounds }, (_, r) => <div key={r} className="md-rd"><h4>Round {r + 1}</h4><ol className="md-pkl">{slots.filter((s) => s.round === r + 1).map((s) => row(s, false))}</ol></div>)
      : <ol className="md-pkl" aria-label="Latest picks">{since.map((p, i) => row(slots[p.overall - 1], i === since.length - 1 && !p.mine))}</ol>}
  </section>;

  return (
    <div className="md" ref={top}>
      <section className="dc-hero md-hero">
        <div>
          <div className="dc-kicker">Practice room</div>
          <h2>Mock draft</h2>
          <div className="dc-when">{source === 'sleeper' ? `${draftSeason} rookies from Sleeper` : source === 'prospects' ? `${draftSeason} class · ${PROSPECTS_AS_OF} rankings` : `The ${draftSeason} class isn’t listed yet`}{counts.cuts + counts.free ? `${source === 'none' ? ':' : ','} likely cuts and free agents` : ''}</div>
        </div>
        {picks && <div className="md-clock" aria-live="polite">
          {done ? <><b>Done</b><span>{slots.length} picks</span></> : <><b>{onClock!.label}</b><span>{onClock!.team === me ? (running ? 'Your pick is next' : 'You’re on the clock') : `${label(onClock!.team)} picking`}</span></>}
        </div>}
      </section>

      {!picks && <section className="card pad md-setup">
        <label className="md-row"><span>Draft as</span>
          <select value={me} onChange={(e) => setMe(e.target.value)} aria-label="Draft as">{teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
        <div className="md-row"><span>Players</span><p className="small md-pool">{counts.rookies > 0 && <>{counts.rookies} {source === 'sleeper' ? 'rookies' : 'prospects'}{vetsReady ? ', ' : '. '}</>}{vetsReady
          ? <>{counts.cuts ? `${counts.cuts} likely ${counts.cuts === 1 ? 'cut' : 'cuts'}` : 'no likely cuts'} and {counts.free ? `${counts.free} free ${counts.free === 1 ? 'agent' : 'agents'}` : 'no free agents'}</>
          : 'Likely cuts and free agents need player values, which didn’t load.'}{source === 'prospects' && topRookie && <> <Link to="/players/rookies">Every rookie, with profiles ›</Link></>}</p></div>
        <div className="md-row"><span>Rounds</span><div className="chips" role="group" aria-label="Rounds">{ROUNDS.map((r) => <button key={r} aria-pressed={rounds === r} className={`chip ${rounds === r ? 'on' : ''}`} onClick={() => setRounds(r)}>{r}</button>)}</div></div>
        <div className="md-row"><span>Computer</span><div className="chips" role="group" aria-label="Computer picks">
          <button aria-pressed={surprises === 0} className={`chip ${surprises === 0 ? 'on' : ''}`} onClick={() => setSurprises(0)}>Follows the board</button>
          <button aria-pressed={surprises === 1} className={`chip ${surprises === 1 ? 'on' : ''}`} onClick={() => setSurprises(1)}>Some surprises</button>
          <button aria-pressed={surprises === 2} className={`chip ${surprises === 2 ? 'on' : ''}`} onClick={() => setSurprises(2)}>Chaos</button></div></div>
        {surprises === 2 && <p className="small muted" style={{ margin: '-4px 0 8px' }}>Chaos: only about a third of the computer’s picks are the best player on the board. Teams reach a round or two early, fall for one player, and now and then make a pick nobody saw coming. Reaches are marked as they happen. The class’s No. 1 prospect still goes first.</p>}
        <p className="small muted" style={{ margin: '4px 0 10px' }}>{meName} picks at {mineSlots.length ? mineSlots.map((s) => s.label).join(', ') : 'no slot in these rounds'}{projected ? ' (projected order)' : ''}. Each computer team stays inside the 5-QB, 3-kicker and 3-defense limits, counting its likely keepers.</p>
        <button className="btn" onClick={start} disabled={!pool.length}>Start the mock</button>
      </section>}

      {picks && <div className="md-bar">
        <span className="small">{done ? 'All picks made.' : myNext ? <>Your next pick: <b>{myNext.label}</b>{onClock && myNext.overall > onClock.overall ? `, ${myNext.overall - onClock.overall} away` : ''}</> : 'You have no more picks.'}</span>
        <span className="md-actions">
          {!done && !myTurn && <button className="chip" onClick={skip}>{myNext ? 'Skip to my pick' : 'Finish the draft'}</button>}
          {myTurn && <button className="chip" onClick={autoMine}>Pick for me</button>}
          {myPicks.length > 0 && <button className="chip" onClick={undo}>Undo my last pick</button>}
          <button className="chip" onClick={() => { setRunning(false); setPicks(null); }}>Start over</button>
        </span>
      </div>}

      {picks && !done && picks.length > 0 && board}

      {letter && myPicks.length > 0 && <section className="card pad md-grade">
        <div className="md-letter" aria-label={`Grade ${letter}`}>{letter}</div>
        <div>
          <h3>Your {draftSeason} class</h3>
          {grade ? <p className="small" style={{ margin: '2px 0 8px' }}>{whole(grade.got)} in value, <b>{whole(Math.abs(grade.diff))} {grade.diff >= 0 ? 'more' : 'less'}</b> than those slots would usually get here (the {myPicks.length === 1 ? 'player' : 'players'} ranked at each of your pick numbers).{est && ' Estimates.'}</p>
            : rankGrade && <p className="small" style={{ margin: '2px 0 8px' }}>{Math.abs(rankGrade.avg) < 0.05 ? <>Your players were ranked <b>right at your pick numbers</b>, on average, in the prospect ranking.</> : <>Your players were ranked <b>{Math.abs(rankGrade.avg).toFixed(1)} spots {rankGrade.avg > 0 ? 'better' : 'worse'}</b> than your pick numbers, on average, in the prospect ranking.</>}</p>}
        </div>
      </section>}

      {picks && myPicks.length > 0 && <section>
        <div className="sechead"><h2>{done ? 'Your picks' : 'Your picks so far'}</h2><span className="eyebrow">{meName}</span></div>
        <div className="card" style={{ overflowX: 'auto' }}><table className="tbl missed"><thead><tr><th>Pick</th><th>Player</th>{source !== 'none' && <th className="num">Ranked</th>}{showValues && <th className="num">Value</th>}{(grade || rankGrade) && <th className="num">Vs slot</th>}</tr></thead>
          <tbody>{myPicks.map((p) => { const g = grade?.rows.find((r) => r.overall === p.overall); const rg = rankGrade?.rows.find((r) => r.overall === p.overall); return <tr key={p.overall}><td><b>{p.slot.label}</b></td><td><PName p={p.player} /><small>{p.player.pos} · {where(p.player)}</small></td>{source !== 'none' && <td className="num">{p.player.rookie && p.player.rank ? `#${p.player.rank}` : '—'}</td>}{showValues && <td className="num"><Val p={p.player} est={!!est} /></td>}{g && <td className={`num ${g.diff >= 0 ? 'md-up' : 'md-down'}`}>{g.diff >= 0 ? '+' : '−'}{whole(Math.abs(g.diff))}</td>}{rg && <td className={`num ${rg.diff > 0 ? 'md-up' : rg.diff < 0 ? 'md-down' : 'muted'}`}>{rg.diff > 0 ? `+${rg.diff}` : rg.diff < 0 ? `−${-rg.diff}` : 'even'}</td>}</tr>; })}</tbody></table></div>
      </section>}

      {picks && !done && <section>
        <div className="sechead"><h2>{myTurn ? 'Make your pick' : 'Best available'}</h2><span className="eyebrow">{avail.length} left{kind !== 'all' ? ` · ${KINDS.find(([k]) => k === kind)![1].toLowerCase()}` : ''}{pos !== 'All' ? ` at ${pos}` : ''}</span></div>
        <div className="md-filters">
          <div className="chips" role="tablist" aria-label="Position">{POS.filter((x) => x === 'All' || pool.some((p) => p.pos === x)).map((x) => <button key={x} role="tab" aria-selected={pos === x} className={`chip ${pos === x ? 'on' : ''}`} onClick={() => setPos(x)}>{x}</button>)}</div>
          {kinds.length > 2 && <select aria-label="Show players" value={kind} onChange={(e) => setKind(e.target.value as Kind)}>{kinds.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>}
        </div>
        {myTurn && <div className="notice info md-turn"><b>You’re on the clock at {onClock!.label}.</b> Tap Draft on a player.{qbOver ? ' You already have 5 quarterbacks counting your likely keepers; a 6th would have to go on taxi or IR (D1).' : ''}</div>}
        <div className="card" style={{ overflowX: 'auto' }}><table className="tbl missed md-avail"><thead><tr><th className="num">Rank</th><th>Player</th><th className="md-poscol">Pos</th>{showValues && <th className="num">Value</th>}<th aria-label="Draft" /></tr></thead>
          <tbody>{avail.slice(0, 40).map((p) => <tr key={p.id}><td className="num muted">{p.rookie && p.rank ? p.rank : '—'}</td><td><PName p={p} /><small><span className="md-pin">{p.pos} · </span>{where(p)}{p.lists && p.lists < 2 ? ' · on one list' : ''}</small></td><td className="md-poscol"><span className="tag">{p.pos}</span></td>{showValues && <td className="num"><Val p={p} est={!!est} /></td>}<td className="num"><button className="chip md-take" disabled={!myTurn} onClick={() => take(p)} aria-label={`Draft ${p.name}`}>Draft</button></td></tr>)}
            {!avail.length && <tr><td colSpan={5} className="muted">No players left here.</td></tr>}</tbody></table></div>
      </section>}

      {picks && done && board}

      <details className="emb-how md-foot"><summary>Who’s in the pool, and what they’re worth</summary><p className="small muted">
        {source === 'prospects' && <>Prospects: the site’s blend of {PROSPECTS_SOURCES} rookie rankings ({PROSPECTS_AS_OF}). Players who had announced a return to college or a transfer by {PROSPECTS_CHECKED} are left out; underclassmen still deciding choose in January, so the class will change. {curve.basis === 'rank' ? 'Player values didn’t load, so the computer follows the ranking and the grade uses it too.' : `Prospect values (≈) are estimates: the nth-ranked prospect gets ${curve.basis === 'rookies' ? 'today’s value of the nth most valuable player from last year’s rookie class' : 'the value of the nth pick in past GLDL drafts'}.`} </>}
        {source === 'sleeper' && <>Rookies: players whose first NFL season is {draftSeason}, from Sleeper, with their NFL teams. </>}
        {vetsReady && <>Likely cuts: the Keeper tracker’s guess, each team keeping its best 20 by long-term value within the 5-QB limit (IR and taxi count; kickers and defenses aren’t auto-kept, D2). Free agents: the {FREE_AGENT_COUNT} most valuable players on an NFL team and no GLDL roster. Veterans rated zero (most kickers and defenses) are left out. </>}
        Values: the site’s RosterAudit-based ratings. The order is the <Link to="/draft?tab=order">Draft Central board</Link>{projected ? ', projected until the season and the lottery are final' : ''}. Practice only: nothing is saved or sent to Sleeper.
      </p></details>
    </div>
  );
}

// a prospect's value is an estimate from the curve (≈); veterans' are the site's own ratings
function Val({ p, est }: { p: PoolPlayer; est: boolean }) {
  return p.rookie && est ? <><abbr className="md-est" title="Estimate">≈</abbr>{whole(p.value)}</> : <>{whole(p.value)}</>;
}

function PName({ p }: { p: PoolPlayer }) {
  // an incoming rookie has no Sleeper page yet: his name opens the site's own profile of him (4.3)
  return p.pid ? <Link to={`/explore/player/${p.pid}`}><b>{p.name}</b></Link> : p.rookie && p.id.startsWith('prospect:') ? <Link to={prospectHref(p.name)}><b>{p.name}</b></Link> : <b>{p.name}</b>;
}
