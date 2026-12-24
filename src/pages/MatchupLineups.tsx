// Lineups on the matchup page. List (the default): both teams side by side, slot by slot, then benches and, for current
// games, IR. Field: each lineup drawn as a formation, one tap away and remembered.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { lineDecimals, num, runLine } from '../lib/format';
import { usePref } from '../lib/hooks';
import type { SMatchup, SPlayer } from '../lib/sleeper';
import { playerName, playerPositions } from '../lib/allData';
import { optimalLineup } from '../lib/analytics';
import type { LineIndex } from '../lib/weekdata';
import { teamPeopleLabel, shortPeople, type Team } from '../lib/model';
import { playerState, type NflState } from '../lib/gameday';
import { awayText, statusOn, teamOn, type NflFile } from '../lib/nfl';
import { Num } from '../components/kit';
import { showProj } from '../components/prefs';

export const SLOT_LABEL: Record<string, string> = { SUPER_FLEX: 'WRTQ', FLEX: 'WRT', REC_FLEX: 'WT', WRRB_FLEX: 'WR' };
export interface LineupCtx {
  ta: Team; tb: Team; ma: SMatchup; mb: SMatchup; slots: string[]; allSlots: string[]; players?: Record<string, SPlayer>;
  /** this week's stat lines or projections */ idx?: LineIndex; /** pre-game projections */ proj?: LineIndex;
  week: number; upcoming: boolean; done: boolean; nfl: Map<string, NflState>; byeTeams: Set<string>;
  /** what every NFL player did each week that season (his team then, injuries then) */ hist: NflFile | null;
  /** IR, only known for current games */ irFor: (rosterId: number) => string[] | null; avg?: Map<string, number>;
}

/** The NFL team he was on that week: his own stat line first, then the week's rosters, then (current games only) today's. */
export function clubOf(c: Pick<LineupCtx, 'idx' | 'hist' | 'week' | 'done' | 'players'>, pid: string): string | undefined {
  if (/^[A-Z]{2,3}$/.test(pid)) return pid;
  return (c.done ? c.idx?.get(pid)?.line.team ?? teamOn(c.hist, pid, c.week) : undefined) ?? c.players?.[pid]?.team ?? c.idx?.get(pid)?.line.team ?? undefined;
}
interface P { pid: string; pos: string; team?: string; vs?: string | null; pts: number | null; proj: number | null; /** BYE, OUT, Q … */ flag: string; /** why he has no points */ away: string | null }
export function describe(c: LineupCtx, pid: string, raw: number | undefined): P {
  const pos = playerPositions(c.players, pid)[0] ?? '', l = c.idx?.get(pid), team = clubOf(c, pid);
  const bye = !raw && (c.done && c.hist ? statusOn(c.hist, pid, c.week) === 'b' : !!team && c.byeTeams.has(team));
  const notYet = c.upcoming || (!c.done && !raw && playerState(pid, c.players, c.nfl) === 'pre');
  const inj = c.done ? undefined : c.players?.[pid]?.injury_status;
  const away = bye ? 'Bye' : c.done && !raw ? awayText(c.hist, pid, c.week) : null;
  return { pid, pos, team, vs: l?.line.opponent, pts: bye || notYet ? null : away && !raw ? 0 : raw ?? 0, proj: c.proj?.get(pid)?.pts ?? null, away,
    flag: bye ? 'BYE' : inj === 'Questionable' ? 'Q' : inj === 'Doubtful' ? 'D' : inj === 'Out' ? 'OUT' : inj === 'IR' ? 'IR' : inj === 'Suspended' ? 'SUS' : '' };
}

function Row({ c, pid, raw, right, avg }: { c: LineupCtx; pid?: string; raw?: number; right?: boolean; avg?: number }) {
  if (!pid || pid === '0') return <div className={`lu-row empty ${right ? 'right' : ''}`}><span className="pn">{pid === undefined ? '' : 'Empty'}</span><span className="pp">{pid === undefined ? '' : '—'}</span></div>;
  const p = describe(c, pid, raw);
  const meta = [p.team, p.vs ? `vs ${p.vs}` : null, p.away && p.away !== 'Bye' ? p.away : null].filter(Boolean).join(' · ');
  return (
    <div className={`lu-row mg p-${c.players?.[pid]?.position ?? 'X'} ${right ? 'right' : ''}`}>
      <span className="lu-who"><Link to={`/explore/player/${pid}`} className="pn">{playerName(c.players, pid)}</Link>
        <span className="pm">{meta}{avg != null ? <span className="hide-m">{meta ? ' · ' : ''}avg {num(avg)}</span> : null}{p.flag && p.flag !== 'BYE' ? <b className="fc-flag"> {p.flag}</b> : null}</span></span>
      <span className="pp">{p.flag === 'BYE' ? <small className="lu-tag">Bye</small> : p.pts == null ? '—' : num(p.pts)}{showProj() && p.proj != null && p.flag !== 'BYE' && <small>proj {num(p.proj)}</small>}</span>
    </div>
  );
}

function List({ c, totals }: { c: LineupCtx; totals: [number, number] }) {
  const side = (m: SMatchup, rid: number) => {
    const ir = c.irFor(rid) ?? [], st = new Set(m.starters ?? []);
    const val = (p: string) => (c.upcoming ? c.proj?.get(p)?.pts ?? 0 : m.players_points?.[p] ?? c.proj?.get(p)?.pts ?? 0);
    return { ir, bench: (m.players ?? []).filter((p) => !st.has(p) && !ir.includes(p)).sort((x, y) => val(y) - val(x)) };
  };
  const A = side(c.ma, c.ta.rosterId), B = side(c.mb, c.tb.rosterId);
  const left = (m: SMatchup, ir: string[]) => {
    if (!c.done || !c.players || !m.players_points) return null;
    const x = optimalLineup((m.players ?? []).filter((id) => !ir.includes(id)).map((id) => ({ id, positions: playerPositions(c.players, id), points: m.players_points![id] ?? 0 })), c.allSlots).total - (m.points ?? 0);
    return x < 0.01 ? 'Best lineup possible' : `${num(x)} left on the bench`;
  };
  const la = left(c.ma, A.ir), lb = left(c.mb, B.ir);
  const pairs = <T,>(a: T[], b: T[]) => Array.from({ length: Math.max(a.length, b.length) }, (_, i) => [a[i], b[i]] as const);
  const slot = (label: string, key: string) => <div key={key} className="lu-slot"><span className={`pos ${label}`}>{label}</span></div>;
  const dec = c.done ? lineDecimals(totals[0], totals[1]) : runLine(totals[0], totals[1]).d;
  return (
    <div className="card lu-card">
      <div className="lineups">
        <div className="lu-head">{shortPeople(c.ta.people)}</div><div className="lu-head" /><div className="lu-head r">{shortPeople(c.tb.people)}</div>
        {c.slots.map((s, i) => { const a = c.ma.starters?.[i], b = c.mb.starters?.[i]; return [
          <Row key={`a${i}`} c={c} pid={a ?? '0'} raw={c.ma.starters_points?.[i]} avg={a ? c.avg?.get(a) : undefined} />,
          <div key={`s${i}`} className="lu-slot"><span className={`pos ${s}`}>{SLOT_LABEL[s] ?? s}</span></div>,
          <Row key={`b${i}`} c={c} pid={b ?? '0'} raw={c.mb.starters_points?.[i]} right avg={b ? c.avg?.get(b) : undefined} />,
        ]; })}
        <div className="lu-row tot"><span className="pn">Total</span><span className="pp">{c.upcoming ? '—' : <Num value={totals[0]} decimals={dec} />}</span></div><div className="lu-slot tot" /><div className="lu-row right tot"><span className="pn">Total</span><span className="pp">{c.upcoming ? '—' : <Num value={totals[1]} decimals={dec} />}</span></div>
        <div className="lu-sub"><b>Bench</b>{la && <span>{la}</span>}</div><div className="lu-sub" /><div className="lu-sub r"><b>Bench</b>{lb && <span>{lb}</span>}</div>
        {pairs(A.bench, B.bench).map(([a, b], i) => [<Row key={`ba${i}`} c={c} pid={a} raw={a ? c.ma.players_points?.[a] : undefined} />, slot('BN', `bs${i}`), <Row key={`bb${i}`} c={c} pid={b} raw={b ? c.mb.players_points?.[b] : undefined} right />])}
        {A.ir.length + B.ir.length > 0 && <><div className="lu-sub"><b>IR</b><span>{A.ir.length} of 4</span></div><div className="lu-sub" /><div className="lu-sub r"><b>IR</b><span>{B.ir.length} of 4</span></div>
          {pairs(A.ir, B.ir).map(([a, b], i) => [<Row key={`ia${i}`} c={c} pid={a} />, slot('IR', `is${i}`), <Row key={`ib${i}`} c={c} pid={b} right />])}</>}
      </div>
    </div>
  );
}

// ---- the field view: receivers and tight ends on the line, quarterbacks behind them, running backs in the backfield,
// kicker and defense below. Flex players line up at their real position.
interface FCard extends P { key: string; slot: string; name: string }
function shortName(players: Record<string, SPlayer> | undefined, pid: string, pos: string) {
  const full = playerName(players, pid); if (pos === 'DEF') return full.split(' ').slice(-1)[0];
  const parts = full.split(' '); return parts.length > 1 ? `${parts[0][0]}. ${parts.slice(1).join(' ')}` : full;
}
function formation(c: LineupCtx, m: SMatchup, irIds: string[]) {
  const make = (pid: string, slot: string, i: number, raw: number | undefined): FCard => { const d = describe(c, pid, raw); return { ...d, pos: d.pos || slot, key: `${pid}-${i}`, slot, name: shortName(c.players, pid, d.pos) }; };
  const cards: FCard[] = c.slots.map((slot, i) => { const pid = m.starters?.[i]; return !pid || pid === '0' ? { key: `e${i}`, slot, pos: slot, pid: '', name: 'Empty', flag: '', pts: null, proj: null, away: null } : make(pid, slot, i, m.starters_points?.[i]); });
  const ir = new Set(irIds), starters = new Set(m.starters ?? []);
  const rank = (x: FCard) => x.pts ?? x.proj ?? -1;
  const bench = (m.players ?? []).filter((pid) => !starters.has(pid) && !ir.has(pid)).map((pid, i) => make(pid, 'BN', 100 + i, m.players_points?.[pid])).sort((x, y) => rank(y) - rank(x));
  const special = cards.filter((x) => ['K', 'DEF'].includes(x.slot) || ['K', 'DEF'].includes(x.pos)), field = cards.filter((x) => !special.includes(x));
  const at = (p: string) => field.filter((x) => x.pos === p), [qbs, backs, tes, wrs] = [at('QB'), at('RB'), at('TE'), at('WR')];
  const other = field.filter((x) => !['QB', 'RB', 'TE', 'WR'].includes(x.pos));
  const lineWr = wrs.slice(0, Math.max(0, 4 - tes.length)), slotWr = wrs.slice(lineWr.length);
  const line = lineWr.length ? [lineWr[0], ...tes, ...lineWr.slice(1)] : [...tes];
  return { rows: [line, [...slotWr.filter((_, i) => i % 2 === 0), ...qbs, ...slotWr.filter((_, i) => i % 2 === 1)], [...backs, ...other]].filter((r) => r.length), special, bench, ir: irIds.map((pid, i) => ({ ...make(pid, 'IR', 200 + i, undefined), pts: null, proj: null })) };
}
function FieldCard({ c, lineProj }: { c: FCard; lineProj: boolean }) {
  const ok = showProj(), over = c.pts != null && c.proj != null && c.pts >= c.proj;
  const bar = c.pts == null || c.proj == null ? 0 : Math.min(100, Math.round((c.pts / Math.max(c.pts, c.proj, 0.01)) * 100));
  const body = (
    <>
      <span className={`fc-top pos-bg-${c.pos} ${c.slot === 'IR' ? 'is-ir' : ''}`}><span>{SLOT_LABEL[c.slot] ?? c.slot}</span>{c.pos !== c.slot && c.pid && <span>{c.pos}</span>}</span>
      <span className="fc-body">
        <span className="fc-pts">{c.flag === 'BYE' ? 'BYE' : c.slot === 'IR' ? 'IR' : c.pts == null ? '—' : <Num value={c.pts} />}</span>
        <span className="fc-name">{c.name}</span>
        <span className="fc-nfl">{[c.team, c.vs ? `vs ${c.vs}` : null].filter(Boolean).join(' ')}{c.flag && c.flag !== 'BYE' && <b className="fc-flag"> {c.flag}</b>}</span>
        {c.proj != null && ok && c.flag !== 'BYE' && <span className="fc-bar"><i style={{ width: `${bar}%` }} className={over ? 'up' : ''} /></span>}
        {c.slot === 'IR' ? <span className="fc-proj">On IR</span> : c.flag === 'BYE' ? null : c.away ? <span className="fc-proj">{c.away}</span>
          : c.pts == null && c.pid ? <span className="fc-proj">yet to play{ok && c.proj != null ? ` · proj ${num(c.proj)}` : ''}</span> : lineProj && ok && c.proj != null ? <span className="fc-proj">proj {num(c.proj)}</span> : null}
      </span>
    </>
  );
  return c.pid ? <Link to={`/explore/player/${c.pid}`} className="fcard">{body}</Link> : <span className="fcard empty">{body}</span>;
}
function Field({ c }: { c: LineupCtx }) {
  const [pick, setPick] = useState<0 | 1>(0);
  const sides = [[c.ta, c.ma], [c.tb, c.mb]] as const;
  return (
    <>
      <div className="form-pick" role="tablist" aria-label="Pick a lineup">{sides.map(([t], i) => <button key={i} role="tab" aria-selected={pick === i} className={pick === i ? 'on' : ''} onClick={() => setPick(i as 0 | 1)}>{t.teamName}</button>)}</div>
      <div className="form-grid">
        {sides.map(([t, m], i) => {
          const irIds = c.irFor(t.rosterId), f = formation(c, m, irIds ?? []);
          return (
            <section key={i} className={`formation ${pick === i ? 'shown' : ''}`} aria-label={`${t.teamName} lineup`}>
              <div className="form-title"><b>{t.teamName}</b><span>{teamPeopleLabel(t.people)}</span></div>
              <div className="field"><div className="field-los">Line of scrimmage</div>{f.rows.map((r, j) => <div key={j} className={`field-row ${j === 0 ? 'line' : ''}`}>{r.map((x) => <FieldCard key={x.key} c={x} lineProj />)}</div>)}</div>
              {f.special.length > 0 && <div className="field-special"><span>Kicker and defense</span><div className="field-row">{f.special.map((x) => <FieldCard key={x.key} c={x} lineProj />)}</div></div>}
              <div className="sideline"><div className="sideline-h"><b>Bench · {f.bench.length}</b></div>{f.bench.length ? <div className="sideline-row">{f.bench.map((x) => <FieldCard key={x.key} c={x} lineProj />)}</div> : <div className="muted small">No bench data.</div>}</div>
              {irIds && <div className="sideline ir"><div className="sideline-h"><b>Injured reserve · {f.ir.length} of 4</b><span>Doesn’t count toward roster limits</span></div>{f.ir.length ? <div className="sideline-row">{f.ir.map((x) => <FieldCard key={x.key} c={x} lineProj={false} />)}</div> : <div className="muted small">Empty</div>}</div>}
            </section>);
        })}
      </div>
      <div className="form-key"><span><i className="up" /> beat projection</span><span><i /> under projection</span>{!c.done && <><span>— yet to play</span><span><b className="fc-flag">Q</b> questionable</span></>}</div>
    </>
  );
}

export function Lineups({ c, totals }: { c: LineupCtx; totals: [number, number] }) {
  const [view, setView] = usePref<'list' | 'field'>('matchup.lineups', 'list');
  return (
    <>
      <div className="lu-view"><span className="muted small">{view === 'list' ? 'Side by side, benches below' : 'Each lineup as a formation'}</span><div className="seg" role="group" aria-label="Lineup view"><button className={view === 'list' ? 'on' : ''} aria-pressed={view === 'list'} onClick={() => setView('list')}>List</button><button className={view === 'field' ? 'on' : ''} aria-pressed={view === 'field'} onClick={() => setView('field')}>Field</button></div></div>
      {view === 'list' ? <List c={c} totals={totals} /> : <Field c={c} />}
    </>
  );
}
