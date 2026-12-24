// Trade block (Dec 2026): each team lists the players it would move and what it's looking for, and everyone can
// see every list. Lists are the owners' own words and picks; trades themselves still happen in Sleeper.
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useLeague } from '../lib/context';
import { useAuth } from '../lib/auth';
import { useMyPerson } from '../lib/gameday';
import { isFixtureMode } from '../lib/fixtures';
import { backendReady, teamIdFor } from '../lib/backend';
import { teamPeopleLabel, type Team } from '../lib/model';
import { playerName } from '../lib/allData';
import { whole } from '../lib/format';
import { fmtDate, relTime } from '../lib/time';
import { DataStatus } from '../components/ui';
import { Skeleton } from '../components/kit';
import { Embedded, Related } from '../components/nav';
import { NotConnected } from './Owners';
import { useValues } from './valueData';
import { MAX_KEEP, saveTradeBlock, useTradeBlocks, WANTS } from '../lib/useTradeBlocks';
import { rosterSet, stillOffered } from '../components/TradeBlockBits';
import type { TradeBlockRow } from '../lib/backend';
import { calcHref, finderHref } from '../lib/tradeLinks';

const Expendables = lazy(() => import('./Expendables'));
const POS_ORDER = ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'];
// the trade calculator with this player moving to you (same link format as the Trade finder's)
const tryLink = (me: number, them: number, pid: string) => calcHref({ teams: `${me},${them}`, m: `player:${pid}~${me}` });
const MAX_OFFER = 20, MAX_NOTE = 280;

export default function TradeBlock() {
  const { current } = useLeague();
  const cur = current.data;
  const { member } = useAuth();
  const [myPerson] = useMyPerson();
  const preview = isFixtureMode();
  const V = useValues();
  const B = useTradeBlocks();
  const loc = useLocation();
  const [pos, setPos] = useState('All');
  const [want, setWant] = useState('');
  const mine: Team | undefined = cur?.teams.find((t) => (preview ? !!myPerson && t.people.includes(myPerson as never) : !!member?.team_id && teamIdFor(t.people) === member.team_id));
  const posOf = (pid: string) => V.vals?.get(pid)?.pos ?? V.players.data?.[pid]?.position ?? (/^[A-Z]{2,3}$/.test(pid) ? 'DEF' : '');
  const valOf = (pid: string) => V.vals?.get(pid)?.value;
  const name = (pid: string) => playerName(V.players.data, pid);

  // jump to a team's block from a link (#block-team)
  useEffect(() => { const id = loc.hash.slice(1); if (id && B.ready) setTimeout(() => document.getElementById(id)?.scrollIntoView({ block: 'start' }), 60); }, [loc.hash, B.ready]);

  if (!preview && !backendReady) return <><Head /><NotConnected what="The trade block" /></>;
  if (!cur) return <><Head /><Skeleton rows={4} /></>;
  const blocks = B.rows.map((b) => ({ b, t: cur.teams.find((t) => teamIdFor(t.people) === b.team_id) })).filter((x): x is { b: TradeBlockRow; t: Team } => !!x.t)
    .map((x) => ({ ...x, offered: stillOffered(x.b.offering, rosterSet(cur, x.t.rosterId)), kept: stillOffered(x.b.keeping ?? [], rosterSet(cur, x.t.rosterId)) }))
    .sort((a, b) => b.b.updated_at.localeCompare(a.b.updated_at));
  const myBlock = mine ? blocks.find((x) => x.t.rosterId === mine.rosterId) : undefined;
  const shown = blocks.filter((x) => (!want || x.b.wants.includes(want) || (want === 'Picks' && x.b.picks)) && (pos === 'All' || x.offered.some((pid) => posOf(pid) === pos)));
  const without = cur.teams.filter((t) => !blocks.some((x) => x.t.rosterId === t.rosterId));
  const listed = blocks.reduce((s, x) => s + x.offered.length, 0);

  return (
    <>
      <Head states={[current]} />
      <p className="small" style={{ marginTop: 0 }}>Who each team would move, who it won’t, and what it wants, in the owners’ own words, then <a href="#spare" onClick={(e) => { e.preventDefault(); document.getElementById('spare')?.scrollIntoView({ behavior: 'smooth' }); }}>who each team can spare</a> by the numbers. Nothing here is an offer, and trades still happen in Sleeper.</p>
      {B.missing && <div className="notice info">The trade block needs the league database’s update 8. Once an official runs it, lists save here for everyone.</div>}
      {!preview && B.ready && B.rows.length > 0 && B.rows.every((r) => r.keeping === undefined) && <div className="notice info">The “won’t trade” list needs the league database’s update 9. Until an official runs it, blocks save as before and that list doesn’t.</div>}
      {preview && <div className="notice info">Preview: your block is saved only in this browser. On the league site it saves to the league database for every owner to see.</div>}

      <div className="tb-stats"><div><b>{blocks.length}</b><span>{blocks.length === 1 ? 'team has a block' : 'teams have a block'}</span></div><div><b>{listed}</b><span>players listed</span></div><div><b>{blocks.filter((x) => x.b.picks).length}</b><span>open to moving picks</span></div><div><b>{blocks.reduce((n, x) => n + x.kept.length, 0)}</b><span>not for trade</span></div></div>

      {mine && B.missing ? null : mine ? (B.ready ? <BlockEditor key={mine.rosterId} team={mine} block={myBlock?.b} roster={[...rosterSet(cur, mine.rosterId)]} name={name} posOf={posOf} valOf={valOf} /> : <Skeleton rows={2} />)
        : !B.missing && <div className="card pad small">{preview ? <>Choose your team with <b>My team</b> at the top to make your block.</> : member ? 'Your account isn’t linked to a team, so you can read every block but not make one.' : <><Link to="/signin">Sign in</Link> to list your players. Guests can read every block.</>}</div>}

      <section>
        <div className="sechead"><h2>Around the league</h2><span className="eyebrow">Newest first</span></div>
        {blocks.length > 0 && <div className="chips" role="tablist" aria-label="Position offered" style={{ marginBottom: 6 }}>
          {['All', ...POS_ORDER].map((x) => <button key={x} role="tab" aria-selected={pos === x} className={`chip ${pos === x ? 'on' : ''}`} onClick={() => setPos(x)}>{x === 'All' ? 'Any position' : x}</button>)}
          <select aria-label="Filter by what teams want" value={want} onChange={(e) => setWant(e.target.value)}><option value="">Looking for anything</option>{WANTS.map((w) => <option key={w} value={w}>Wants {w}</option>)}</select>
        </div>}
        {!B.ready ? <Skeleton rows={3} /> : !blocks.length ? <div className="card empty">No team has a block yet.{mine ? ' Yours can be the first.' : ''}</div>
          : !shown.length ? <div className="card empty">No block matches these filters.</div>
          : <div className="grid g2">{shown.map(({ b, t, offered, kept }) => (
            <article key={b.team_id} id={`block-${b.team_id}`} className={`card pad tb-card ${mine && t.rosterId === mine.rosterId ? 'mine' : ''}`}>
              <div className="tb-head"><Link to={`/team/${cur.season}/${t.rosterId}`}><b>{teamPeopleLabel(t.people)}</b></Link><span className="small muted">Updated {relTime(new Date(), new Date(b.updated_at))}</span></div>
              {offered.length > 0 ? <ul className="tb-list">{offered.filter((pid) => pos === 'All' || posOf(pid) === pos).concat(pos === 'All' ? [] : offered.filter((pid) => posOf(pid) !== pos)).map((pid) => (
                <li key={pid} className={pos !== 'All' && posOf(pid) !== pos ? 'dim' : ''}>
                  <span className="tb-pos">{posOf(pid) || '—'}</span>
                  <span className="tb-name"><Link to={`/explore/player/${pid}`}>{name(pid)}</Link><small>{V.players.data?.[pid]?.team ?? (/^[A-Z]{2,3}$/.test(pid) ? pid : 'Free agent')}</small></span>
                  <span className="tb-val">{valOf(pid) != null ? whole(valOf(pid)!) : '—'}</span>
                  {mine && mine.rosterId !== t.rosterId && <Link className="tb-go" to={tryLink(mine.rosterId, t.rosterId, pid)} aria-label={`Try a trade for ${name(pid)}`}>Try a trade</Link>}
                </li>))}</ul>
                : <p className="small muted" style={{ margin: '6px 0' }}>{b.offering.length ? 'Everyone listed has since left this roster.' : 'No players on the block.'}</p>}
              {kept.length > 0 && <div className="tb-keep"><span className="small"><b>Not for trade</b></span>{kept.map((pid) => <Link key={pid} className="tag" to={`/explore/player/${pid}`}>{name(pid)}</Link>)}</div>}
              {offered.length < b.offering.length && offered.length > 0 && <p className="small muted" style={{ margin: '2px 0 6px' }}>{b.offering.length - offered.length} listed {b.offering.length - offered.length === 1 ? 'player has' : 'players have'} since left this roster.</p>}
              {(b.wants.length > 0 || b.picks) && <div className="tb-wants"><span className="small">Looking for</span>{b.wants.map((w) => <span key={w} className="tag">{w}</span>)}{b.picks && <span className="tag gold">Open to moving picks</span>}</div>}
              {b.note && <p className="tb-note">“{b.note}”</p>}
              {mine && mine.rosterId !== t.rosterId && <MatchLine mine={myBlock?.offered ?? []} wants={b.wants} posOf={posOf} />}
            </article>))}</div>}
        {B.ready && without.length > 0 && blocks.length > 0 && <p className="small muted">No block yet: {without.map((t) => teamPeopleLabel(t.people)).join(', ')}.</p>}
      </section>
      <p className="small muted">Values: the site’s RosterAudit-based ratings (estimates). “Try a trade” opens the trade calculator with that player moving to you.</p>
      {/* The Expendables (Dec 2026): the numbers' side of the same question, on the same page */}
      <section id="spare" className="jump-target tb-spare">
        <div className="sechead"><h2>Who each team can spare</h2><span className="eyebrow">The Expendables</span></div>
        <p className="small" style={{ marginTop: 0 }}>Players who add little to their own team but would help another one, from the site’s values and this season’s lineups: the numbers’ picks, not offers anyone has made. A tag marks players their owner has also listed above.</p>
        <Embedded name="exp" tabs><Suspense fallback={<Skeleton rows={4} />}><Expendables /></Suspense></Embedded>
      </section>
      <Related items={[{ to: finderHref(), title: 'Trade finder', sub: 'Packages that fit both teams' }, { to: '/explore/trades?tab=partners', title: 'Trade partners', sub: 'Who trades with whom' }, { to: calcHref(), title: 'Trade calculator', sub: 'Test any trade' }]} />
    </>
  );
}

function Head({ states }: { states?: Parameters<typeof DataStatus>[0]['states'] }) {
  return <div className="pagehead"><div><div className="eyebrow">Front Office</div><h1>Trade block</h1></div>{states && <DataStatus states={states} />}</div>;
}

/** "Your block has a WR they want": a team wants a position you're offering. */
function MatchLine({ mine, wants, posOf }: { mine: string[]; wants: string[]; posOf: (pid: string) => string }) {
  const hits = [...new Set(mine.map(posOf).filter((p) => wants.includes(p)))];
  return hits.length ? <p className="small tb-match">Your block has {hits.length === 1 ? `a ${hits[0]}` : hits.join(' and ')} they want.</p> : null;
}

function BlockEditor({ team, block, roster, name, posOf, valOf }: { team: Team; block?: TradeBlockRow; roster: string[]; name: (pid: string) => string; posOf: (pid: string) => string; valOf: (pid: string) => number | undefined }) {
  const [offer, setOffer] = useState<string[]>(() => (block?.offering ?? []).filter((pid) => roster.includes(pid)));
  const [wants, setWants] = useState<string[]>(block?.wants ?? []);
  const [picks, setPicks] = useState(block?.picks ?? false);
  const [note, setNote] = useState(block?.note ?? '');
  const [keep, setKeep] = useState<string[]>(() => (block?.keeping ?? []).filter((pid) => roster.includes(pid)));
  const [mode, setMode] = useState<'move' | 'keep'>('move');
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [err, setErr] = useState('');
  const groups = useMemo(() => POS_ORDER.map((p) => ({ p, ids: roster.filter((pid) => posOf(pid) === p).sort((a, b) => (valOf(b) ?? -1) - (valOf(a) ?? -1)) })).filter((g) => g.ids.length), [roster, posOf, valOf]);
  const other = roster.filter((pid) => !POS_ORDER.includes(posOf(pid)));
  // a player is on one list or neither: putting him on one takes him off the other
  const toggle = (pid: string) => { if (!offer.includes(pid) && offer.length >= MAX_OFFER) return; setOffer((o) => (o.includes(pid) ? o.filter((x) => x !== pid) : [...o, pid])); setKeep((k) => k.filter((x) => x !== pid)); };
  const toggleKeep = (pid: string) => { if (!keep.includes(pid) && keep.length >= MAX_KEEP) return; setKeep((k) => (k.includes(pid) ? k.filter((x) => x !== pid) : [...k, pid])); setOffer((o) => o.filter((x) => x !== pid)); };
  const flip = (w: string) => setWants((x) => (x.includes(w) ? x.filter((y) => y !== w) : [...x, w]));
  const dirty = JSON.stringify([offer, wants, picks, note.trim(), keep]) !== JSON.stringify([(block?.offering ?? []).filter((pid) => roster.includes(pid)), block?.wants ?? [], block?.picks ?? false, block?.note ?? '', (block?.keeping ?? []).filter((pid) => roster.includes(pid))]);
  const save = async (clear = false) => {
    setState('saving'); setErr('');
    try {
      if (clear) { setOffer([]); setWants([]); setPicks(false); setNote(''); setKeep([]); }
      const got = await saveTradeBlock(teamIdFor(team.people), clear ? [] : offer, clear ? [] : WANTS.filter((w) => wants.includes(w)), clear ? false : picks, clear ? null : note, clear ? [] : keep);
      if (got === 'no-keep') { setState('error'); setErr('Your block saved, but the not-for-trade list needs the league database’s update 9 first. An official can run it from the Commissioner’s Office.'); } else setState('saved');
    } catch (e) { setState('error'); setErr((e as Error).message || 'The block didn’t save.'); }
  };
  return (
    <section className="card pad tb-edit">
      <div className="ms-head"><h3>Your block</h3><span className="small muted">{teamPeopleLabel(team.people)}{block ? ` · saved ${fmtDate(new Date(block.updated_at), { month: 'short', day: 'numeric' })}` : ''}</span></div>
      <div className="tb-mode" role="group" aria-label="What a tap does">
        <span className="small">Tap a player to mark him</span>
        <button type="button" aria-pressed={mode === 'move'} className={`chip ${mode === 'move' ? 'on' : ''}`} onClick={() => setMode('move')}>Would move <span className="muted">{offer.length}/{MAX_OFFER}</span></button>
        <button type="button" aria-pressed={mode === 'keep'} className={`chip keep ${mode === 'keep' ? 'on' : ''}`} onClick={() => setMode('keep')}>Won’t trade <span className="muted">{keep.length}/{MAX_KEEP}</span></button>
      </div>
      <p className="small muted" style={{ margin: '0 0 8px' }}>{mode === 'move' ? 'Players you’d listen to offers on. Everyone sees them on your block.' : 'Your untradeables. Everyone sees them as “Not for trade”, and the trade finder stops suggesting them.'}</p>
      {!roster.length ? <p className="small muted">Your roster loads from Sleeper.</p> : <div className="tb-groups">{[...groups, ...(other.length ? [{ p: 'Other', ids: other }] : [])].map((g) => (
        <div key={g.p} className="tb-group"><span className="tb-gl">{g.p}</span><div className="chips">{g.ids.map((pid) => { const st = offer.includes(pid) ? 'move' : keep.includes(pid) ? 'keep' : '';
          return <button key={pid} type="button" aria-pressed={st === mode} aria-label={`${name(pid)}${st === 'move' ? ', on your block' : st === 'keep' ? ', not for trade' : ''}`} className={`chip ${st === 'move' ? 'on' : st === 'keep' ? 'keep on' : ''}`} onClick={() => (mode === 'move' ? toggle(pid) : toggleKeep(pid))}>{name(pid)}{st === 'keep' ? <small className="tb-cv">not for trade</small> : valOf(pid) != null && <small className="tb-cv">{whole(valOf(pid)!)}</small>}</button>; })}</div></div>
      ))}</div>}
      <h4>Looking for</h4>
      <div className="chips" role="group" aria-label="What you’re looking for">{WANTS.map((w) => <button key={w} aria-pressed={wants.includes(w)} className={`chip ${wants.includes(w) ? 'on' : ''}`} onClick={() => flip(w)}>{w}</button>)}</div>
      <label className="tb-check"><input type="checkbox" checked={picks} onChange={(e) => setPicks(e.target.checked)} /> Open to moving draft picks</label>
      <label className="tb-notel"><span>Note <span className="muted small">({note.length}/{MAX_NOTE})</span></span>
        <textarea value={note} maxLength={MAX_NOTE} rows={2} onChange={(e) => setNote(e.target.value)} placeholder="Anything the other owners should know, like what you'd want back" /></label>
      <div className="tb-actions">
        <button className="btn" onClick={() => save()} disabled={state === 'saving' || !dirty}>{state === 'saving' ? 'Saving…' : 'Save my block'}</button>
        {block && <button className="btn ghost" onClick={() => save(true)} disabled={state === 'saving'}>Clear both lists</button>}
        <span className="small" aria-live="polite">{state === 'saved' && !dirty ? 'Saved.' : state === 'error' ? err : ''}</span>
      </div>
    </section>
  );
}
