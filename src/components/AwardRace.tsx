// Week-by-week award race: running totals for the top contenders, with a dashed line for each one's pace
// to the end of the regular season. Pace lines are projections and are labeled that way.
import { useState } from 'react';
import type { Game, SeasonData } from '../lib/model';
import { teamPeopleLabel } from '../lib/model';
import type { WeekRoster } from '../lib/moves';
import { playerName } from '../lib/allData';
import { whole } from '../lib/format';

const COLORS = ['var(--gold)', 'var(--blue-2)', '#e0603a', '#7a8fa3', '#1f8a57'];
type Race = 'mvp' | 'moty' | 'unlucky';
const RACES: [Race, string][] = [['mvp', 'MVP'], ['moty', 'Manager of the Year'], ['unlucky', 'Unluckiest Team']];

interface Line { id: string; label: string; pts: number[] }

export function AwardRace({ sd, games, wr, regW, lastWk, players }: { sd: SeasonData; games: Game[]; wr: WeekRoster[]; regW: number; lastWk: number; players?: Record<string, never> }) {
  const hasPP = wr.some((w) => Object.keys(w.pp).length);
  const [race, setRace] = useState<Race>(hasPP ? 'mvp' : 'moty');
  const weeks = Math.min(lastWk, regW);
  if (weeks < 2) return null;
  const team = (r: number) => teamPeopleLabel(sd.teams.find((t) => t.rosterId === r)?.people ?? []) || `Roster ${r}`;
  const cum = (per: Map<string, number[]>) => [...per.entries()].map(([id, a]) => { let s = 0; return { id, pts: a.map((v) => (s += v)) }; });
  let lines: Line[] = [];
  if (race === 'mvp') {
    const per = new Map<string, number[]>();
    for (const w of wr) if (w.week <= weeks) for (const pid of w.players) { const a = per.get(pid) ?? Array(weeks).fill(0); a[w.week - 1] += w.pp[pid] ?? 0; per.set(pid, a); }
    lines = cum(per).map((x) => ({ ...x, label: playerName(players, x.id) }));
  } else {
    const per = new Map<string, number[]>();
    for (const g of games) if (g.season === sd.season && g.type === 'regular' && g.final && g.weeks[0] <= weeks) for (const [me, op] of [[g.a, g.b], [g.b, g.a]]) {
      const k = String(me.rosterId); const a = per.get(k) ?? Array(weeks).fill(0); a[g.weeks[0] - 1] += race === 'moty' ? me.points : op.points; per.set(k, a);
    }
    lines = cum(per).map((x) => ({ ...x, label: team(Number(x.id)) }));
  }
  lines = lines.sort((a, b) => b.pts[weeks - 1] - a.pts[weeks - 1]).slice(0, 5);
  const chips = <div className="chips" style={{ marginBottom: 6 }}>{RACES.map(([k, l]) => <button key={k} className={`chip ${race === k ? 'on' : ''}`} onClick={() => setRace(k)}>{l}</button>)}</div>;
  if (!lines.length) return <div className="ar card pad" style={{ marginTop: 10 }}><h3 style={{ marginTop: 0 }}>Week-by-week race</h3>{chips}<div className="empty">This race needs player points, which haven't loaded.</div></div>;
  const pace = (l: Line) => (l.pts[weeks - 1] / weeks) * regW;
  const maxY = Math.max(...lines.map(pace), ...lines.map((l) => l.pts[weeks - 1]), 1);
  const W = 320, H = 170, padL = 4, padR = 4;
  const x = (w: number) => padL + ((w - 1) / Math.max(1, regW - 1)) * (W - padL - padR);
  const y = (v: number) => H - 14 - (v / maxY) * (H - 24);
  // who led after each week
  const leaderBy = Array.from({ length: weeks }, (_, i) => lines.reduce((b, l) => (l.pts[i] > b.pts[i] ? l : b), lines[0]));
  const changes = leaderBy.filter((l, i) => i === 0 || leaderBy[i - 1].id !== l.id).length - 1;
  return (
    <div className="ar card pad" style={{ marginTop: 10 }}>
      <div className="sechead" style={{ marginTop: 0 }}><h3>Week-by-week race</h3><span className="tag tent">pace = projected</span></div>
      {chips}
      <svg viewBox={`0 0 ${W} ${H}`} className="ar-svg" role="img" aria-label="Running totals by week">
        {weeks < regW && <rect x={x(weeks)} y={0} width={x(regW) - x(weeks)} height={H - 14} fill="var(--tint)" opacity=".6" />}
        {lines.map((l, i) => (
          <g key={l.id}>
            <polyline fill="none" stroke={COLORS[i]} strokeWidth={i === 0 ? 2.6 : 1.8} points={l.pts.map((v, k) => `${x(k + 1)},${y(v)}`).join(' ')} />
            {weeks < regW && <line x1={x(weeks)} y1={y(l.pts[weeks - 1])} x2={x(regW)} y2={y(pace(l))} stroke={COLORS[i]} strokeWidth="1.4" strokeDasharray="4 3" />}
          </g>
        ))}
        {[1, Math.ceil(regW / 2), regW].map((w) => <text key={w} x={x(w)} y={H - 2} fontSize="9" textAnchor={w === 1 ? "start" : w === regW ? "end" : "middle"} fill="var(--muted)">Wk {w}</text>)}
      </svg>
      {lines.map((l, i) => (
        <div key={l.id} className="ar-row"><i style={{ background: COLORS[i] }} /><span className="small"><b>{l.label}</b></span>
          <span className="mono small">{whole(l.pts[weeks - 1])}{weeks < regW ? ` · pace ${whole(pace(l))}` : ''}</span></div>
      ))}
      <details style={{ marginTop: 6 }}><summary className="small" style={{ cursor: 'pointer' }}>Leader after each week{changes > 0 ? ` · lead changed ${changes} time${changes > 1 ? 's' : ''}` : ''}</summary>
        <div className="ar-weeks">{leaderBy.map((l, i) => <span key={i} className="small"><b className="mono">Wk {i + 1}</b> {l.label} <span className="muted">{whole(l.pts[i])}</span></span>)}</div>
      </details>
      <p className="muted small" style={{ marginBottom: 0 }}>Solid lines are actual running totals among the current top five. Dashed lines keep each one's average per week to Week {regW}; that is a projection, not a result.</p>
    </div>
  );
}

/** Home card: who leads the points-based awards, with each leader's pace while the regular season is still going. */
export function AwardSnapshot({ sd, games, wr, regW, lastWk, players }: { sd: SeasonData; games: Game[]; wr: WeekRoster[]; regW: number; lastWk: number; players?: Record<string, never> }) {
  const weeks = Math.min(lastWk, regW);
  if (weeks < 1) return null;
  const team = (r: number) => teamPeopleLabel(sd.teams.find((t) => t.rosterId === r)?.people ?? []) || `Roster ${r}`;
  const pts = new Map<string, number>();
  for (const w of wr) if (w.season === sd.season && w.week <= weeks) for (const pid of w.players) pts.set(pid, (pts.get(pid) ?? 0) + (w.pp[pid] ?? 0));
  const pf = new Map<number, number>(), pa = new Map<number, number>();
  for (const g of games) if (g.season === sd.season && g.type === 'regular' && g.final && g.weeks[0] <= weeks) for (const [me, op] of [[g.a, g.b], [g.b, g.a]]) { pf.set(me.rosterId, (pf.get(me.rosterId) ?? 0) + me.points); pa.set(me.rosterId, (pa.get(me.rosterId) ?? 0) + op.points); }
  const top2 = <K,>(m: Map<K, number>) => [...m].sort((a, b) => b[1] - a[1]).slice(0, 2);
  const live = weeks < regW;
  const pace = (v: number) => (v / weeks) * regW;
  const rows: { award: string; lead: string; v: number; next?: string; nv?: number }[] = [];
  const mvp = top2(pts); if (mvp.length) rows.push({ award: 'MVP', lead: playerName(players, mvp[0][0]), v: mvp[0][1], next: mvp[1] ? playerName(players, mvp[1][0]) : undefined, nv: mvp[1]?.[1] });
  const mo = top2(pf); if (mo.length) rows.push({ award: 'Manager of the Year', lead: team(mo[0][0]), v: mo[0][1], next: mo[1] ? team(mo[1][0]) : undefined, nv: mo[1]?.[1] });
  const un = top2(pa); if (un.length) rows.push({ award: 'Unluckiest Team', lead: team(un[0][0]), v: un[0][1], next: un[1] ? team(un[1][0]) : undefined, nv: un[1]?.[1] });
  if (!rows.length) return null;
  return (
    <div className="card pad aw-snap">
      {rows.map((r) => (
        <div key={r.award} className="ev">
          <div><div className="eyebrow">{r.award}</div><div className="what">{r.lead}</div>{r.next && <div className="small muted">Next: {r.next} ({whole(r.nv!)}), {whole(r.v - r.nv!)} back</div>}</div>
          <div className="mono" style={{ textAlign: 'right' }}><b>{whole(r.v)}</b>{live && <div className="small muted">pace {whole(pace(r.v))}</div>}</div>
        </div>
      ))}
      <p className="muted small" style={{ margin: '6px 0 0' }}>{live ? `Through Week ${weeks} of ${regW}. Pace keeps each leader's average per week to Week ${regW}: a projection, not a result.` : `Regular season final (Week ${regW}). Officials confirm the winners at the meeting.`}</p>
    </div>
  );
}
