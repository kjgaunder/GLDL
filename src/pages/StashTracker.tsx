// Stash tracker: players a manager held on the bench for weeks. Who finally earned a start (and how the first
// starts went), who's still waiting, the stashes that broke out, and the ones released before they paid off.
import { useContext, useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useStints } from './stintData';
import { useMyPerson } from '../lib/gameday';
import { playerName } from '../lib/allData';
import { personName, shortLabel } from '../lib/model';
import { howJoined, howLeft, stashes, wk, type Stint } from '../lib/stints';
import { usePageTab, PartLink, useScopedParams, EmbedCtx } from '../components/nav';
import { DataStatus } from '../components/ui';
import { More, Skeleton } from '../components/kit';
import { whole, plural } from '../lib/format';

type Pl = Record<string, import('../lib/sleeper').SPlayer> | undefined;

export default function StashTracker() {
  const D = useStints();
  const [me] = useMyPerson();
  const S = useScopedParams(); const sp = S.P, set = S.set;
  const [, bar, panel] = usePageTab([{ key: 'waiting', label: 'Waiting list' }, { key: 'breakouts', label: 'Breakouts' }, { key: 'released', label: 'Released early' }]);
  const min = Number(sp.get('min') ?? 4);
  const seasons = [...new Set((D.moves.data?.wr ?? []).map((w) => w.season))].sort().reverse();
  // season and manager are shared with the rest of the page (all seasons unless one is picked)
  const sw = sp.get('season'); const season = sw && seasons.includes(sw) ? sw : 'all';
  const ww = sp.get('who'); const who = ww === 'all' || (ww && D.people.includes(ww)) ? ww : (me && D.people.includes(me) ? me : 'all');
  const pos = sp.get('pos') ?? '';
  const list = useMemo(() => (D.stints ? stashes(D.stints, min) : []), [D.stints, min]);
  if (D.moves.error && !D.moves.data) return <><Head /><div className="card empty">Roster history from Sleeper didn’t load, so stashes can’t be shown right now.</div></>;
  if (!D.stints) return <><Head /><DataStatus states={[D.all, D.moves]} /><Skeleton rows={4} h={60} /></>;
  const posOf = (p: string) => D.players.data?.[p]?.position ?? (/^[A-Z]{2,3}$/.test(p) ? 'DEF' : '');
  const rows = list.filter((s) => (season === 'all' || s.from.season === season) && (who === 'all' || D.mineFor(who)(s.from.season, s.roster)) && (!pos || posOf(s.pid) === pos));
  return (
    <>
      <Head />
      <DataStatus states={[D.all, D.moves, D.players]} />
      {bar}
      <div className="pp-sel">
        <select aria-label="Season" value={season} onChange={(e) => set('season', e.target.value === 'all' ? null : e.target.value)}><option value="all">All years</option>{seasons.map((s) => <option key={s} value={s}>Season {s}</option>)}</select>
        <select aria-label="Manager" value={who} onChange={(e) => set('who', e.target.value)}><option value="all">Everyone</option>{D.people.map((p) => <option key={p} value={p}>{personName(p)}</option>)}</select>
        <select aria-label="Position" value={pos} onChange={(e) => set('pos', e.target.value || null)}><option value="">All positions</option>{['QB', 'RB', 'WR', 'TE', 'K', 'DEF'].map((p) => <option key={p}>{p}</option>)}</select>
        <select aria-label="Weeks held" value={min} onChange={(e) => set('min', e.target.value === '4' ? null : e.target.value)}>{[4, 6, 8, 12].map((n) => <option key={n} value={n}>{n}+ weeks held</option>)}</select>
      </div>
      {panel('waiting', <Waiting rows={rows} players={D.players.data} ownerOf={D.ownerOf} all={who === 'all'} />)}
      {panel('breakouts', <Breakouts rows={rows} players={D.players.data} ownerOf={D.ownerOf} />)}
      {panel('released', <Released rows={rows} stints={D.stints} players={D.players.data} ownerOf={D.ownerOf} />)}
      <p className="small muted">A stash is a player held {min}+ weeks on one roster before his first start there (or with no start yet). Startup-draft players and players already there when the Sleeper data begins don’t count. Weeks are in-season weeks.</p>
    </>
  );
}

function Head() { return <div className="pagehead"><div><div className="eyebrow"><Link to="/players">Dynasty scouting</Link></div><h1>Stash tracker</h1></div></div>; }
/** A player's journey: on the Player movement page it's a part of the same page (the Revolving Door's). */
function Journey({ pid, className, children }: { pid: string; className?: string; children: ReactNode }) {
  const embedded = !!useContext(EmbedCtx);
  return embedded ? <PartLink scope="rev" u={{ p: pid }} part="journey" className={className}>{children}</PartLink> : <Link to={`/explore/revolving?tab=journey&p=${pid}`} className={className}>{children}</Link>;
}

function Card({ s, players, ownerOf, open, toggle, showOwner }: { s: Stint; players: Pl; ownerOf: (r: number, se: string) => string; open: boolean; toggle: () => void; showOwner: boolean }) {
  const first3 = s.startList.slice(0, 3);
  const pos = players?.[s.pid]?.position ?? '';
  return (
    <div className={`card ${open ? 'open' : ''}`}>
      <button className="sob-mh" onClick={toggle} aria-expanded={open}><span><b>{playerName(players, s.pid)}{pos ? ` · ${pos}` : ''}</b>{showOwner && <small>{ownerOf(s.roster, s.from.season)}</small>}</span><span className="small">{s.firstStart ? `waited ${s.wait} wks` : `${s.wait} wks, no start`}</span><em>{open ? '▲' : '▼'}</em></button>
      {open && <div className="sob-mb">
        <ol className="sc-tl">
          <li><b>{wk(s.from)}</b><span>{howJoined(s.acq)}</span></li>
          <li><b>{s.wait} week{s.wait === 1 ? '' : 's'}</b><span>on the bench ({whole(s.benchPts)} bench points in the whole stay)</span></li>
          {s.firstStart ? <li><b>{wk(s.firstStart)}</b><span>First start</span></li> : <li><b>{s.current ? 'Now' : wk(s.to)}</b><span>{s.current ? 'Still waiting' : `${howLeft(s.left, false)} without a start`}</span></li>}
        </ol>
        {first3.length > 0 && <>
          <div className="st-first"><b>First {first3.length} start{first3.length === 1 ? '' : 's'}</b><div>{first3.map((x) => <span key={x.season + x.week}><small>{x.season !== s.from.season ? `${x.season} ` : ''}W{x.week}</small><b>{whole(x.pts)}</b></span>)}</div></div>
          <p className="sob-say">{whole(first3.reduce((t, x) => t + x.pts, 0))} points in {first3.length} start{first3.length === 1 ? '' : 's'} · {whole(first3.reduce((t, x) => t + x.pts, 0) / first3.length)} per start{s.starts > 3 ? ` · ${plural(s.starts, 'start')} in all` : ''}</p>
        </>}
        <Journey pid={s.pid}>View player timeline ›</Journey>
      </div>}
    </div>
  );
}

function Waiting({ rows, players, ownerOf, all }: { rows: Stint[]; players: Pl; ownerOf: (r: number, s: string) => string; all: boolean }) {
  const [sort, setSort] = useState<'wait' | 'first' | 'recent'>('wait');
  const [open, setOpen] = useState<string | null>(null);
  const started = rows.filter((s) => s.firstStart), waiting = rows.filter((s) => !s.firstStart && s.current), gone = rows.filter((s) => !s.firstStart && !s.current);
  const avg3 = (s: Stint) => { const f = s.startList.slice(0, 3); return f.reduce((t, x) => t + x.pts, 0) / Math.max(1, f.length); };
  const sorted = [...started].sort((a, b) => sort === 'wait' ? b.wait - a.wait : sort === 'first' ? avg3(b) - avg3(a) : (b.firstStart!.season + String(b.firstStart!.week).padStart(2, '0')).localeCompare(a.firstStart!.season + String(a.firstStart!.week).padStart(2, '0')));
  const id = (s: Stint) => `${s.pid}|${s.roster}|${s.from.season}|${s.from.week}`;
  return (
    <>
      <h2 className="ww-h">Who earned a start?</h2>
      <div className="lk-cards"><div><b>{rows.length}</b><span>stashes</span></div><div className="up"><b>{started.length}</b><span>started</span></div><div><b>{waiting.length}</b><span>still waiting</span></div></div>
      {gone.length > 0 && <p className="small">{gone.length} more left the roster without a start (see Released early).</p>}
      <div className="sob-h"><h2 className="ww-h">Time to first start</h2><select aria-label="Sort" value={sort} onChange={(e) => setSort(e.target.value as 'wait')}><option value="wait">Longest wait</option><option value="first">Best first starts</option><option value="recent">Most recent</option></select></div>
      {!sorted.length ? <div className="card empty">No stash has earned a start with these filters.</div> :
        <More key={sort} first={8} className="sob-mgr">{sorted.map((s, i) => <Card key={id(s)} s={s} players={players} ownerOf={ownerOf} showOwner={all} open={(open ?? (i === 0 ? id(s) : null)) === id(s)} toggle={() => setOpen(open === id(s) ? '' : id(s))} />)}</More>}
      <h2 className="ww-h">Still waiting</h2>
      {!waiting.length ? <div className="card empty">Nobody on the bench is waiting that long right now.</div> :
        <div className="card nm-lgl">{[...waiting].sort((a, b) => b.wait - a.wait).map((s) => <Link key={id(s)} to={`/explore/player/${s.pid}`} className="nm-lg"><span><b>{playerName(players, s.pid)}</b><small>{all ? `${ownerOf(s.roster, s.from.season)} · ` : ''}since {wk(s.from)}</small></span><span /><em>{plural(s.wait, 'week')} ›</em></Link>)}</div>}
    </>
  );
}

function Breakouts({ rows, players, ownerOf }: { rows: Stint[]; players: Pl; ownerOf: (r: number, s: string) => string }) {
  const [minStarts, setMin] = useState(3);
  const list = rows.filter((s) => s.starts >= minStarts).map((s) => ({ s, ppg: s.startPts / s.starts })).sort((a, b) => b.ppg - a.ppg);
  return (
    <>
      <div className="sob-h"><h2 className="ww-h">Stashes that paid off</h2><select aria-label="Minimum starts" value={minStarts} onChange={(e) => setMin(Number(e.target.value))}>{[1, 3, 5, 8].map((n) => <option key={n} value={n}>{n}+ starts</option>)}</select></div>
      {!list.length ? <div className="card empty">No stash has that many starts yet.</div> :
        <div className="card nm-lgl">{list.slice(0, 30).map(({ s, ppg }) => <Link key={s.pid + s.roster + s.from.season + s.from.week} to={`/explore/player/${s.pid}`} className="nm-lg"><span><b>{playerName(players, s.pid)}</b><small>{ownerOf(s.roster, s.from.season)} · waited {s.wait} wks from {wk(s.from)} · {plural(s.starts, 'start')}</small></span><span className="small">{whole(s.startPts)} pts</span><em>{whole(ppg)}/start</em></Link>)}</div>}
    </>
  );
}

function Released({ rows, stints, players, ownerOf }: { rows: Stint[]; stints: Stint[]; players: Pl; ownerOf: (r: number, s: string) => string }) {
  const list = rows.filter((s) => !s.firstStart && !s.current).map((s) => {
    const later = stints.filter((x) => x.pid === s.pid && (x.from.season > s.to.season || (x.from.season === s.to.season && x.from.week > s.to.week)));
    return { s, later: later.reduce((t, x) => t + x.startPts, 0), where: later.filter((x) => x.startPts > 0).map((x) => shortLabel(ownerOf(x.roster, x.from.season))) };
  }).sort((a, b) => b.later - a.later);
  return (
    <>
      <h2 className="ww-h">Let go before the payoff</h2>
      {!list.length ? <div className="card empty">No stash left without a start for these filters.</div> :
        <div className="card nm-lgl">{list.slice(0, 30).map(({ s, later, where }) => <Journey key={s.pid + s.roster + s.from.season + s.from.week} pid={s.pid} className="nm-lg"><span><b>{playerName(players, s.pid)}</b><small>{ownerOf(s.roster, s.from.season)} · held {s.wait} wks · {howLeft(s.left, false).toLowerCase()} {wk(s.to)}{where.length ? ` · then started for ${[...new Set(where)].join(', ')}` : ''}</small></span><span className="small">after</span><em className={later > 0 ? 'down' : ''}>{whole(later)}</em></Journey>)}</div>}
      <p className="small muted">“After” is starter points for any GLDL team once he left.</p>
    </>
  );
}
