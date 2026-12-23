import { pickLabel } from '../lib/moves';
import { liveParams } from '../lib/query';
// Keeper cut review: players released between the end of a season and the June 30 keeper deadline (D2),
// where they landed, what they scored for their new teams, games against the team that cut them, and
// players who came back.
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAll, useMoves, usePlayers } from './exploreData';
import { useMyPerson } from '../lib/gameday';
import { playerName, playerPositions } from '../lib/allData';
import { teamPeopleLabel, type SeasonData, shortLabel } from '../lib/model';
import type { MoveEvent, WeekRoster } from '../lib/moves';
import type { SMatchup } from '../lib/sleeper';
import { usePageTab, useResetParams } from '../components/nav';
import { DataStatus, matchupLink } from '../components/ui';
import { Skeleton } from '../components/kit';
import { margin, whole } from '../lib/format';

/** Cut window for keeper year Y: after the last waiver run of Y−1 (Dec 25) through June 30 of Y, 11:59 PM ET. */
export const cutWindow = (y: number) => [Date.UTC(y - 1, 11, 25, 5), Date.UTC(y, 6, 1, 4)] as const;
export interface Cut { pid: string; from: number; ts: number; land: { e: MoveEvent; to: number } | null; starts: number; pts: number; firstStart: number | null; revenge: { week: number; pts: number; mid: number }[] }

export function findCuts(events: MoveEvent[], wr: WeekRoster[], raw: Record<number, SMatchup[]>, year: number, upTo: number): Cut[] {
  const [a, b] = cutWindow(year);
  const season = String(year);
  const out: Cut[] = [];
  for (const e of events) {
    if (e.ts < a || e.ts > b || e.kind === 'trade') continue;
    for (const l of e.legs) {
      if (l.to != null || l.from == null || !l.asset.startsWith('player:')) continue;
      const pid = l.asset.slice(7), from = l.from;
      const next = events.filter((x) => x.ts > e.ts && x.legs.some((y) => y.asset === l.asset && y.to != null)).sort((x, y) => x.ts - y.ts)[0];
      const land = next ? { e: next, to: next.legs.find((y) => y.asset === l.asset && y.to != null)!.to! } : null;
      let starts = 0, pts = 0, firstStart: number | null = null;
      const revenge: Cut['revenge'] = [];
      if (land && land.to !== from) for (const w of wr) {
        if (w.season !== season || w.roster !== land.to || w.week > upTo || !w.starters.includes(pid)) continue;
        starts++; pts += w.pp[pid] ?? 0; firstStart = firstStart == null ? w.week : Math.min(firstStart, w.week);
        const mine = raw[w.week]?.find((m) => m.roster_id === land.to), opp = mine && raw[w.week]?.find((m) => m.matchup_id === mine.matchup_id && m.roster_id !== land.to);
        if (opp && opp.roster_id === from && mine!.matchup_id != null) revenge.push({ week: w.week, pts: w.pp[pid] ?? 0, mid: mine!.matchup_id });
      }
      out.push({ pid, from, ts: e.ts, land, starts, pts, firstStart, revenge });
    }
  }
  return out;
}

const day = (ts: number) => new Date(ts).toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'America/Detroit' });

export default function KeeperCuts() {
  const all = useAll();
  const moves = useMoves(all.data);
  const players = usePlayers();
  const [sp, setSp] = useSearchParams();
  const [me] = useMyPerson();
  const [tab, bar] = usePageTab([{ key: 'after', label: 'After the cut' }, { key: 'team', label: 'By team' }, { key: 'reunion', label: 'Reunions' }]);
  const reset = useResetParams();
  const set = (k: string, v: string | null) => setSp((p) => { const n = liveParams(p); if (v == null) n.delete(k); else n.set(k, v); return n; }, { replace: true });
  const years = useMemo(() => { if (!moves.data) return []; const ys = new Set<number>(); for (const e of moves.data.events) { const y = new Date(e.ts).getUTCFullYear(); for (const c of [y, y + 1]) { const [a, b] = cutWindow(c); if (e.ts >= a && e.ts <= b && e.legs.some((l) => l.to == null && l.from != null)) ys.add(c); } } return [...ys].sort((x, y) => y - x); }, [moves.data]);
  const year = Number(sp.get('year') ?? years[0] ?? 0);
  const sd: SeasonData | undefined = all.data?.seasons.find((s) => s.season === String(year)) ?? all.data?.seasons.find((s) => s.season === String(year - 1));
  const raw = useMemo(() => all.data?.raw[String(year)]?.raw ?? {}, [all.data, year]);
  const lastW = Math.max(0, ...Object.keys(raw).map(Number));
  const upTo = Math.min(Number(sp.get('upto') ?? lastW), lastW);
  const cuts = useMemo(() => (moves.data ? findCuts(moves.data.events, moves.data.wr, raw, year, upTo) : []), [moves.data, raw, year, upTo]);
  if (!all.data || !moves.data) return <><Head /><DataStatus states={[all, moves]} />{moves.error ? <div className="card empty">Transactions from Sleeper didn’t load.</div> : <Skeleton rows={4} h={60} />}</>;
  if (!years.length || !sd) return <><Head /><div className="card empty">No keeper cuts recorded from Sleeper yet.</div></>;
  const nm = (rid: number | null) => (rid == null ? '—' : teamPeopleLabel(sd.teams.find((t) => t.rosterId === rid)?.people ?? []));
  const team = sp.get('team') ?? String(sd.teams.find((t) => me && t.people.includes(me))?.rosterId ?? '');
  const pos = sp.get('pos') ?? '';
  const posOf = (pid: string) => (/^[A-Z]{2,3}$/.test(pid) ? 'DEF' : playerPositions(players.data, pid)[0] ?? '');
  const mine = cuts.filter((c) => (!team || String(c.from) === team) && (!pos || posOf(c.pid) === pos));
  return (
    <>
      <Head />
      <DataStatus states={[all, moves, players]} />
      {bar}
      <div className="pp-sel">
        <select aria-label="Cut year" value={year} onChange={(e) => reset({ year: e.target.value, tab })}>{years.map((y) => <option key={y} value={y}>Cuts · {y}</option>)}</select>
        {lastW > 0 && <select aria-label="Weeks" value={upTo} onChange={(e) => set('upto', e.target.value)}>{Array.from({ length: lastW }, (_, i) => lastW - i).map((w) => <option key={w} value={w}>Weeks 1–{w}</option>)}</select>}
      </div>
      {tab === 'after' && <div className="pp-sel">
        <select aria-label="Team" value={team} onChange={(e) => set('team', e.target.value)}><option value="">Everyone</option>{sd.teams.map((t) => <option key={t.rosterId} value={t.rosterId}>{teamPeopleLabel(t.people)}</option>)}</select>
        <select aria-label="Position" value={pos} onChange={(e) => set('pos', e.target.value || null)}><option value="">All positions</option>{['QB', 'RB', 'WR', 'TE', 'K', 'DEF'].map((p) => <option key={p} value={p}>{p}</option>)}</select>
      </div>}
      {tab === 'after' && <After cuts={mine} nm={nm} players={players.data} year={year} upTo={upTo} hasSeason={lastW > 0} />}
      {tab === 'team' && <ByTeam cuts={cuts} sd={sd} nm={nm} players={players.data} />}
      {tab === 'reunion' && <Reunions events={moves.data.events} nm={nm} players={players.data} />}
      <p className="muted small">Keeper cuts: drops from the end of the {year - 1} season through June 30, {year} (<Link to="/rules/D2">D2</Link>). Points: starter points for the new team in {year}.</p>
    </>
  );
}

function Head() { return <div className="pagehead"><div><div className="eyebrow"><Link to="/draft?tab=keepers">League history</Link></div><h1>Keeper cut review</h1></div></div>; }

function After({ cuts, nm, players, year, upTo, hasSeason }: { cuts: Cut[]; nm: (r: number | null) => string; players?: Record<string, import('../lib/sleeper').SPlayer>; year: number; upTo: number; hasSeason: boolean }) {
  const [sort, setSort] = useState<'starts' | 'pts' | 'date'>('starts');
  const [open, setOpen] = useState<string | null>(null);
  const [n, setN] = useState(3);
  const landed = cuts.filter((c) => c.land && c.land.to !== c.from);
  const back = cuts.filter((c) => c.land && c.land.to === c.from);
  const list = [...landed].sort((a, b) => (sort === 'pts' ? b.pts - a.pts : sort === 'date' ? a.ts - b.ts : b.starts - a.starts || b.pts - a.pts));
  const short = (s: string) => shortLabel(s);
  return (
    <>
      <h2 className="ww-h">Where did they land?</h2>
      <div className="lk-cards"><div><span>Released</span><b>{cuts.length}</b></div><div><span>New teams</span><b>{landed.length}</b></div><div><span>Unclaimed</span><b>{cuts.filter((c) => !c.land).length}</b></div></div>
      {back.length > 0 && <p className="small">{back.length} came back to the team that cut them (see Reunions).</p>}
      <div className="sechead"><h2>Points for new teams</h2><select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}><option value="starts">Sort by starts</option><option value="pts">Sort by points</option><option value="date">Sort by cut date</option></select></div>
      {!hasSeason && <p className="notice small">The {year} season hasn’t started, so there are no points yet.</p>}
      {list.slice(0, n).map((c) => { const id = c.pid + c.ts; const o = open === id || (open == null && c === list[0]); const d = c.land!.e.draft; return (
        <div key={id} className={`card sb-flip ${o ? 'open' : ''}`}>
          <button className="ro-p-h" onClick={() => setOpen(o ? '' : id)} aria-expanded={o}><b>{playerName(players, c.pid)} · {playerPositions(players, c.pid)[0] ?? ''}</b><span>{o ? `${whole(c.pts)} pts ▲` : `${c.starts} start${c.starts === 1 ? '' : 's'} ›`}</span></button>
          {o && <div className="ro-p-b">
            <ol className="kc-time">
              <li><span>{day(c.ts)}</span><b>Released by {nm(c.from)}</b></li>
              <li><span>{day(c.land!.e.ts)}{d ? ` · Pick ${pickLabel(d)}` : ''}</span><b>{d ? 'Drafted' : c.land!.e.kind === 'waiver' ? 'Claimed' : c.land!.e.kind === 'trade' ? 'Traded' : 'Added'} by {nm(c.land!.to)}</b></li>
              {c.firstStart != null && <li><span>Week {c.firstStart}</span><b>First start for {short(nm(c.land!.to))}</b></li>}
            </ol>
            <div className="lk-cards three"><div><span>Starts</span><b>{c.starts}</b></div><div><span>Points</span><b>{whole(c.pts)}</b></div><div><span>Per start</span><b>{c.starts ? margin(c.pts / c.starts) : '—'}</b></div></div>
            {c.revenge.map((r) => <div key={r.week}><Link to={matchupLink(String(year), r.week, r.mid)}>View Week {r.week} matchup ›</Link><div className="lk-note kc-rev">{playerName(players, c.pid).split(' ').slice(-1)[0]} scored {whole(r.pts)} points against his old team in Week {r.week}.</div></div>)}
            <Link to={`/explore/player/${c.pid}?tab=history`}>Player timeline ›</Link>
          </div>}
        </div>); })}
      {!list.length && <div className="card empty">None of these cuts landed on another team{upTo ? ` through Week ${upTo}` : ''}.</div>}
      {list.length > n && <button className="chip" onClick={() => setN(list.length)}>All {cuts.length} cuts ›</button>}
      {cuts.filter((c) => !c.land).length > 0 && <details className="card lk-weeks"><summary><b>Unclaimed ({cuts.filter((c) => !c.land).length})</b></summary>{cuts.filter((c) => !c.land).map((c) => <div key={c.pid + c.ts} className="lk-wk mr2"><span /><span>{playerName(players, c.pid)}</span><span>{playerPositions(players, c.pid)[0] ?? ''}</span><span className="small">{short(nm(c.from))}</span></div>)}</details>}
    </>
  );
}

function ByTeam({ cuts, sd, nm, players }: { cuts: Cut[]; sd: SeasonData; nm: (r: number | null) => string; players?: Record<string, import('../lib/sleeper').SPlayer> }) {
  const rows = sd.teams.map((t) => { const c = cuts.filter((x) => x.from === t.rosterId); const away = c.filter((x) => x.land && x.land.to !== t.rosterId); const best = [...away].sort((a, b) => b.pts - a.pts)[0]; return { rid: t.rosterId, n: c.length, away: away.length, pts: away.reduce((s, x) => s + x.pts, 0), best, got: cuts.filter((x) => x.land?.to === t.rosterId && x.from !== t.rosterId).reduce((s, x) => s + x.pts, 0) }; }).sort((a, b) => b.pts - a.pts);
  return (
    <>
      <div className="card mr-tbl">
        <div className="mr-row head wm"><span>Team</span><span>Cut</span><span>Landed</span><span>Pts lost</span><span>Pts got</span></div>
        {rows.map((r) => <div key={r.rid} className="mr-row wm"><span>{nm(r.rid)}</span><span>{r.n}</span><span>{r.away}</span><span>{whole(r.pts)}</span><span>{whole(r.got)}</span></div>)}
      </div>
      <h2 className="ww-h">Best player each team let go</h2>
      <div className="card mr-tbl">{rows.filter((r) => r.best && r.best.pts > 0).map((r) => <div key={r.rid} className="mr-row w"><span>{shortLabel(nm(r.rid))}</span><Link to={`/explore/player/${r.best!.pid}`}>{playerName(players, r.best!.pid)}</Link><span className="small">to {shortLabel(nm(r.best!.land!.to))}</span><span>{whole(r.best!.pts)}</span></div>)}</div>
      <p className="muted small">Pts lost: starter points the players a team cut scored for other teams. Pts got: starter points from other teams’ cuts.</p>
    </>
  );
}

function Reunions({ events, nm, players }: { events: MoveEvent[]; nm: (r: number | null) => string; players?: Record<string, import('../lib/sleeper').SPlayer> }) {
  const rows: { pid: string; rid: number; out: MoveEvent; back: MoveEvent }[] = [];
  const sorted = [...events].sort((a, b) => a.ts - b.ts);
  for (const e of sorted) for (const l of e.legs) {
    if (l.to != null || l.from == null || !l.asset.startsWith('player:')) continue;
    const back = sorted.find((x) => x.ts > e.ts && x.legs.some((y) => y.asset === l.asset && y.to === l.from));
    const between = back && sorted.some((x) => x.ts > e.ts && x.ts < back.ts && x.legs.some((y) => y.asset === l.asset && y.to != null && y.to !== l.from));
    if (back && (between || back.ts - e.ts > 30 * 86400_000)) rows.push({ pid: l.asset.slice(7), rid: l.from, out: e, back });
  }
  return (
    <>
      <p className="muted small">Players a team let go (cut or otherwise dropped) who later came back to the same team, at least a month later or after a stop somewhere else.</p>
      <div className="card mr-tbl">
        <div className="mr-row head w"><span>Player</span><span>Team</span><span>Left</span><span>Back</span></div>
        {rows.reverse().slice(0, 40).map((r) => <div key={r.pid + r.out.id} className="mr-row w"><Link to={`/explore/player/${r.pid}`}>{playerName(players, r.pid)}</Link><span className="small">{shortLabel(nm(r.rid))}</span><span className="small">{r.out.season}</span><span className="small">{r.back.season} · {r.back.kind === 'draft' ? 'drafted' : r.back.kind === 'trade' ? 'traded for' : 'added'}</span></div>)}
        {!rows.length && <div className="empty">No reunions yet.</div>}
      </div>
    </>
  );
}
