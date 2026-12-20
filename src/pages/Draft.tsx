import { Fold } from '../components/kit';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLeague } from '../lib/context';
import { useAsync } from '../lib/hooks';
import { sleeper } from '../lib/sleeper';
import { teamPeopleLabel } from '../lib/model';
import { allEvents } from '../lib/calendar';
import { Countdown, DataStatus, EventRow, People, realError } from '../components/ui';
import { Reveal } from '../components/Reveal';
import { LotteryStage } from '../components/LotteryStage';
import { cryptoRng, exactOdds, keeperCuts, simulateDraw, TRADED_LABEL, type DrawResult } from '../lib/lottery';
import { draftCenter, teamLabelById, type TradedPick } from '../lib/draftCenter';
import { api, backendReady } from '../lib/backend';
import { fmtDate, fmtTime } from '../lib/time';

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
  const finalOrder = dc?.order(drawn ? drawn.map((r) => r.original_team) : undefined);
  const order = finalOrder ?? dc?.projected ?? null;
  const isProjected = !finalOrder && !!order;
  const [fOwner, setFOwner] = useState('all'); const [fRound, setFRound] = useState('all'); const [fTraded, setFTraded] = useState(false);
  const owner = (rid: number) => { const t = cur?.teams.find((x) => x.rosterId === rid); return t ? teamPeopleLabel(t.people) : `Roster ${rid}`; };
  const seasons = cur ? [0, 1, 2].map((i) => String(Number(cur.season) + 1 + i)) : [];

  return (
    <>
      {stage && <LotteryStage results={stage.results} title={stage.title} label={label} onClose={() => setStage(null)} />}
      <div className="pagehead"><div><div className="eyebrow">Draft Center</div><h1>{dc ? `${dc.draftSeason} draft` : 'Draft'}</h1></div><DataStatus states={[current]} /></div>
      <div className="grid g2">
        <div>
          {lotteryEv?.at && !drawn && (
            <div className="deadline">
              <div className="eyebrow">Official draft lottery · Super Bowl Sunday</div>
              <h3>{lotteryEv.whenLabel}</h3>
              <Countdown to={lotteryEv.at} />
            </div>
          )}

          <section>
            <div className="sechead"><h2>Lottery odds</h2><span className="eyebrow">{dc ? `${dc.dr.lotteryRule} · ${dc.dr.label}` : 'exact'}</span></div>
            {dc && dc.picks.length === 4 ? (
              <div className="tbl-wrap card"><table className="tbl">
                <thead><tr><th>Rank</th><th>Original owner</th><th className="hide-m">Current owner</th><th className="num" title="Entries from overall rank">Base</th><th className="num" title="Toilet Bowl bonus entries">Bonus</th><th className="num">Total</th><th className="num">1.01</th><th className="num hide-m">1.02</th><th className="num hide-m">1.03</th><th className="num hide-m">1.04</th></tr></thead>
                <tbody>{dc.picks.map((p) => (
                  <tr key={p.pick_id}><td className="rk">{p.rank}th</td>
                    <td className="mgr">{label(p.original_team)}<span className="sub">{p.traded ? TRADED_LABEL : 'Bonus eligible'}{p.traded && <span className="show-m"> · now {label(p.current_team)}</span>}</span></td>
                    <td className="hide-m">{p.traded ? <b>{label(p.current_team)}</b> : <span className="muted">same</span>}</td>
                    <td className="num">{p.base}</td><td className="num">{p.traded ? <span className="muted" title={TRADED_LABEL}>none</span> : p.bonusKnown ? `+${p.bonus}` : <span className="muted">pending</span>}</td><td className="num"><b>{p.entries}</b></td>
                    {odds[p.pick_id].map((o, i) => <td key={i} className={`num ${i ? 'hide-m' : ''}`}>{(o * 100).toFixed(1)}%</td>)}</tr>
                ))}</tbody>
              </table></div>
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

          <section>
            <div className="sechead"><h2>Draft order</h2><span className="eyebrow">{dc?.dr.book === '2026' ? 'E3, F6 · 2026–27 edition' : 'G2'} · seven rounds, linear</span></div>
            {dc?.dr.book === '2026' && <p className="muted" style={{ fontSize: 13, marginTop: 0 }}>Picks 1.05–1.10 follow reverse Championship bracket finish, so the fifth-place game counts. Rounds 2–7 follow reverse final standings. The 2027–28 rulebook changes this from the 2028 draft on.</p>}
            {isProjected && <div className="notice info" style={{ marginBottom: 8 }}><b>Projected.</b> Placements aren’t final yet, so this order uses today’s standings: playoff teams by overall record, then the rest. Picks 1.01–1.04 are decided by the lottery. Current owners include every traded pick Sleeper reports.</div>}
            {order ? order.map((round, i) => (
              <details key={i} className="rule" open={i === 0}><summary><span className="id">R{i + 1}</span><span className="ti">Round {i + 1}</span></summary>
                <div className="body"><table className="tbl"><tbody>{round.map((p) => <tr key={p.pick}><td className="rk">{p.pick}</td><td className="mgr">{p.current === 'TBD' ? <span className="muted">Lottery</span> : label(p.current)}</td><td className="muted">{p.current !== p.original && p.original !== 'TBD' ? `via ${label(p.original)}` : ''}{isProjected && <span className="tag tent" style={{ marginLeft: 6 }}>projected</span>}</td></tr>)}</tbody></table></div>
              </details>
            )) : <div className="card empty">The full order appears once the postseason has final placements.</div>}
          </section>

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
        <div key={t.key} className="ev"><div><div className="what" style={{ fontSize: 14 }}><People ids={t.people} plain /></div><div className="when">{total} players{ir ? ` incl. ${ir} on IR` : ''}</div></div><div className="mono" style={{ color: cuts ? 'var(--s5)' : 'var(--ok)' }}>{cuts ? `cut ${cuts}` : 'OK'}</div></div>
      )) : <div className="empty">Roster sizes load from Sleeper.</div>}
    </section>
  );
}
