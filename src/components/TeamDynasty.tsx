// Team page "dynasty" sections: position strength, injury impact, roster construction, scoring profile,
// future outlook, draft capital and keeper math. Values are the site's RosterAudit-based ratings; picks and
// rosters are real. Anything that looks ahead is labeled as an estimate or projection.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { outlook } from '../pages/PlayerDynasty';
import { useFinder } from '../pages/TradeFinder';
import { MAX_KEEPERS } from '../pages/Keepers';
import { NEED_SLOTS } from '../lib/tradeFinder';
import { optimalLineup, seasonAnalytics } from '../lib/analytics';
import { playerName, playerPositions } from '../lib/allData';
import { teamPeopleLabel, type Game, type SeasonData, type Team } from '../lib/model';
import type { SPlayer } from '../lib/sleeper';
import type { WeekRoster } from '../lib/moves';
import { margin, whole, plural } from '../lib/format';
import { Skeleton } from './kit';
import { useTeamRanks } from './teamRanks';

const POS = ['QB', 'RB', 'WR', 'TE'];
const DEPTH_N: Record<string, number> = { QB: 1, RB: 2, WR: 2, TE: 1 };

function usePosRanks() {
  const { A, teams } = useFinder();
  const cur = A.cur, V = A.vals;
  if (!cur || !V) return null;
  const by = (rid: number, pos: string) => (teams.get(rid) ?? []).filter((a) => a.kind === 'player' && a.pos === pos).map((a) => ({ a, v: V.get(a.id.slice(7)) })).sort((x, y) => (y.a.win ?? 0) - (x.a.win ?? 0));
  const score = cur.teams.map((t) => ({ rid: t.rosterId, ...Object.fromEntries(POS.map((p) => { const l = by(t.rosterId, p); const n = NEED_SLOTS[p];
    return [p, { st: l.slice(0, n).reduce((s, x) => s + (x.a.win ?? 0), 0), dp: l.slice(n, n + DEPTH_N[p]).reduce((s, x) => s + (x.a.win ?? 0), 0), dy: l.reduce((s, x) => s + (x.v?.dyn ?? 0), 0), list: l }]; })) } as Record<string, unknown> & { rid: number }));
  if (score.every((s) => POS.every((p) => (s[p] as { st: number }).st === 0))) return null;
  const rk = (p: string, k: 'st' | 'dp' | 'dy', v: number) => score.filter((s) => (s[p] as Record<string, number>)[k] > v).length + 1;
  return { score, rk, V };
}

export function PositionStrength({ t }: { t: Team }) {
  const P = usePosRanks();
  if (!P) return null;
  const me = P.score.find((s) => s.rid === t.rosterId); if (!me) return null;
  const cell = (p: string, k: 'st' | 'dp' | 'dy') => { const r = P.rk(p, k, (me[p] as Record<string, number>)[k]); return <td className={`num rkc ${r <= 3 ? 'top' : r >= 8 ? 'low' : ''}`}>#{r}</td>; };
  // if the best player at a position is out: his points per game minus the next man's, when the next man would start
  const loss = POS.map((p) => { const l = (me[p] as { list: { a: { label: string; id: string }; v?: { ppg: number } }[] }).list.filter((x) => (x.v?.ppg ?? 0) > 0).sort((x, y) => (y.v!.ppg) - (x.v!.ppg)); const n = NEED_SLOTS[p];
    if (!l.length) return null; const out = l[0]; const repl = l[n]; return { p, who: out.a.label, id: out.a.id, d: out.v!.ppg - (repl?.v?.ppg ?? 0), repl: repl?.a.label }; }).filter(Boolean) as { p: string; who: string; id: string; d: number; repl?: string }[];
  const maxL = Math.max(1, ...loss.map((x) => x.d));
  const worst = [...loss].sort((a, b) => b.d - a.d)[0];
  return (
    <>
      <section>
        <div className="sechead"><h2>Position strength</h2><span className="eyebrow">Rank of 10 · estimate</span></div>
        <div className="card" style={{ overflowX: 'auto' }}><table className="tbl missed"><thead><tr><th>Pos</th><th className="num">Starters</th><th className="num">Depth</th><th className="num">Dynasty</th></tr></thead>
          <tbody>{POS.map((p) => <tr key={p}><td><span className={`pos ${p}`}>{p}</span></td>{cell(p, 'st')}{cell(p, 'dp')}{cell(p, 'dy')}</tr>)}</tbody></table></div>
        <div className="small muted" style={{ marginTop: 6 }}>Starters: this-season value of the players a lineup uses at each spot. Depth: the next {Object.values(DEPTH_N).join('/')} behind them. Dynasty: long-term value of everyone at the position.</div>
      </section>
      {loss.length > 0 && <section className="card pad">
        <div className="ms-head"><h3>If a starter goes down</h3><span className="muted small">Estimate · points per game lost</span></div>
        {loss.map((x) => <div key={x.p} className="ol-row inj"><b>{x.p}1</b><span className="small"><Link to={`/explore/player/${x.id.slice(7)}`}>{x.who}</Link></span><span className="rt-bar"><i className={x === worst ? 'bad' : ''} style={{ width: `${(x.d / maxL) * 100}%` }} /></span><em>−{margin(x.d)}</em></div>)}
        <div className="small muted">His points per game this season minus the next {loss[0] ? '' : ''}player at the position who isn’t already starting{worst?.repl ? '' : ''}.</div>
        {worst && worst.d > 0 && <div className="bd-note">Losing {worst.who} costs the most: about {margin(worst.d)} points a week{worst.repl ? `, with ${worst.repl} stepping in` : ''}.</div>}
      </section>}
      {(() => {
        const r = (p: string, k: 'st' | 'dp') => P.rk(p, k, (me[p] as Record<string, number>)[k]);
        const weak = [...POS].sort((a, b) => r(b, 'dp') + r(b, 'st') - (r(a, 'dp') + r(a, 'st')))[0];
        const strong = [...POS].sort((a, b) => r(a, 'st') + r(a, 'dp') - (r(b, 'st') + r(b, 'dp')))[0];
        if (weak === strong) return null;
        return <section className="card pad call"><h3>Trade priority · {weak} {r(weak, 'st') > r(weak, 'dp') ? 'starters' : 'depth'}</h3>
          <p>{weak} is the weakest spot (starters #{r(weak, 'st')}, depth #{r(weak, 'dp')}); {strong} is the strongest (starters #{r(strong, 'st')}, depth #{r(strong, 'dp')}). Shop from {strong} for help at {weak}.</p>
          <Link className="btn" to={`/trade-center?tab=finder&tf-mode=need&team=${t.rosterId}&tf-pos=${weak}`}>Find trade partners ›</Link></section>;
      })()}
    </>
  );
}

export function RosterConstruction({ t }: { t: Team }) {
  const P = usePosRanks();
  if (!P) return null;
  const me = P.score.find((s) => s.rid === t.rosterId); if (!me) return null;
  const list = (p: string) => (me[p] as { list: { a: { value: number; win?: number }; v?: { ppg: number; age?: number } }[] }).list;
  const qbs = list('QB').filter((x) => (x.v?.ppg ?? 0) >= 12).length;
  const flex = ['RB', 'WR', 'TE'].flatMap((p) => list(p).slice(NEED_SLOTS[p] - (p === 'TE' ? 1 : 1))).filter((x) => (x.v?.ppg ?? 0) >= 8).length;
  const allP = POS.flatMap(list); const totV = allP.reduce((s, x) => s + x.a.value, 0);
  const top3 = [...allP].sort((a, b) => b.a.value - a.a.value).slice(0, 3).reduce((s, x) => s + x.a.value, 0);
  const core = [...allP].sort((a, b) => (b.a.win ?? 0) - (a.a.win ?? 0)).slice(0, 11).map((x) => x.v?.age).filter((a): a is number => a != null);
  const coreAge = core.length ? core.reduce((a, b) => a + b, 0) / core.length : null;
  const items: [string, string, string][] = [
    ['Startable QBs', String(qbs), 'QBs scoring 12+ points per game this season'],
    ['Flex options', String(flex), 'RB/WR/TE outside the core starters scoring 8+ per game'],
    ['Top 3 value share', totV ? `${Math.round((top3 / totV) * 100)}%` : '—', 'Share of roster value in the three most valuable players'],
    ['Core age', coreAge ? coreAge.toFixed(1) : '—', 'Average age of the 11 best players this season'],
  ];
  return <section className="card pad"><h3 style={{ marginTop: 0 }}>Roster construction</h3><div className="rc-grid">{items.map(([l, v, h]) => <div key={l} title={h}><span>{l}</span><b>{v}</b></div>)}</div></section>;
}

export function ScoringProfile({ t, sd, games, wr, players }: { t: Team; sd: SeasonData; games: Game[]; wr?: WeekRoster[]; players?: Record<string, SPlayer> }) {
  const reg = games.filter((g) => g.final && g.type === 'regular');
  if (!reg.length) return null;
  const an = seasonAnalytics(reg, sd.teams.map((x) => x.key)).find((x) => x.key === t.key);
  const mine = reg.filter((g) => g.a.key === t.key || g.b.key === t.key);
  const ppg = mine.length ? mine.reduce((s, g) => s + (g.a.key === t.key ? g.a.points : g.b.points), 0) / mine.length : null;
  let act = 0, opt = 0;
  for (const w of wr ?? []) { if (w.season !== sd.season || w.roster !== t.rosterId || !w.starters.length) continue;
    act += w.starters.reduce((s, p) => s + (w.pp[p] ?? 0), 0);
    opt += optimalLineup(w.players.map((id) => ({ id, positions: playerPositions(players, id), points: w.pp[id] ?? 0 })), sd.league.roster_positions).total; }
  const eff = opt > 0 ? (act / opt) * 100 : null;
  return (
    <section className="card pad"><div className="ms-head"><h3>Scoring profile</h3><span className="muted small">{sd.season} regular season</span></div>
      <div className="tw-grid">
        <div><b>{ppg == null ? '—' : whole(ppg)}</b><span>Points per game</span></div>
        <div><b>{an ? `${Math.round(an.allPlayPct * 100)}%` : '—'}</b><span>All-play win rate</span></div>
        <div><b>{eff == null ? '—' : `${Math.round(eff)}%`}</b><span>Lineup efficiency</span></div>
      </div>
      <div className="small muted" style={{ marginTop: 6 }}>All-play: record against every team every week. Lineup efficiency: points started out of the best possible lineup each week.</div>
    </section>
  );
}

export function FutureOutlook({ t }: { t: Team }) {
  const { R } = useTeamRanks();
  const { A } = useFinder();
  if (!R || !A.cur || !A.vals) return null;
  const r = R.rows.find((x) => x.t.rosterId === t.rosterId); if (!r) return null;
  const y = Number(R.season);
  const window = r.rk.win <= 3 && r.rk.long <= 3 ? `${y}–${y + 2}` : r.rk.win <= 3 ? `${y}–${y + 1}` : r.rk.long <= 3 ? `${y + 1}–${y + 3}` : r.rk.long <= 6 ? `${y + 2} or later` : 'Not yet in view';
  const roster = A.cur.rosters.find((x) => x.roster_id === t.rosterId);
  const young = (roster?.players ?? []).map((p) => ({ p, v: A.vals!.get(p) })).filter((x) => x.v && (x.v.age ?? 99) <= 25 && x.v.dyn > 0).sort((a, b) => b.v!.dyn - a.v!.dyn).slice(0, 5);
  // three-year estimate: the player outlook (age, situation) for this season's best 11, added up
  const best = (roster?.players ?? []).map((p) => ({ p, v: A.vals!.get(p) })).filter((x) => x.v && x.v.ppg > 0 && x.v.pos !== 'K' && x.v.pos !== 'DEF').sort((a, b) => b.v!.win - a.v!.win).slice(0, 11);
  const outs = best.map((x) => outlook(x.v!.pos, x.v!.age, x.v!.ppg, x.v!.games, null, y, A.players.data?.[x.p])).filter((o): o is NonNullable<typeof o> => !!o);
  const proj = outs.length >= 6 ? [{ season: y, ppg: outs.reduce((t, o) => t + o.base, 0) }, ...[0, 1, 2].map((i) => ({ season: y + i + 1, ppg: outs.reduce((t, o) => t + o.years[i].ppg, 0) }))] : null;
  return (
    <section className="card pad"><div className="ms-head"><h3>Future outlook</h3><span className="muted small">Estimate</span></div>
      <div className="bd-row"><b>Title window</b><span>{window}</span><span className="muted small">From Win now #{r.rk.win} and Long term #{r.rk.long}</span></div>
      <div className="bd-row"><b>Young core</b><span>#{r.rk.young} of {R.n}</span></div>
      {proj && <div className="bd-row"><b>Starter PPG</b><span>{proj.map((x, i) => <span key={x.season}>{i ? ' → ' : ''}<b>{x.season}</b> {whole(x.ppg)}</span>)}</span><span className="muted small">Estimate: this season’s best 11, aged forward (no new players)</span></div>}
      {young.length > 0 && <div className="bd-row"><b>Best under 26</b><span>{young.map((x, i) => <span key={x.p}>{i ? ', ' : ''}<Link to={`/explore/player/${x.p}`}>{playerName(A.players.data, x.p)}</Link> ({x.v!.age})</span>)}</span></div>}
    </section>
  );
}

export function DraftCapital({ t }: { t: Team }) {
  const { A } = useFinder();
  const [keep, setKeep] = useState(MAX_KEEPERS);
  const cur = A.cur;
  if (!cur) return <Skeleton rows={2} h={80} />;
  const mine = (A.assets.get(t.rosterId) ?? []).filter((a) => a.kind === 'pick');
  if (!mine.length) return A.loading ? <Skeleton rows={2} h={80} /> : <div className="card empty">No future draft picks found for this team. Pick data comes from Sleeper’s traded-pick list and the league’s draft settings.</div>;
  const parse = (id: string) => { const [, s, r, o] = id.split(':'); return { s, r: Number(r), o: Number(o) }; };
  const ps = mine.map((a) => ({ ...parse(a.id), a }));
  const years = [...new Set(ps.map((p) => p.s))].sort();
  const rounds = Math.max(4, ...ps.map((p) => p.r));
  const count = (s: string, r: number) => ps.filter((p) => p.s === s && (r < 4 ? p.r === r : p.r >= 4)).length;
  const firsts = ps.filter((p) => p.r === 1).sort((a, b) => a.s.localeCompare(b.s));
  const name = (rid: number) => { const x = cur.teams.find((y) => y.rosterId === rid); return x ? teamPeopleLabel(x.people) : `Team ${rid}`; };
  const next = years[0];
  const nextPicks = ps.filter((p) => p.s === next).length;
  const rosterSpots = cur.league.roster_positions.filter((x) => x !== 'IR' && x !== 'TAXI').length;
  return (
    <>
      <section className="card pad"><div className="ms-head"><h3>Draft capital</h3><span className="muted small">Picks owned, real trades included</span></div>
        <div style={{ overflowX: 'auto' }}><table className="tbl missed dc"><thead><tr><th>Draft</th><th className="num">1sts</th><th className="num">2nds</th><th className="num">3rds</th><th className="num">{rounds > 4 ? '4th+' : '4ths'}</th></tr></thead>
          <tbody>{years.map((s) => <tr key={s}><td><b>{s}</b></td>{[1, 2, 3, 4].map((r) => { const c = count(s, r); return <td key={r} className={`num rkc ${r === 1 && c >= 2 ? 'top' : c === 0 ? 'low' : ''}`}>{c}</td>; })}</tr>)}</tbody></table></div>
      </section>
      {firsts.length > 0 && <section className="card pad"><h3 style={{ marginTop: 0 }}>First-round picks</h3>
        {firsts.map((p) => <div key={p.a.id} className="bd-row"><b>{p.s}</b><span>{p.o === t.rosterId ? 'Own pick' : `Via ${name(p.o)}`}</span><span className="muted small">{A.assets.get(t.rosterId)?.find((a) => a.id === p.a.id)?.sub ?? ''}</span></div>)}
        <div className="small muted">Projected slots come from the current draft order or standings; later years aren’t set yet.</div>
      </section>}
      {next && <section className="card pad kp"><h3 style={{ marginTop: 0 }}>Keeper math · {next} draft</h3>
        <div className="tw-grid"><div><b>{keep}</b><span>{keep === MAX_KEEPERS ? 'Keepers (the limit)' : 'Keepers'}</span></div><div><b>{nextPicks}</b><span>Picks</span></div><div><b>{rosterSpots}</b><span>Roster spots</span></div></div>
        <div className="bd-note">{keep + nextPicks > rosterSpots ? `Keeping ${keep} and using every pick is ${keep + nextPicks} players for ${rosterSpots} spots: ${keep + nextPicks - rosterSpots} more than fits. Move a pick to a later year or package two to move up.` : `${keep} keepers plus ${plural(nextPicks, 'pick')} fits in ${rosterSpots} spots, with ${rosterSpots - keep - nextPicks} to spare.`}</div>
        <div className="p-actions" style={{ marginTop: 8 }}>
          <span className="keep-step"><button className="chip" disabled={keep <= 0} onClick={() => setKeep(keep - 1)} aria-label="One fewer keeper">−</button><b>Try {keep} keepers</b><button className="chip" disabled={keep >= MAX_KEEPERS} onClick={() => setKeep(keep + 1)} aria-label="One more keeper">+</button></span>
          <Link className="btn ghost" to={`/trade-center?tab=finder&team=${t.rosterId}`}>Explore trades ›</Link>
        </div>
        <Link className="small" to="/draft?tab=keepers">Keeper tracker ›</Link>
      </section>}
    </>
  );
}
