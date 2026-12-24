// Draft Central pieces: Hub, the 1.01 odds table and "your pick" odds, the round-by-round board,
// pick values by year and a league comparison, and the Round 1 history highlight. Built on the site's
// lottery rules (lib/lottery), draft order (lib/draftCenter), pick values (TradeLab assets) and keeper cuts.
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { exactOdds, keeperCuts, type LotteryPick } from '../lib/lottery';
import { teamIdFor } from '../lib/backend';
import { shortPeople, teamPeopleLabel, type SeasonData, shortLabel } from '../lib/model';
import { useMyPerson } from '../lib/gameday';
import { useAssets } from './TradeLab';
import { usePickRows } from './DraftHindsight';
import { playerName } from '../lib/allData';
import { dot, ordinal, whole } from '../lib/format';
import { Countdown } from '../components/ui';
import { Skeleton, teamColor } from '../components/kit';
import { snapshot } from '../lib/lotteryMachine';

type Slot = { pick: string; original: string; current: string };

// ---- drawn art ----
/** The lottery machine as a drawing: the same drum as the lottery show, caught in mid-mix. With the four lottery
 *  picks it holds one ball per entry in each owner's colour (a traded pick's balls carry a ring in the original
 *  team's colour); before the lottery teams are known, plain balls. */
export function LotteryMachine({ picks, people }: { picks?: { current_team: string; original_team: string; entries: number }[]; people?: (team: string) => string[] }) {
  const E = useMemo(() => {
    const col = (t: string) => { const p = people?.(t) ?? []; return teamColor(p.length ? p : [t]); };
    const known = (picks ?? []).filter((p) => p.entries > 0);
    return known.length ? [...known].sort((x, y) => y.entries - x.entries).map((p) => ({ n: p.entries, color: col(p.current_team), ring: p.current_team !== p.original_team ? col(p.original_team) : null }))
      : [{ n: 14, color: '#f2f3f5', ring: null }, { n: 13, color: '#aab2c2', ring: null }, { n: 13, color: '#f2f3f5', ring: null }, { n: 11, color: '#aab2c2', ring: null }];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(picks?.map((p) => [p.current_team, p.original_team, p.entries]))]);
  const m = useMemo(() => snapshot(E.map((e) => e.n)), [E]);
  // the show's own geometry, on a 200-wide drawing: tube on top, drum, base
  const tubeH = 32, R = 88, cx = 100, cy = tubeH + R, r = m.r * R, tw = r * 1.45;
  return (
    <svg viewBox="0 0 200 224" width="150" height="168" aria-hidden="true" className="dc-art dc-lm">
      <path d={`M${cx - R * 0.42} ${cy + R * 0.9}H${cx + R * 0.42}L${cx + R * 0.62} 218H${cx - R * 0.62}Z`} fill="rgba(255,255,255,.12)" />
      <rect x={cx - R * 0.78} y="218" width={R * 1.56} height="4.5" fill="rgba(255,255,255,.22)" />
      <rect x={cx - tw} y="2" width={tw * 2} height={tubeH + r * 0.6} fill="rgba(255,255,255,.06)" stroke="rgba(255,255,255,.55)" strokeWidth="1.6" />
      <circle cx={cx} cy={cy} r={R} fill="#0c0d10" /><circle cx={cx} cy={cy} r={R} fill="rgba(255,255,255,.05)" />
      {m.balls.map((b, i) => { const e = E[b.pick], x = cx + b.x * R, y = cy + b.y * R; return <g key={i}>
        <circle cx={x} cy={y} r={r} fill={e.color} stroke="rgba(0,0,0,.45)" strokeWidth={Math.max(0.8, r * 0.1)} />
        {e.ring && <circle cx={x} cy={y} r={r * 0.5} fill="none" stroke={e.ring} strokeWidth={r * 0.26} />}
        <circle cx={x - r * 0.34} cy={y - r * 0.36} r={r * 0.26} fill="rgba(255,255,255,.42)" /></g>; })}
      <circle cx={cx} cy={cy} r={R} fill="none" stroke="rgba(255,255,255,.62)" strokeWidth="2.2" />
      <path d={`M${cx + R * 0.86 * Math.cos(Math.PI * 1.12)} ${cy + R * 0.86 * Math.sin(Math.PI * 1.12)}A${R * 0.86} ${R * 0.86} 0 0 1 ${cx + R * 0.86 * Math.cos(Math.PI * 1.38)} ${cy + R * 0.86 * Math.sin(Math.PI * 1.38)}`} fill="none" stroke="rgba(255,255,255,.24)" strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}
function TicketArt() {
  return (
    <svg viewBox="0 0 140 80" width="150" height="86" aria-hidden="true" className="dc-art">
      <g transform="rotate(-8 70 40)"><path d="M10 14h120v16a10 10 0 0 0 0 20v16H10V50a10 10 0 0 0 0-20z" fill="#13284a" stroke="#ffbc43" strokeWidth="3" />
        <text x="70" y="47" textAnchor="middle" fontSize="20" fontWeight="900" fill="#ffd56b" fontFamily="sans-serif">DRAFT</text></g>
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

export function DraftHub({ cur, dc, order, lotteryAt, lotteryLabel, draftLabel, label, onSim }: {
  cur: SeasonData; dc: { draftSeason: string; picks: LotteryPick[] }; order: Slot[][] | null; lotteryAt?: Date; lotteryLabel?: string; draftLabel?: string; 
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
        <LotteryMachine picks={dc.picks} people={(id) => cur.teams.find((x) => teamIdFor(x.people) === id)?.people ?? []} />
      </section>
      <div className="sechead"><h2>Your draft</h2><select aria-label="Team" value={t.rosterId} onChange={(e) => setPick(Number(e.target.value))}>{cur.teams.map((x) => <option key={x.rosterId} value={x.rosterId}>{teamPeopleLabel(x.people)}</option>)}</select></div>
      <section className="dc-ticket">
        <div><b className="blue">{firstPick?.pick ?? '—'}</b><span>Projected first pick</span>{firstPick && firstPick.original !== id && firstPick.original !== 'TBD' && <small>via {label(firstPick.original)}</small>}</div>
        <div><b>{lot ? pct(odds[lot.pick_id][0]) : '—'}</b><span>Chance at 1.01</span><small>{lot ? `${lot.entries} of ${entriesTotal} entries` : 'No lottery pick'}</small></div>
        <em>{lot ? (lot.bonusKnown ? 'Provisional odds until the season is final' : lot.bonus ? `${lot.bonus} bonus ${lot.bonus === 1 ? 'entry' : 'entries'} locked in, ${lot.bonusMax} for finishing 7th` : 'Provisional odds · bonus entries pending') : order ? 'Projected order from today’s standings' : 'Order appears once standings exist'}</em>
      </section>
      <Link to="/draft?tab=mock" className="dc-mock"><b>Mock draft</b><span>Practice your picks against the computer with the 2027 rookie class</span><em>Try it ›</em></Link>
      <Link to="/players/rookies" className="dc-mock"><b>2027 rookie class</b><span>Every incoming rookie with his college numbers and a profile</span><em>See them ›</em></Link>
      <div className="sechead"><h2>Draft capital</h2><span className="eyebrow">Next three drafts</span></div>
      <div className="card pad"><div className="tw-grid"><div><b>#{myCap ? capital.indexOf(myCap) + 1 : '—'}</b><span>League rank</span></div><div><b>{myCap?.n ?? '—'}</b><span>Total picks</span></div><div><b>{myCap?.firsts ?? '—'}</b><span>Firsts</span></div></div></div>
      {/* keepers in one line here; the Keeper tracker page has the planner and every team (Dec 2026) */}
      <Link to="/draft?tab=keepers" className="dc-keepline">
        <b>Keepers</b>
        <span>{kc.total === 0 ? 'Roster sizes load from Sleeper.' : <>{kc.total} rostered{kc.ir ? ` (${kc.ir} on IR)` : ''} · {kc.cuts ? <strong>{kc.cuts} to cut</strong> : 'under the 20 limit'} by June 30, 11:59 PM ET</>}</span>
        <em>Keeper tracker ›</em>
      </Link>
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
        <tbody>{[...picks].sort((a, b) => odds[b.pick_id][0] - odds[a.pick_id][0]).map((p) => <tr key={p.pick_id} className={p.current_team === myId ? 'hl' : ''}><td><b>{label(p.current_team)}</b><small>{p.traded ? `Via ${label(p.original_team)}` : 'Own pick'}</small></td><td className="num">{p.entries}{p.bonus ? <small>{p.base} + {p.bonus}</small> : null}</td><td className="num dc-odd">{pct(odds[p.pick_id][0])}</td></tr>)}</tbody></table></div>
      <div className="dc-note">{total} entries{picks.filter((p) => !p.bonusKnown).map((p) => ` · ${label(p.current_team)} ${p.bonus ? `can still add ${p.bonusMax - p.bonus}` : 'can still earn up to ' + p.bonusMax}`).join('')}</div>
      {mine.map((p) => (
        <section key={p.pick_id} className="dc-mine card pad">
          <h3>{shortLabel(label(p.current_team))}’s pick odds{mine.length > 1 ? ` · ${p.traded ? `via ${label(p.original_team)}` : 'own pick'}` : ''}</h3>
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
  const shown = sort === 'value' ? byVal : r1;
  const nm = (pid: string) => playerName(P.players.data, pid);
  const via = (r: (typeof r1)[number]) => (r.orig !== r.to ? `, with ${shortPeople(P.all.data?.seasons.find((x) => x.season === r.season)?.teams.find((t) => t.rosterId === r.orig)?.people ?? []) || 'a traded'}’s pick` : '');
  return (
    <>
      <div className="dc-rounds" role="group" aria-label="Season">{seasons.map((x) => <button key={x} className={x === season ? 'on' : ''} aria-pressed={x === season} onClick={() => setS(x)}>{x}</button>)}</div>
      {best && <p className="tkb-lead">Worth the most today: <Link to={`/explore/player/${best.pid}`}><b>{nm(best.pid)}</b></Link>, taken 1.{String(best.slot).padStart(2, '0')} by {dot(shortPeople(best.people))}{second && best.value > second.value ? ` ${nm(second.pid).split(' ').slice(-1)[0]} is ${whole(best.value - second.value)} behind.` : ''}</p>}
      <div className="sechead"><h2>The {season} first round</h2><select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value as 'order' | 'value')}><option value="order">Draft order</option><option value="value">By value</option></select></div>
      <div className="card"><table className="tbl missed dc-r1"><thead><tr><th>Pick</th><th>Player</th><th className="num">Value</th><th className="num">Rank</th></tr></thead>
        <tbody>{shown.map((r) => <tr key={r.pid} className={r === best ? 'hl' : ''}><td><b>1.{String(r.slot).padStart(2, '0')}</b></td><td><Link to={`/explore/player/${r.pid}`}><b>{nm(r.pid)}</b></Link><small>{shortPeople(r.people)}{via(r)}</small></td><td className="num">{whole(r.value)}</td><td className="num">{ordinal(rank(r))}</td></tr>)}</tbody></table></div>
      <div className="small muted">Today’s values, ranked within the round. From the site’s RosterAudit-based ratings.</div>
      <Link className="btn" style={{ display: 'flex', marginTop: 8 }} to={`/draft?tab=history&part=classes&season=${season}`}>Every round, with class grades ›</Link>
    </>
  );
}
