// The award race, week by week: whoever leads is the line on top and everyone else is drawn by how far behind he was, so
// lead changes are where lines cross. Every contender counts each week, not just today's top five.
import { AwardIcon } from './art';
import { useMemo, useState } from 'react';
import type { Game, SeasonData } from '../lib/model';
import { shortPeople, teamPeopleLabel } from '../lib/model';
import type { WeekRoster } from '../lib/moves';
import { playerName } from '../lib/allData';
import { int, margin, plural, scoreLine, whole } from '../lib/format';
import { LineChart } from './LineChart';
import { useMyTeam } from '../lib/myTeam';

type Race = 'mvp' | 'moty' | 'unlucky';
const RACES: [Race, string, string][] = [['mvp', 'MVP', 'points while on a GLDL roster'], ['moty', 'Manager of the Year', 'points for'], ['unlucky', 'Unluckiest Team', 'most points against, the award’s rule']];
interface Line { id: string; name: string; short: string; tot: number[]; /** both managers of a joint team */ two?: boolean }
export interface RaceData { lines: Line[]; /** who led after each week */ leaders: Line[]; changes: number }

/** Running totals for every contender, the leader after each week, and the lines worth drawing: the final top five plus
 *  anyone who ever led. */
export function raceData(all: Line[], weeks: number): RaceData | null {
  if (!all.length || weeks < 2) return null;
  const leaders = Array.from({ length: weeks }, (_, i) => all.reduce((b, l) => (l.tot[i] > b.tot[i] + 1e-9 ? l : b), all[0]));
  const final = [...all].sort((a, b) => b.tot[weeks - 1] - a.tot[weeks - 1]), keep = new Set([...final.slice(0, 5), ...leaders].map((l) => l.id));
  return { lines: final.filter((l) => keep.has(l.id)), leaders, changes: leaders.filter((l, i) => i > 0 && l.id !== leaders[i - 1].id).length };
}

export function AwardRace({ sd, games, wr, regW, lastWk, players }: { sd: SeasonData; games: Game[]; wr: WeekRoster[]; regW: number; lastWk: number; players?: Record<string, never> }) {
  const hasPP = wr.some((w) => Object.keys(w.pp).length);
  const [picked, setRace] = useState<Race | null>(null), race = picked ?? (hasPP ? 'mvp' : 'moty'); // MVP needs player points, which load a moment later
  const weeks = Math.min(lastWk, regW), { me } = useMyTeam(), mine = me ? sd.teams.find((t) => t.people.includes(me as never)) : undefined;
  const R = useMemo(() => {
    const per = new Map<string, number[]>(), at = (k: string) => { let a = per.get(k); if (!a) per.set(k, (a = Array(weeks).fill(0))); return a; };
    if (race === 'mvp') { for (const w of wr) if (w.week <= weeks) for (const pid of w.players) at(pid)[w.week - 1] += w.pp[pid] ?? 0; }
    else for (const g of games) if (g.season === sd.season && g.type === 'regular' && g.final && g.weeks[0] <= weeks) for (const [me, op] of [[g.a, g.b], [g.b, g.a]]) at(String(me.rosterId))[g.weeks[0] - 1] += race === 'moty' ? me.points : op.points;
    const label = (id: string): [string, string] => { if (race === 'mvp') { const n = playerName(players, id); return [n, n.split(' ').slice(1).join(' ') || n]; } const p = sd.teams.find((t) => t.rosterId === Number(id))?.people ?? []; return [teamPeopleLabel(p) || `Roster ${id}`, shortPeople(p) || `Roster ${id}`]; };
    return raceData([...per].map(([id, a]) => { let s = 0; const [name, short] = label(id); return { id, name, short, two: name.includes(' & '), tot: a.map((v) => (s += v)) }; }), weeks);
  }, [race, wr, games, sd, weeks, players]);
  if (weeks < 2) return null;
  const over = weeks >= regW, chips = <div className="chips" role="group" aria-label="Which race" style={{ marginBottom: 6 }}>{RACES.map(([k, l]) => <button key={k} className={`chip ${race === k ? 'on' : ''}`} aria-pressed={race === k} onClick={() => setRace(k)}>{l}</button>)}</div>;
  if (!R || R.lines.every((l) => l.tot[weeks - 1] === 0)) return <div className="card pad" style={{ marginTop: 10 }}><h3 style={{ marginTop: 0 }}>Week-by-week race</h3>{chips}<div className="empty">This race needs player points, which haven't loaded.</div></div>;
  const top = R.leaders.map((l, i) => l.tot[i]), last = R.lines[0], second = R.lines[1];
  const led = new Map<string, number>(); for (const l of R.leaders) led.set(l.id, (led.get(l.id) ?? 0) + 1);
  const most = [...led].sort((a, b) => b[1] - a[1])[0], mostL = R.leaders.find((l) => l.id === most[0])!;
  const lead = second ? scoreLine(last.tot[weeks - 1], second.tot[weeks - 1]) : null;
  return (
    <div className="card pad" style={{ marginTop: 10 }}>
      <div className="sechead" style={{ marginTop: 0 }}><h3>Week-by-week race</h3><span className="eyebrow">Through Week {weeks}{over ? '' : ` of ${regW}`}</span></div>
      {chips}
      <p className="small" style={{ margin: '4px 0 8px' }}><b>{last.name}</b> {over ? 'finished on top' : 'leads'}{lead ? ` by ${lead.margin}` : ''}. {R.changes ? `The lead changed ${plural(R.changes, 'time')}; ${mostL.id === last.id ? (last.two ? 'they' : 'he') : mostL.name} led after ${most[1]} of ${weeks} weeks.` : `${last.two ? 'They' : 'He'} led from start to finish.`}</p>
      <LineChart label={`${RACES.find(([k]) => k === race)![1]} race, points behind the leader`} height={260} max={0} fmt={(v) => (Math.abs(v) < 0.005 ? 'Lead' : `−${margin(-v)}`)} labels={Array.from({ length: weeks }, (_, i) => `Wk ${i + 1}`)}
        series={R.lines.map((l, i) => ({ id: l.id, name: l.name, short: `${int(l.tot[weeks - 1])} ${l.short}`, color: i < 5 ? undefined : 'var(--quiet)', values: l.tot.map((v, w) => Math.round((v - top[w]) * 100) / 100) })).map((s, i) => ({ ...s, color: s.color ?? `var(--c${i + 1})` }))}
        focus={race === 'mvp' ? null : mine ? String(mine.rosterId) : null} tip={(i) => <small>{R.leaders[i].name} led with {whole(top[i])}</small>} />
      <details style={{ marginTop: 6 }}><summary className="small" style={{ cursor: 'pointer' }}>Leader after each week</summary>
        <div className="ar-weeks">{R.leaders.map((l, i) => <span key={i} className="small"><b className="mono">Wk {i + 1}</b> {l.name} <span className="muted">{whole(l.tot[i])}</span></span>)}</div>
      </details>
      <p className="muted small" style={{ marginBottom: 0 }}>The top line is whoever led after that week; the others sit as far below as they were behind in {RACES.find(([k]) => k === race)![2]}. The number beside each name is the total{over ? '' : ' so far'}.</p>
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
      {rows.map((r) => {
        // the leader, the runner-up and the gap share decimals, so the gap is what the two numbers show
        const sl = r.nv != null ? scoreLine(r.v, r.nv) : null;
        return (
          <div key={r.award} className="ev">
            <AwardIcon name={r.award} size={34} /><div style={{ flex: 1, minWidth: 0 }}><div className="eyebrow">{r.award}</div><div className="what">{r.lead}</div>{r.next && sl && <div className="small muted">Next: {r.next} ({sl.b}), {sl.margin} back</div>}</div>
            <div className="mono" style={{ textAlign: 'right' }}><b>{sl ? sl.a : whole(r.v)}</b>{live && <div className="small muted">pace {whole(pace(r.v))}</div>}</div>
          </div>
        );
      })}
      <p className="muted small" style={{ margin: '6px 0 0' }}>{live ? `Through Week ${weeks} of ${regW}. Pace keeps each leader's average per week to Week ${regW}: a projection, not a result.` : `Regular season final (Week ${regW}). Officials confirm the winners at the meeting.`}</p>
    </div>
  );
}
