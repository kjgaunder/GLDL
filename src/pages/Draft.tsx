import { plural } from '../lib/format';
import { Fold } from '../components/kit';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLeague } from '../lib/context';
import { useAsync } from '../lib/hooks';
import { sleeper } from '../lib/sleeper';
import { teamPeopleLabel, type SeasonData } from '../lib/model';
import { allEvents } from '../lib/calendar';
import { Countdown, DataStatus, EventRow, People, realError } from '../components/ui';
import { Reveal } from '../components/Reveal';
import { LotteryStage } from '../components/LotteryStage';
import { cryptoRng, exactOdds, keeperCuts, simulateDraw, TRADED_LABEL, type DrawResult } from '../lib/lottery';
import { draftCenter, teamLabelById, type TradedPick } from '../lib/draftCenter';
import { api, backendReady, teamIdFor } from '../lib/backend';
import { fmtDate, fmtTime } from '../lib/time';
import { DraftCapital, LotteryChart, PastFirstRounds, PickTradeActivity, PickValueCurve } from '../components/DraftInsights';
import { useAll, useMoves, usePlayers } from './exploreData';
import { useValues } from './valueData';
import { usePageTab, Related } from '../components/nav';
import { BoardRounds, DraftHub, LotteryMachine, LotteryOdds, PickValues, RoundOneHistory } from './DraftCentral';
import { useMyPerson } from '../lib/gameday';

export function useDraftData() {
  const { current, games, week } = useLeague();
  const cur = current.data;
  const picks = useAsync(() => (cur ? sleeper.tradedPicks(cur.leagueId).then((r) => r.data as TradedPick[]) : Promise.reject(new Error('waiting'))), [cur?.leagueId]);
  const dc = useMemo(() => (cur ? draftCenter(cur, games.data, picks.data ?? [], week) : null), [cur, games.data, picks.data, week]);
  return { cur, picks, dc, games, current };
}

export default function Draft() {
  const { cur, picks, dc, current } = useDraftData();
  const keeperOn = true; // keepers are always on (league decision, Dec 2026)
  const official = useAsync(() => (backendReady && dc ? api.lottery(dc.draftSeason).then((r) => r[0] ?? null) : Promise.resolve(null)), [dc?.draftSeason]);
  const evs = allEvents().filter((e) => ['lottery', 'draft', 'deadline'].includes(e.focus ?? '') && e.id.match(/lottery|draft|keepers/));
  const lotteryEv = evs.find((e) => e.focus === 'lottery' && e.at && e.at > new Date());
  const draftEv = evs.find((e) => e.focus === 'draft' && e.at && e.at > new Date());
  const label = (id: string) => (cur ? teamLabelById(cur.teams, id) : id);
  const odds = dc ? exactOdds(dc.picks) : {};
  const [sim, setSim] = useState<DrawResult[] | null>(null);
  const [stage, setStage] = useState<{ results: DrawResult[]; title: string } | null>(null);
  const drawn = official.data?.status === 'drawn' ? official.data.results ?? null : null;
  const finalOrder = drawn ? dc?.order(drawn.map((r) => r.original_team)) : null;
  const order = finalOrder ?? dc?.projected ?? null;
  const isProjected = !finalOrder && !!order;
  const lotteryProjected = !drawn; // 1.01–1.04 are a projection until the official draw
  const [fOwner, setFOwner] = useState('all'); const [fRound, setFRound] = useState('all'); const [fTraded, setFTraded] = useState(false);
  const owner = (rid: number) => { const t = cur?.teams.find((x) => x.rosterId === rid); return t ? teamPeopleLabel(t.people) : `Roster ${rid}`; };
  const seasons = cur ? [0, 1, 2].map((i) => String(Number(cur.season) + 1 + i)) : [];
  const [tab, tabBar] = usePageTab([{ key: 'hub', label: 'Hub' }, { key: 'lottery', label: 'Lottery' }, { key: 'order', label: 'Board' }, { key: 'capital', label: 'Values' }, { key: 'history', label: 'History' }]);
  const [meP] = useMyPerson();
  const myId = cur ? (() => { const t = cur.teams.find((x) => meP && x.people.includes(meP)); return t ? teamIdFor(t.people) : undefined; })() : undefined;
  const simLottery = () => { if (!dc) return; const r = simulateDraw(dc.picks, cryptoRng); setSim(r); setStage({ results: r, title: 'Practice draw' }); };

  return (
    <>
      {stage && <LotteryStage results={stage.results} title={stage.title} label={label} onClose={() => setStage(null)} />}
      <div className="pagehead"><div><div className="eyebrow">Draft Central</div><h1>{dc ? `${dc.draftSeason} draft` : 'Draft'}</h1></div><DataStatus states={[current]} /></div>
      {tabBar}
      <div className="grid g2">
        <div>
          {tab === 'hub' && cur && dc && <div className="p-pane"><DraftHub cur={cur} dc={dc} order={order} lotteryAt={lotteryEv?.at ?? undefined} lotteryLabel={lotteryEv?.whenLabel} draftLabel={draftEv?.whenLabel} draftCertain={draftEv?.exact} label={label} onSim={simLottery} /></div>}
          {tab === 'lottery' && <>
          {dc && !drawn && <div className="p-pane" style={{ marginBottom: 12 }}><section className="dc-hero"><div><div className="dc-kicker">Official draw</div><h2>Draft lottery</h2><div className="dc-when">{lotteryEv?.whenLabel ?? ''}</div></div><LotteryMachine /></section><LotteryOdds picks={dc.picks} label={label} myId={myId} /></div>}
          {lotteryEv?.at && !drawn && (
            <div className="deadline">
              <div className="eyebrow">Official draft lottery · Super Bowl Sunday</div>
              <h3>{lotteryEv.whenLabel}</h3>
              <Countdown to={lotteryEv.at} />
            </div>
          )}

          <section>
            <div className="sechead"><h2>Lottery odds</h2><span className="eyebrow">{dc ? `${dc.dr.lotteryRule} · ${dc.dr.label}` : 'exact'}</span></div>
            {dc && dc.picks.length === 4 && <LotteryChart picks={dc.picks} odds={odds} label={label} />}
            {dc && dc.picks.length === 4 ? (
              <details className="card pad" style={{ marginTop: 8 }}><summary style={{ cursor: 'pointer', fontWeight: 700 }}>Entry table (base, bonus, exact odds)</summary><div className="tbl-wrap"><table className="tbl">
                <thead><tr><th>Rank</th><th>Pick owner</th><th className="num" title="Entries from overall rank">Base</th><th className="num" title="Toilet Bowl bonus entries">Bonus</th><th className="num">Total</th><th className="num">1.01</th><th className="num hide-m">1.02</th><th className="num hide-m">1.03</th><th className="num hide-m">1.04</th></tr></thead>
                <tbody>{dc.picks.map((p) => (
                  <tr key={p.pick_id}><td className="rk">{p.rank}th</td>
                    <td className="mgr"><b>{label(p.current_team)}</b><span className="sub">{p.traded ? `${label(p.original_team)}’s pick · ${TRADED_LABEL}` : 'Own pick · bonus eligible'}</span></td>
                    <td className="num">{p.base}</td><td className="num">{p.traded ? <span className="muted" title={TRADED_LABEL}>none</span> : p.bonusKnown ? `+${p.bonus}` : <span className="muted">pending</span>}</td><td className="num"><b>{p.entries}</b></td>
                    {odds[p.pick_id].map((o, i) => <td key={i} className={`num ${i ? 'hide-m' : ''}`}>{(o * 100).toFixed(1)}%</td>)}</tr>
                ))}</tbody>
              </table></div></details>
            ) : <div className="card empty">Odds appear once the four non-playoff teams are set.</div>}
            {dc && dc.flags.length > 0 && <ul className="muted" style={{ fontSize: 12.5, paddingLeft: 18 }}>{dc.flags.map((f, i) => <li key={i}>{f}</li>)}</ul>}
            <Fold>Regular-season entries come from overall rank (14 for 10th down to 11 for 7th), plus Toilet Bowl entries (+2 for 7th overall, +1 for 8th). Entries are drawn one at a time for picks 1–4; once a pick is drawn, its remaining entries leave the pool. A traded lottery pick stays at its base entries: no bonus entries can be added to it, and the new owner can’t earn any for it. One manager can win more than one pick.</Fold>
          </section>

          {drawn && dc && (
            <section>
              <div className="sechead"><h2>Official results</h2><span className="eyebrow">Drawn {official.data?.drawn_at ? `${fmtDate(new Date(official.data.drawn_at))} · ${fmtTime(new Date(official.data.drawn_at))} ET` : ''}</span></div>
              <div className="card pad">
                <button className="chip on big" onClick={() => setStage({ results: drawn, title: `${dc.draftSeason} lottery` })} style={{ marginBottom: 12 }}>Watch the reveal</button>
                <Reveal results={drawn} label={label} pool={dc.picks.map((p) => p.current_team)} />
              </div>
              <details className="card pad" style={{ marginTop: 8 }}><summary style={{ cursor: 'pointer', fontWeight: 700 }}>Results receipt</summary>
                <p style={{ fontSize: 13 }}>Inputs locked {official.data?.locked_at ? fmtDate(new Date(official.data.locked_at)) : ''}. Drawn once on the server with secure random numbers; this page replays the saved outcome.</p>
                <table className="tbl"><thead><tr><th>Slot</th><th>Pick</th><th className="num">Entries</th><th className="num">Ticket</th></tr></thead>
                  <tbody>{drawn.map((r) => <tr key={r.slot}><td className="rk">{r.slot}</td><td>{label(r.original_team)}{r.current_team !== r.original_team ? ` → ${label(r.current_team)}` : ''}</td><td className="num">{r.entries}</td><td className="num">{r.ticket} / {r.pool_total}</td></tr>)}</tbody></table>
                {official.data?.flags_cleared_note && <p className="muted" style={{ fontSize: 12.5 }}>Official note: {official.data.flags_cleared_note}</p>}
              </details>
            </section>
          )}
          {official.data?.status === 'locked' && <div className="notice info" style={{ marginTop: 12 }}>The official inputs are locked. The draw has not happened yet.</div>}

          {dc && dc.picks.length === 4 && (
            <section>
              <div className="sechead"><h2>Lottery simulator</h2><span className="tag">just for fun</span></div>
              <div className="card pad">
                <p style={{ marginTop: 0, fontSize: 14 }}>Run as many practice draws as you like. Simulations only illustrate the odds; they can’t prove the official draw was fair, and nothing here is saved.</p>
                <div className="chips">
                  <button className="chip on" onClick={() => { const r = simulateDraw(dc.picks, cryptoRng); setSim(r); setStage({ results: r, title: 'Practice draw' }); }}>{sim ? 'Run another simulation' : 'Simulate a draw'}</button>
                  <button className="chip" onClick={() => setSim(simulateDraw(dc.picks, cryptoRng))}>Quick result</button>
                </div>
                {sim && <div style={{ marginTop: 12 }}><Reveal key={JSON.stringify(sim)} results={sim} label={label} pool={dc.picks.map((p) => p.current_team)} autoStart /></div>}
              </div>
            </section>
          )}

          </>}
          {tab === 'order' && <>
          {order && <div className="p-pane" style={{ marginBottom: 12 }}><BoardRounds order={order} label={label} myId={myId} projected={isProjected || lotteryProjected} lotteryOpen={lotteryProjected} /></div>}
          <section>
            <div className="sechead"><h2>Draft order</h2><span className="eyebrow">{dc?.dr.book === '2026' ? 'E3, F6 · 2026–27 edition' : 'G2'} · seven rounds, linear</span></div>
            {dc?.dr.book === '2026' && <p className="muted" style={{ fontSize: 13, marginTop: 0 }}>Picks 1.05–1.10 follow reverse Championship bracket finish, so the fifth-place game counts. Rounds 2–7 follow reverse final standings. The 2027–28 rulebook changes this from the 2028 draft on.</p>}
            {(isProjected || lotteryProjected) && <p className="muted small" style={{ marginTop: 0 }}><b>Projected</b>{isProjected ? ' from today’s standings' : ''}{lotteryProjected ? '; 1.01–1.04 assume the most likely lottery result (most entries picks first)' : ''}. It becomes exact after the season ends and after the lottery. Owners include every traded pick.</p>}
            {order ? order.map((round, i) => (
              <details key={i} className="rule" open={i === 0}><summary><span className="id">R{i + 1}</span><span className="ti">Round {i + 1}</span></summary>
                <div className="body"><table className="tbl"><tbody>{round.map((p, k) => <tr key={p.pick}><td className="rk">{p.pick}</td><td className="mgr">{p.current === 'TBD' ? <span className="muted">Lottery</span> : <b>{label(p.current)}</b>}</td><td className="muted small">{p.current !== p.original && p.original !== 'TBD' ? `via ${label(p.original)}` : ''}{(isProjected || (lotteryProjected && i === 0 && k < 4)) && <span className="tag tent" style={{ marginLeft: 6 }}>{i === 0 && k < 4 && lotteryProjected ? 'lottery guess' : 'projected'}</span>}</td></tr>)}</tbody></table></div>
              </details>
            )) : <div className="card empty">The full order appears once the postseason has final placements.</div>}
          </section>

          {picks.data && cur && <PicksOwned cur={cur} traded={picks.data} seasons={seasons} order={order} />}

          <section>
            <div className="sechead"><h2>Future pick ownership</h2><span className="eyebrow">Traded picks from Sleeper</span></div>
            {realError(picks) && <div className="card empty">Traded picks unavailable right now.</div>}
            <div className="chips" style={{ alignItems: 'center', marginBottom: 6 }}>
              <select aria-label="Owner" value={fOwner} onChange={(e) => setFOwner(e.target.value)}><option value="all">Every team</option>{cur?.teams.map((t) => <option key={t.rosterId} value={t.rosterId}>{teamPeopleLabel(t.people)}</option>)}</select>
              <select aria-label="Round" value={fRound} onChange={(e) => setFRound(e.target.value)}><option value="all">All rounds</option>{[1, 2, 3, 4, 5, 6, 7].map((r) => <option key={r} value={r}>Round {r}</option>)}</select>
              <label className="mono" style={{ fontSize: 12 }}><input type="checkbox" checked={fTraded} onChange={(e) => setFTraded(e.target.checked)} /> Traded picks only</label>
            </div>
            {picks.data && cur && seasons.map((s) => {
              // Every pick for the season: original team and current owner (traded picks from Sleeper).
              const all = cur.teams.flatMap((t) => [1, 2, 3, 4, 5, 6, 7].map((round) => { const tp = picks.data!.find((p) => p.season === s && p.round === round && p.roster_id === t.rosterId); return { round, roster_id: t.rosterId, owner_id: tp ? tp.owner_id : t.rosterId }; }));
              const onlyTraded = fTraded || (fOwner === 'all' && fRound === 'all'); // unfiltered view lists just the traded picks
              const shownPicks = all.filter((p) => (fRound === 'all' || p.round === Number(fRound)) && (fOwner === 'all' || p.owner_id === Number(fOwner)) && (!onlyTraded || p.owner_id !== p.roster_id));
              const traded = all.filter((p) => p.owner_id !== p.roster_id).length;
              return (
                <details key={s} className="rule" open={fOwner !== 'all' || fRound !== 'all'}>
                  <summary><span className="id">{s}</span><span className="ti">{traded} traded pick{traded === 1 ? '' : 's'}{fOwner !== 'all' ? ` · ${shownPicks.length} owned by ${owner(Number(fOwner))}` : ''}</span></summary>
                  <div className="body">{shownPicks.length ? <table className="tbl"><thead><tr><th>Round</th><th>Original team</th><th>Current owner</th></tr></thead>
                    <tbody>{shownPicks.sort((a, b) => a.round - b.round || a.roster_id - b.roster_id).map((p, i) => <tr key={i}><td className="rk">{p.round}</td><td>{owner(p.roster_id)}</td><td className="mgr">{owner(p.owner_id)}{p.owner_id !== p.roster_id && <span className="tag" style={{ marginLeft: 6 }}>traded</span>}</td></tr>)}</tbody></table>
                    : <div className="empty">{fOwner === 'all' && fRound === 'all' ? `Every ${s} pick is with its original team.` : 'No picks match these filters.'}</div>}</div>
                </details>
              );
            })}
          </section>
          </>}
          {tab === 'capital' && cur && <><div className="p-pane" style={{ marginBottom: 12 }}><PickValues cur={cur} /></div><DraftDepth cur={cur} /></>}
          {tab === 'history' && cur && <><div className="p-pane" style={{ marginBottom: 12 }}><RoundOneHistory /></div><DraftHistory cur={cur} /></>}
        </div>
        <aside className="grid" style={{ alignContent: 'start' }}>
          {draftEv?.at && <div className="deadline"><div className="eyebrow">Draft countdown</div><h3>{draftEv.whenLabel}</h3><Countdown to={draftEv.at} /></div>}
          <section className="card pad"><h3>Draft dates</h3>{evs.map((e) => <EventRow key={e.id} e={e} />)}</section>
          {keeperOn && cur && <KeeperTracker />}
          <section className="card pad">
            <h3>Live draft (G3)</h3>
            <p style={{ fontSize: 13.5 }}>Two minutes per pick; a timed-out pick swaps with the next one. The first ten picks go on cards to a League Official; the rest are made in Sleeper. Drafting itself stays in Sleeper.</p>
            <Link to="/rules/G3" className="eyebrow">G3 ›</Link>
          </section>
        </aside>
      </div>
    </>
  );
}

function DraftDepth({ cur }: { cur: SeasonData }) {
  const all = useAll(); const moves = useMoves(all.data);
  return (
    <>
      <section><div className="sechead"><h2>Draft capital</h2><span className="eyebrow">Next three drafts · tap a team</span></div><DraftCapital cur={cur} /></section>
      <section><div className="sechead"><h2>What a pick is worth</h2><span className="eyebrow">By slot</span></div><PickValueCurve cur={cur} /></section>
      <section><div className="sechead"><h2>Pick trading</h2><span className="eyebrow">Since 2022</span></div>{moves.data ? <PickTradeActivity cur={cur} events={moves.data.events} /> : <div className="card empty">Loading trades…</div>}</section>
    </>
  );
}

function DraftHistory({ cur }: { cur: SeasonData }) {
  const all = useAll(); const moves = useMoves(all.data); const players = usePlayers(); const V = useValues();
  return (
    <>
      <section><div className="sechead"><h2>Past first rounds</h2><span className="eyebrow">What they're worth now</span></div>
        {moves.data ? <PastFirstRounds cur={cur} events={moves.data.events} vals={V.vals as never} players={players.data as never} /> : <div className="card empty">Loading drafts…</div>}</section>
      <Related items={[{ to: '/explore/drafts', title: 'Draft classes', sub: 'Every pick, grades, steals and busts' }, { to: '/rules/G1', title: 'Lottery rules', sub: 'G1' }, { to: '/trade-lab', title: 'Trade calculator', sub: 'Price a pick' }]} />
    </>
  );
}

function PicksOwned({ cur, traded, seasons, order }: { cur: SeasonData; traded: TradedPick[]; seasons: string[]; order?: { pick: string; original: string; current: string }[][] | null }) {
  const [round, setRound] = useState<number | 'all'>('all');
  const ord = (r: number) => ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th'][r - 1];
  const name = (rid: number) => teamPeopleLabel(cur.teams.find((t) => t.rosterId === rid)?.people ?? []);
  const ownerOf = (s: string, r: number, rid: number) => traded.find((p) => p.season === s && p.round === r && p.roster_id === rid)?.owner_id ?? rid;
  const all = seasons.flatMap((s) => cur.teams.flatMap((o) => [1, 2, 3, 4, 5, 6, 7].map((r) => ({ s, r, orig: o.rosterId, owner: ownerOf(s, r, o.rosterId) }))));
  // next draft's projected slot for each original team (worst record picks first in later years)
  const slotNext = (s: string, r: number, orig: number) => {
    if (s === seasons[0] && order?.[r - 1]) { const t = cur.teams.find((x) => x.rosterId === orig); const i = order[r - 1].findIndex((p) => t && p.original === teamIdFor(t.people)); if (i >= 0) return i + 1; }
    const t = cur.teams.find((x) => x.rosterId === orig)!; return 100 + t.wins * 10 - t.losses;
  };
  return (
    <section>
      <div className="sechead"><h2>Picks owned</h2><span className="eyebrow">Next three drafts</span></div>
      <div className="chips" role="tablist" aria-label="Round" style={{ marginBottom: 6 }}>
        <button role="tab" aria-selected={round === 'all'} className={`chip ${round === 'all' ? 'on' : ''}`} onClick={() => setRound('all')}>By team</button>
        {[1, 2, 3, 4, 5, 6, 7].map((r) => <button key={r} role="tab" aria-selected={round === r} className={`chip ${round === r ? 'on' : ''}`} onClick={() => setRound(r)}>{ord(r)} round</button>)}
      </div>
      {round === 'all' ? <>
        <div className="tbl-wrap card"><table className="tbl picks-owned">
          <thead><tr><th>Team</th>{[1, 2, 3, 4, 5, 6, 7].map((r) => <th key={r} className="num">{ord(r)}s</th>)}<th className="num">Total</th>{seasons.map((s) => <th key={s} className="hide-m">{s}</th>)}</tr></thead>
          <tbody>{cur.teams.map((t) => {
            const mine = all.filter((p) => p.owner === t.rosterId);
            return <tr key={t.rosterId}><td className="mgr">{teamPeopleLabel(t.people)}</td>
              {[1, 2, 3, 4, 5, 6, 7].map((r) => { const n = mine.filter((p) => p.r === r).length; return <td key={r} className={`num ${n > 3 ? 'pk-in' : n < 3 ? 'muted' : ''}`}>{n}</td>; })}
              <td className="num"><b>{mine.length}</b></td>
              {seasons.map((s) => <td key={s} className="small hide-m">{mine.filter((p) => p.s === s).sort((a, b) => a.r - b.r).map((p, k, arr) => <span key={k} className={p.orig !== t.rosterId ? 'pk-in' : ''} title={p.orig !== t.rosterId ? `${name(p.orig)}’s pick` : 'Own pick'}>{ord(p.r)}{p.orig !== t.rosterId ? '*' : ''}{k < arr.length - 1 ? ', ' : ''}</span>)}</td>)}
            </tr>;
          })}</tbody>
        </table></div>
        <p className="muted small">Counts are across the next three drafts (three of each is normal). Tap a column header to sort, e.g. by most 1sts. * acquired from another team.</p>
      </> : <>
        <div className="grid g3e">{seasons.map((s) => (
          <div key={s} className="card pad">
            <h3 style={{ margin: '0 0 6px' }}>{s} · {ord(round)} round</h3>
            {all.filter((p) => p.s === s && p.r === round).sort((a, b) => slotNext(s, round, a.orig) - slotNext(s, round, b.orig)).map((p, k) => (
              <div key={k} className="ev"><div className="what"><b>{name(p.owner)}</b>{p.owner !== p.orig && <span className="muted small"> · via {name(p.orig)}</span>}</div>{s === seasons[0] && slotNext(s, round, p.orig) < 100 && <span className="mono small">{round}.{String(slotNext(s, round, p.orig)).padStart(2, '0')} proj.</span>}</div>
            ))}
          </div>
        ))}</div>
        <p className="muted small">Next year’s picks are in projected order; later years are listed worst record first (a rough guide only).</p>
      </>}
    </section>
  );
}

function KeeperTracker() {
  const { current } = useLeague();
  const cur = current.data!;
  const rows = cur.rosters.map((r) => { const t = cur.teams.find((x) => x.rosterId === r.roster_id)!; return { t, ...keeperCuts((r.players ?? []).length, (r.reserve ?? []).length) }; }).sort((a, b) => b.cuts - a.cuts);
  const hasPlayers = cur.rosters.some((r) => (r.players ?? []).length);
  return (
    <section className="card pad">
      <h3>Keeper tracker</h3>
      <p className="muted" style={{ fontSize: 12.5, marginTop: 4 }}>Keep up to 20 by June 30, 11:59 PM ET (<Link to="/rules/D2">D2</Link>). IR players are returned to the roster and count.</p>
      {hasPlayers ? rows.map(({ t, total, ir, cuts }) => (
        <div key={t.key} className="ev"><div><div className="what" style={{ fontSize: 14 }}><People ids={t.people} plain /></div><div className="when">{plural(total, 'player')}{ir ? ` incl. ${ir} on IR` : ''}</div></div><div className="mono" style={{ color: cuts ? 'var(--red-ink)' : 'var(--ok-ink)' }}>{cuts ? `cut ${cuts}` : 'OK'}</div></div>
      )) : <div className="empty">Roster sizes load from Sleeper.</div>}
    </section>
  );
}
