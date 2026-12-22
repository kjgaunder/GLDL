// Draft Central pieces: Hub, the 1.01 odds table and "your pick" odds, the round-by-round board,
// pick values by year and a league comparison, and the Round 1 history highlight. Built on the site's
// lottery rules (lib/lottery), draft order (lib/draftCenter), pick values (TradeLab assets) and keeper cuts.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { exactOdds, keeperCuts, type LotteryPick } from '../lib/lottery';
import { teamIdFor } from '../lib/backend';
import { teamPeopleLabel, type SeasonData } from '../lib/model';
import { useMyPerson } from '../lib/gameday';
import { useAssets } from './TradeLab';
import { usePickRows } from './DraftHindsight';
import { playerName } from '../lib/allData';
import { whole } from '../lib/format';
import { Countdown } from '../components/ui';
import { Skeleton } from '../components/kit';

type Slot = { pick: string; original: string; current: string };

// ---- drawn art ----
export function LotteryMachine() {
  const balls = [[38, 62, 1], [52, 70, 0], [66, 60, 1], [45, 50, 0], [60, 48, 1], [72, 72, 0], [32, 74, 1], [50, 58, 1], [62, 82, 0], [42, 84, 1]];
  return (
    <svg viewBox="0 0 110 120" width="120" height="130" aria-hidden="true" className="dc-art">
      <circle cx="52" cy="62" r="38" fill="rgba(180,210,240,.18)" stroke="#cfe3f5" strokeWidth="2.5" />
      {balls.map(([x, y, g], i) => <circle key={i} cx={x} cy={y} r="7" fill={g ? '#ffbc43' : '#f4f8ff'} stroke="#10243a" strokeWidth=".8" />)}
      <rect x="47" y="14" width="10" height="12" fill="#9aa7b4" /><rect x="22" y="100" width="60" height="8" fill="#9aa7b4" /><rect x="14" y="108" width="76" height="8" fill="#6b7886" />
    </svg>
  );
}
function TicketArt() {
  return (
    <svg viewBox="0 0 140 80" width="150" height="86" aria-hidden="true" className="dc-art">
      <g transform="rotate(-8 70 40)"><path d="M10 14h120v16a10 10 0 0 0 0 20v16H10V50a10 10 0 0 0 0-20z" fill="#13284a" stroke="#ffbc43" strokeWidth="3" />
        <text x="70" y="47" textAnchor="middle" fontSize="20" fontWeight="900" fontStyle="italic" fill="#ffd56b" fontFamily="sans-serif">DRAFT</text></g>
    </svg>
  );
}

const pct = (x: number) => `${Math.round(x * 100)}%`;

export function useMyTeam(cur: SeasonData | null | undefined) {
  const [me] = useMyPerson();
  const [pick, setPick] = useState<number | null>(null);
  const t = cur?.teams.find((x) => (pick != null ? x.rosterId === pick : me ? x.people.includes(me) : false)) ?? cur?.teams[0];
  return { t, setPick };
}

/** Which lottery pick (if any) this team owns, and its odds at each of 1.01–1.04. */
export function myLottery(picks: LotteryPick[], teamId: string) {
  const odds = exactOdds(picks);
  const mine = picks.filter((p) => p.current_team === teamId);
  return { odds, mine };
}

export function DraftHub({ cur, dc, order, lotteryAt, lotteryLabel, draftLabel, draftCertain, label, onSim }: {
  cur: SeasonData; dc: { draftSeason: string; picks: LotteryPick[] }; order: Slot[][] | null; lotteryAt?: Date; lotteryLabel?: string; draftLabel?: string; draftCertain?: boolean;
  label: (id: string) => string; onSim: () => void;
}) {
  const { t, setPick } = useMyTeam(cur);
  const A = useAssets();
  if (!t) return null;
  const id = teamIdFor(t.people);
  const firstPick = order?.[0]?.find((s) => s.current === id);
  const { odds, mine } = myLottery(dc.picks, id);
  const lot = mine[0];
  const entriesTotal = dc.picks.reduce((s, p) => s + p.entries, 0);
  // draft capital: league rank by total pick value (next three drafts)
  const capital = cur.teams.map((x) => { const l = (A.assets.get(x.rosterId) ?? []).filter((a) => a.kind === 'pick'); return { rid: x.rosterId, v: l.reduce((s, a) => s + a.value, 0), n: l.length, firsts: l.filter((a) => a.id.split(':')[2] === '1').length }; }).sort((a, b) => b.v - a.v);
  const myCap = capital.some((c) => c.n > 0) ? capital.find((c) => c.rid === t.rosterId) : undefined;
  const roster = cur.rosters.find((r) => r.roster_id === t.rosterId);
  const kc = keeperCuts((roster?.players ?? []).length, (roster?.reserve ?? []).length);
  return (
    <>
      <section className="dc-hero">
        <div><div className="dc-kicker">Next event</div><h2>{lotteryAt && lotteryAt > new Date() ? 'Draft lottery' : 'Draft'}</h2><div className="dc-when">{lotteryAt && lotteryAt > new Date() ? lotteryLabel : draftLabel}</div>
          {lotteryAt && lotteryAt > new Date() && <Countdown to={lotteryAt} />}
          {dc.picks.length === 4 && <button className="dc-btn" onClick={onSim}>Simulate lottery ›</button>}</div>
        <LotteryMachine />
      </section>
      <div className="sechead"><h2>Your draft</h2><select aria-label="Team" value={t.rosterId} onChange={(e) => setPick(Number(e.target.value))}>{cur.teams.map((x) => <option key={x.rosterId} value={x.rosterId}>{teamPeopleLabel(x.people)}</option>)}</select></div>
      <section className="dc-ticket">
        <div><b className="blue">{firstPick?.pick ?? '—'}</b><span>Projected first pick</span>{firstPick && firstPick.original !== id && firstPick.original !== 'TBD' && <small>via {label(firstPick.original)}</small>}</div>
        <div><b>{lot ? pct(odds[lot.pick_id][0]) : '—'}</b><span>Chance at 1.01</span><small>{lot ? `${lot.entries} of ${entriesTotal} entries` : 'No lottery pick'}</small></div>
        <em>{lot ? (lot.bonusKnown || lot.traded ? 'Provisional odds until the season is final' : 'Provisional odds · bonus entries pending') : order ? 'Projected order from today’s standings' : 'Order appears once standings exist'}</em>
      </section>
      <div className="sechead"><h2>Draft capital</h2><span className="eyebrow">Next three drafts</span></div>
      <div className="card pad"><div className="tw-grid"><div><b>#{myCap ? capital.indexOf(myCap) + 1 : '—'}</b><span>League rank</span></div><div><b>{myCap?.n ?? '—'}</b><span>Total picks</span></div><div><b>{myCap?.firsts ?? '—'}</b><span>Firsts</span></div></div></div>
      <div className="sechead"><h2>Keeper tracker</h2><span className="eyebrow">Jun 30 · 11:59 PM ET</span></div>
      {kc.total === 0 ? <div className="card empty">Roster sizes load from Sleeper.</div> : <div className="card pad">
        <div className="kp-bar"><i style={{ width: `${Math.min(100, (20 / Math.max(20, kc.total)) * 100)}%` }} /></div>
        <div className="small" style={{ display: 'flex', justifyContent: 'space-between' }}><span>{kc.total} rostered{kc.ir ? ` · ${kc.ir} on IR` : ''}</span><span>20 keeper limit</span></div>
        <div className="kp-row"><b>{kc.cuts ? `${kc.cuts} cut${kc.cuts > 1 ? 's' : ''} needed` : 'Under the limit'}</b><Link className="btn ghost" to="/keepers">Plan keepers ›</Link></div>
      </div>}
      {draftLabel && <div className="dc-draftbar"><span>📅</span><b>League draft</b><span>{draftLabel}</span>{!draftCertain && <em>Tentative</em>}</div>}
      {A.loading && !A.assets.size && <Skeleton rows={1} h={40} />}
    </>
  );
}

export function LotteryOdds({ picks, label, myId }: { picks: LotteryPick[]; label: (id: string) => string; myId?: string }) {
  if (picks.length !== 4) return null;
  const odds = exactOdds(picks);
  const total = picks.reduce((s, p) => s + p.entries, 0);
  const mine = picks.filter((p) => p.current_team === myId);
  return (
    <>
      <div className="sechead"><h2>Odds for 1.01</h2><span className="dtag gold">Provisional</span></div>
      <div className="card" style={{ overflowX: 'auto' }}><table className="tbl missed"><thead><tr><th>Pick owner</th><th className="num">Entries</th><th className="num">Odds</th></tr></thead>
        <tbody>{[...picks].sort((a, b) => odds[b.pick_id][0] - odds[a.pick_id][0]).map((p) => <tr key={p.pick_id} className={p.current_team === myId ? 'hl' : ''}><td><b>{label(p.current_team)}</b><small>{p.traded ? `Via ${label(p.original_team)}` : 'Own pick'}</small></td><td className="num">{p.entries}</td><td className="num dc-odd">{pct(odds[p.pick_id][0])}</td></tr>)}</tbody></table></div>
      <div className="dc-note">{total} entries{picks.some((p) => !p.bonusKnown && !p.traded) ? ' · Losers’ bracket bonuses pending' : ''}</div>
      {mine.map((p) => (
        <section key={p.pick_id} className="dc-mine card pad">
          <h3>{label(p.current_team).split(' ')[0]}’s pick odds{mine.length > 1 ? ` · ${p.traded ? `via ${label(p.original_team)}` : 'own pick'}` : ''}</h3>
          <div className="dc-slots">{odds[p.pick_id].map((o, i) => <div key={i} className={`s${i}`}><span>1.0{i + 1}</span><b>{pct(o)}</b></div>)}</div>
          <div className="dc-mine-sum">{pct(odds[p.pick_id][0] + odds[p.pick_id][1])} chance of a top-two pick</div>
        </section>
      ))}
    </>
  );
}

export function BoardRounds({ order, label, myId, projected, lotteryOpen }: { order: Slot[][]; label: (id: string) => string; myId?: string; projected: boolean; lotteryOpen: boolean }) {
  const [r, setR] = useState(0);
  const round = order[r] ?? [];
  const first = order.flat().find((s) => s.current === myId);
  return (
    <>
      <section className="dc-hero sm"><div><h2>Draft board</h2><div className="dc-when">{order[0]?.length ?? 0} teams · {order.length} rounds · Linear</div></div><TicketArt /></section>
      <div className="dc-rounds" role="group" aria-label="Round">{order.map((_, i) => <button key={i} className={r === i ? 'on' : ''} aria-pressed={r === i} onClick={() => setR(i)}>R{i + 1}</button>)}</div>
      <div className="sechead"><h2>Round {r + 1}</h2>{projected && <span className="dtag gold">Projected order</span>}</div>
      <div className="card" style={{ overflowX: 'auto' }}><table className="tbl missed"><thead><tr><th>Pick</th><th>Current owner</th><th>Via</th></tr></thead>
        <tbody>{round.map((s, i) => <tr key={s.pick} className={`${s.current === myId ? 'hl' : ''} ${r === 0 && lotteryOpen && i < 4 ? 'dc-lot' : ''}`}><td><b>{s.pick}</b></td><td>{s.current === 'TBD' ? <span className="muted">TBD</span> : <b>{label(s.current)}</b>}</td><td className="muted">{s.current !== s.original && s.original !== 'TBD' ? label(s.original) : '—'}</td></tr>)}</tbody></table></div>
      {r === 0 && lotteryOpen && <div className="dc-note"><span className="dot" /> 1.01–1.04 depend on the lottery.</div>}
      {first && <div className="dc-first"><span>Your first pick</span><b>{first.pick}</b>{first.original !== myId && first.original !== 'TBD' && <small>via {label(first.original)}</small>}</div>}
    </>
  );
}

export function PickValues({ cur }: { cur: SeasonData }) {
  const A = useAssets();
  const { t, setPick } = useMyTeam(cur);
  if (!A.assets.size) return A.loading ? <Skeleton rows={3} /> : <div className="card empty">Pick values need the site’s value data, which didn’t load.</div>;
  const rows = cur.teams.map((x) => { const l = (A.assets.get(x.rosterId) ?? []).filter((a) => a.kind === 'pick'); return { t: x, l, v: l.reduce((s, a) => s + a.value, 0) }; }).sort((a, b) => b.v - a.v);
  const me = rows.find((x) => x.t.rosterId === t?.rosterId) ?? rows[0];
  const years = [...new Set(me.l.map((a) => a.id.split(':')[1]))].sort();
  const byYear = years.map((y) => ({ y, v: me.l.filter((a) => a.id.split(':')[1] === y).reduce((s, a) => s + a.value, 0) }));
  const avg = rows.reduce((s, x) => s + x.v, 0) / rows.length;
  const top = [...byYear].sort((a, b) => b.v - a.v)[0];
  const rest = me.v - (top?.v ?? 0);
  return (
    <>
      <section className="dc-hero sm"><div><h2>Draft capital</h2><select aria-label="Team" value={me.t.rosterId} onChange={(e) => setPick(Number(e.target.value))}>{cur.teams.map((x) => <option key={x.rosterId} value={x.rosterId}>{teamPeopleLabel(x.people)}</option>)}</select></div><TicketArt /></section>
      <div className="card pad"><div className="tw-grid"><div><b className="blue">{whole(me.v)}</b><span>Total value</span></div><div><b>{me.l.length}</b><span>Picks</span></div><div><b>{me.l.filter((a) => a.id.split(':')[2] === '1').length}</b><span>Firsts</span></div></div></div>
      <div className="sechead"><h2>Value by year</h2><span className="dtag gold">Estimate</span></div>
      <div className="card pad">{byYear.map((x, i) => <div key={x.y} className="ol-row dc-yr"><b>{x.y}</b><span className="rt-bar"><i className={`y${i}`} style={{ width: `${me.v ? (x.v / me.v) * 100 : 0}%` }} /></span><em>{me.v ? Math.round((x.v / me.v) * 100) : 0}%</em><span className="small">{whole(x.v)}</span></div>)}</div>
      {top && me.v > 0 && <div className="dc-note">{top.v > rest ? `${top.y} holds more value than the other years combined.` : `Value is spread across years; ${top.y} is the biggest at ${Math.round((top.v / me.v) * 100)}%.`}</div>}
      <div className="sechead"><h2>League comparison</h2><span className="eyebrow">{years[0]}–{years[years.length - 1]}</span></div>
      <div className="card" style={{ overflowX: 'auto' }}><table className="tbl missed"><thead><tr><th>Rank</th><th>Manager</th><th className="num">Picks</th><th className="num">Value</th></tr></thead>
        <tbody>{rows.map((x, i) => <tr key={x.t.rosterId} className={x === me ? 'hl' : ''}><td>{i + 1}</td><td><b>{teamPeopleLabel(x.t.people)}</b></td><td className="num">{x.l.length}</td><td className="num">{whole(x.v)}</td></tr>)}</tbody></table></div>
      <div className="small" style={{ marginTop: 4 }}><b>{whole(Math.abs(me.v - avg))}</b> {me.v >= avg ? 'above' : 'below'} the league average. Pick values: the site’s pick value curve from past GLDL drafts.</div>
    </>
  );
}

export function RoundOneHistory() {
  const P = usePickRows();
  const seasons = [...new Set(P.rows.map((r) => r.season))].sort().reverse();
  const [s, setS] = useState<string | null>(null);
  const [sort, setSort] = useState<'order' | 'value'>('order');
  const season = s ?? seasons[0];
  if (!P.rows.length) return P.moves.loading || P.all.loading ? <Skeleton rows={3} /> : <div className="card empty">Past drafts load from Sleeper’s draft history.</div>;
  const r1 = P.rows.filter((r) => r.season === season && r.round === 1).sort((a, b) => a.slot - b.slot);
  const byVal = [...r1].sort((a, b) => b.value - a.value);
  const rank = (r: (typeof r1)[number]) => byVal.indexOf(r) + 1;
  const best = byVal[0], second = byVal[1];
  const shown = (sort === 'value' ? byVal : r1).slice(0, 5);
  const nm = (pid: string) => playerName(P.players.data, pid);
  return (
    <>
      <section className="dc-hero sm"><div><h2>Draft history</h2><div className="dc-when">{season} · Round 1</div></div><TicketArt /></section>
      <div className="dc-rounds" role="group" aria-label="Season">{seasons.map((x) => <button key={x} className={x === season ? 'on' : ''} aria-pressed={x === season} onClick={() => setS(x)}>{x}</button>)}</div>
      {best && <section className="card pad dc-best"><div className="eyebrow">🏅 Highest value in Round 1</div><h3><Link to={`/explore/player/${best.pid}`}>{nm(best.pid)}</Link></h3><div className="small muted">{teamPeopleLabel(best.people)}{best.orig !== best.to ? ' · traded pick' : ''}</div>
        <div className="tw-grid"><div><b className="blue">1.{String(best.slot).padStart(2, '0')}</b><span>Drafted</span></div><div><b>#1</b><span>Value rank</span></div><div><b>{whole(best.value)}</b><span>Value</span></div></div></section>}
      <div className="sechead"><h2>First five picks</h2><select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value as 'order' | 'value')}><option value="order">Draft order</option><option value="value">By value</option></select></div>
      <div className="card" style={{ overflowX: 'auto' }}><table className="tbl missed"><thead><tr><th>Pick</th><th>Player / Manager</th><th className="num">Value</th><th className="num">Rank</th></tr></thead>
        <tbody>{shown.map((r) => <tr key={r.pid} className={r === best ? 'hl' : ''}><td><b>1.{String(r.slot).padStart(2, '0')}</b></td><td><Link to={`/explore/player/${r.pid}`}><b>{nm(r.pid)}</b></Link><small>{teamPeopleLabel(r.people)}</small></td><td className="num">{whole(r.value)}</td><td className="num">#{rank(r)}</td></tr>)}</tbody></table></div>
      <div className="small muted">Rank compares today’s values across Round 1. Values: the site’s RosterAudit-based ratings.</div>
      {best && second && best.value > 0 && <div className="dc-note">📈 {nm(best.pid).split(' ').slice(-1)[0]} leads {nm(second.pid).split(' ').slice(-1)[0]} by {whole(best.value - second.value)} value points.</div>}
      <Link className="btn" style={{ display: 'flex', marginTop: 8 }} to={`/explore/drafts?season=${season}`}>View full first round ›</Link>
    </>
  );
}
