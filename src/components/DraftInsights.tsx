// Draft Center depth: lottery odds chart and mass simulation, draft capital by team, pick value curve,
// pick trading activity and past first rounds. Every value is the site's own estimate and is labeled as one.
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { cryptoRng, simulateDraw, type LotteryPick } from '../lib/lottery';
import { teamPeopleLabel, type SeasonData } from '../lib/model';
import { playerName } from '../lib/allData';
import { parsePick } from '../lib/moves';
import { pickValue } from '../lib/values';
import { useAssets } from '../pages/TradeLab';
import { whole, plural } from '../lib/format';

const SLOT_COLORS = ['var(--gold)', 'var(--blue-2)', '#7a8fa3', '#b9c4cf'];
const ord = (r: number) => ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th'][r - 1] ?? `${r}th`;

/** One bar per pick owner: the chance of landing 1.01, 1.02, 1.03 and 1.04, plus the expected pick. */
export function LotteryChart({ picks, odds, label }: { picks: LotteryPick[]; odds: Record<string, number[]>; label: (id: string) => string }) {
  const [counts, setCounts] = useState<Record<string, number[]> | null>(null);
  const [runs, setRuns] = useState(0);
  const sorted = [...picks].sort((a, b) => b.entries - a.entries);
  const total = picks.reduce((t, p) => t + p.entries, 0);
  const run = () => {
    const c: Record<string, number[]> = Object.fromEntries(picks.map((p) => [p.pick_id, [0, 0, 0, 0]]));
    const N = 10000;
    for (let i = 0; i < N; i++) simulateDraw(picks, cryptoRng).forEach((r, k) => { c[r.pick_id][k]++; });
    setCounts(c); setRuns(N);
  };
  return (
    <div className="card pad" style={{ marginTop: 8 }}>
      <div className="lo-legend">{SLOT_COLORS.map((c, i) => <span key={i}><i style={{ background: c }} />1.0{i + 1}</span>)}</div>
      {sorted.map((p, def) => {
        const o = odds[p.pick_id] ?? [0, 0, 0, 0];
        const exp = o.reduce((t, x, i) => t + x * (i + 1), 0);
        const up = o.slice(0, def).reduce((t, x) => t + x, 0), down = o.slice(def + 1).reduce((t, x) => t + x, 0);
        return (
          <div key={p.pick_id} className="lo-row">
            <div className="lo-name"><b>{label(p.current_team)}</b><span className="muted small">{p.entries} of {total} entries ({Math.round((p.entries / total) * 100)}%) · lands on average at slot {exp.toFixed(1)}</span></div>
            <div className="lo-bar">{o.map((x, i) => x > 0.004 && <span key={i} style={{ width: `${x * 100}%`, background: SLOT_COLORS[i] }} title={`1.0${i + 1}: ${(x * 100).toFixed(1)}%`}>{x >= 0.12 ? `${Math.round(x * 100)}%` : ''}</span>)}</div>
            <div className="lo-moves small">{def > 0 && <span className="up">▲ moves up {Math.round(up * 100)}%</span>}{def < 3 && <span className="down">▼ drops {Math.round(down * 100)}%</span>}</div>
            {counts && <div className="small muted">In {runs.toLocaleString()} practice draws: {counts[p.pick_id].map((n, i) => `1.0${i + 1} ${((n / runs) * 100).toFixed(1)}%`).join(' · ')}</div>}
          </div>
        );
      })}
      <div className="chips" style={{ marginTop: 8 }}>
        <button className="chip" onClick={run}>{counts ? 'Run 10,000 more' : 'Run 10,000 practice draws'}</button>
      </div>
      <p className="muted small" style={{ marginBottom: 0 }}>The bars are the exact math. The practice draws should land within about a percent of them. Moves up and drops are measured against where the team's entry count alone would put them.</p>
    </div>
  );
}

/** Total pick value per team over the next three drafts, split by year, with each team's picks on tap. */
export function DraftCapital({ cur }: { cur: SeasonData }) {
  const A = useAssets();
  const [open, setOpen] = useState<number | null>(null);
  const rows = useMemo(() => cur.teams.map((t) => {
    const picks = (A.assets.get(t.rosterId) ?? []).filter((a) => a.kind === 'pick');
    const years = [...new Set(picks.map((p) => p.id.split(':')[1]))].sort();
    const byYear = years.map((y) => picks.filter((p) => p.id.split(':')[1] === y).reduce((s, p) => s + p.value, 0));
    const firsts = picks.filter((p) => p.id.split(':')[2] === '1').length;
    const acquired = picks.filter((p) => Number(p.id.split(':')[3]) !== t.rosterId).length;
    return { t, picks, years, byYear, total: byYear.reduce((s, v) => s + v, 0), firsts, acquired, count: picks.length };
  }).sort((a, b) => b.total - a.total), [A.assets, cur.teams]);
  if (!A.curve || !rows.some((r) => r.total > 0)) return <div className="card empty">{A.loading ? 'Pick values are loading…' : 'Pick values are not available right now.'}</div>;
  const max = Math.max(...rows.map((r) => r.total));
  const years = rows.find((r) => r.years.length)?.years ?? [];
  const avg = rows.reduce((s, r) => s + r.total, 0) / rows.length;
  return (
    <div className="card pad">
      <div className="lo-legend">{years.map((y, i) => <span key={y}><i style={{ background: SLOT_COLORS[i] }} />{y}</span>)}<span className="muted">· league average {whole(avg)}</span></div>
      {rows.map((r, i) => (
        <div key={r.t.rosterId}>
          <button className="cap-row" onClick={() => setOpen(open === r.t.rosterId ? null : r.t.rosterId)} aria-expanded={open === r.t.rosterId}>
            <span className="rk mono">{i + 1}</span>
            <span className="cap-name"><b>{teamPeopleLabel(r.t.people)}</b><span className="muted small">{plural(r.count, 'pick')} · {r.firsts} firsts{r.acquired ? ` · ${r.acquired} from others` : ''}</span></span>
            <span className="cap-bar">{r.byYear.map((v, k) => <i key={k} style={{ width: `${(v / max) * 100}%`, background: SLOT_COLORS[k] }} />)}<span className="cap-avg" style={{ left: `${(avg / max) * 100}%` }} /></span>
            <b className="mono">{whole(r.total)}</b>
          </button>
          {open === r.t.rosterId && (
            <div className="cap-list">
              {r.picks.map((p) => <div key={p.id} className="ev"><div className="what">{p.label}<span className="muted small"> · {p.sub}</span></div><span className="mono">{whole(p.value)}</span></div>)}
              <Link className="eyebrow" to="/trade-center?tab=calc">Use these picks in the trade calculator ›</Link>
            </div>
          )}
        </div>
      ))}
      <p className="muted small" style={{ marginBottom: 0 }}>Values use the same scale as player trade values. Next year's picks use projected slots; later years use the round average, discounted 10% a year. The line on each bar is the league average.</p>
    </div>
  );
}

/** What each slot is worth, and a current player of about the same value for a feel. */
export function PickValueCurve({ cur }: { cur: SeasonData }) {
  const A = useAssets();
  const [round, setRound] = useState(1);
  if (!A.curve || !A.vals) return null;
  const teams = cur.teams.length;
  const season = String(Number(cur.season) + 1);
  const slots = Array.from({ length: teams }, (_, i) => pickValue(A.curve!.curve, season, round, i + 1, cur.season, teams));
  const roundAvg = Array.from({ length: A.rounds }, (_, r) => pickValue(A.curve!.curve, season, r + 1, null, cur.season, teams));
  const max = Math.max(...slots, 1);
  const like = (v: number) => {
    let best: [string, number] | null = null;
    for (const [id, pv] of A.vals!) if (pv.pos !== 'K' && pv.pos !== 'DEF' && pv.value > 0 && (!best || Math.abs(pv.value - v) < Math.abs(best[1] - v))) best = [id, pv.value];
    return best ? playerName(A.players.data, best[0]) : null;
  };
  const top = like(slots[0]);
  return (
    <div className="card pad">
      <div className="chips" style={{ marginBottom: 8 }}>{roundAvg.map((v, r) => <button key={r} className={`chip ${round === r + 1 ? 'on' : ''}`} onClick={() => setRound(r + 1)}>{ord(r + 1)} · avg {whole(v)}</button>)}</div>
      <div className="pv-bars">
        {slots.map((v, i) => <div key={i} className="pv-col" title={`${round}.${String(i + 1).padStart(2, '0')}: ${whole(v)}`}><span className="pv-num">{whole(v)}</span><i style={{ height: `${(v / max) * 100}%` }} /><em>{round}.{String(i + 1).padStart(2, '0')}</em></div>)}
      </div>
      <p className="small" style={{ marginBottom: 0 }}>{top ? <>Pick {round}.01 is worth about what <b>{top}</b> is worth today. </> : null}<span className="muted">Built from what past GLDL picks turned into. It's an estimate, not a promise.</span></p>
    </div>
  );
}

/** Pick trading: picks each current team has bought and sold in trades, all seasons. */
export function PickTradeActivity({ cur, events }: { cur: SeasonData; events: { kind: string; legs: { asset: string; from: number | null; to: number | null }[] }[] }) {
  const rows = cur.teams.map((t) => {
    let inn = 0, out = 0;
    for (const e of events) if (e.kind === 'trade') for (const l of e.legs) if (l.asset.startsWith('pick:')) { if (l.to === t.rosterId) inn++; if (l.from === t.rosterId) out++; }
    return { t, inn, out };
  }).sort((a, b) => (b.inn + b.out) - (a.inn + a.out));
  const max = Math.max(1, ...rows.map((r) => Math.max(r.inn, r.out)));
  if (!rows.some((r) => r.inn + r.out)) return <div className="card empty">No picks have been traded yet.</div>;
  return (
    <div className="card pad">
      <div className="lo-legend"><span><i style={{ background: 'var(--ok)' }} />Picks received</span><span><i style={{ background: 'var(--red)' }} />Picks sent</span></div>
      {rows.map((r) => (
        <div key={r.t.rosterId} className="pt-row">
          <span className="small"><b>{teamPeopleLabel(r.t.people)}</b></span>
          <span className="pt-split"><span className="pt-l"><i style={{ width: `${(r.out / max) * 100}%` }} /></span><span className="pt-r"><i style={{ width: `${(r.inn / max) * 100}%` }} /></span></span>
          <span className="mono small">−{r.out} / +{r.inn}</span>
        </div>
      ))}
      <p className="muted small" style={{ marginBottom: 0 }}>Counts every pick that changed hands in a trade since 2022, including picks later traded again.</p>
    </div>
  );
}

/** First rounds of past drafts: who picked whom, and what that player is worth now. */
export function PastFirstRounds({ cur, events, vals, players }: { cur: SeasonData; events: { kind: string; season: string; legs: { asset: string; to: number | null }[]; draft?: { round: number; pickNo: number; slot: number; pick: string } }[]; vals?: Map<string, { value: number; pos: string }>; players?: Record<string, never> }) {
  const seasons = [...new Set(events.filter((e) => e.kind === 'draft').map((e) => e.season))].sort().reverse();
  const [s, setS] = useState(seasons[0] ?? '');
  if (!seasons.length) return null;
  const name = (rid: number | null) => teamPeopleLabel(cur.teams.find((t) => t.rosterId === rid)?.people ?? []) || `Roster ${rid}`;
  const firsts = events.filter((e) => e.kind === 'draft' && e.season === (s || seasons[0]) && e.draft?.round === 1).sort((a, b) => a.draft!.pickNo - b.draft!.pickNo);
  const ranked = [...firsts].map((e) => vals?.get(e.legs[0].asset.slice(7))?.value ?? 0).sort((a, b) => b - a);
  return (
    <div className="card pad">
      <div className="chips" style={{ marginBottom: 6 }}>{seasons.map((x) => <button key={x} className={`chip ${x === (s || seasons[0]) ? 'on' : ''}`} onClick={() => setS(x)}>{x}</button>)}</div>
      {firsts.map((e) => {
        const pid = e.legs[0].asset.slice(7); const v = vals?.get(pid)?.value;
        const orig = parsePick(e.draft!.pick).orig; const by = e.legs[0].to;
        const rank = v != null ? ranked.indexOf(v) + 1 : null;
        return (
          <div key={pid} className="ev">
            <div className="what"><span className="mono small">1.{String(e.draft!.pickNo).padStart(2, '0')}</span> <Link to={`/explore/player/${pid}`}>{playerName(players, pid)}</Link>
              <span className="muted small"> · {name(by)}{orig !== by ? ` (via ${name(orig)})` : ''}</span></div>
            <span className="mono small">{v != null ? `${whole(v)}${rank ? ` · #${rank} of round` : ''}` : '—'}</span>
          </div>
        );
      })}
      <p className="muted small" style={{ marginBottom: 0 }}>Value is today's trade value. "#N of round" ranks the first-rounders by what they're worth now. <Link to="/draft?tab=history&part=classes">Every pick and class grade ›</Link></p>
    </div>
  );
}
