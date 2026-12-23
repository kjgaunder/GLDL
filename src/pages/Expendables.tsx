import { liveParams } from '../lib/query';
// The Expendables: players who add little to their own team but would help another one. Player cards with
// value, usage and the best destinations (who they'd replace and by how much), filters, and a link into the
// Trade lab with the deal set up.
import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useValues } from './valueData';
import { useMyPerson } from '../lib/gameday';
import { playerName, playerPositions } from '../lib/allData';
import { shortTeam, teamPeopleLabel } from '../lib/model';
import { expendables, isExpendable, type Expendable } from '../lib/expendables';
import { MAX_KEEPERS } from '../lib/keeperRules';
import { usePageTab } from '../components/nav';
import { DataStatus } from '../components/ui';
import { Skeleton } from '../components/kit';
import { margin, whole } from '../lib/format';
import { useOnBlock } from '../components/TradeBlockBits';

type Filter = 'all' | 'bench' | 'young' | 'vet' | 'bubble' | 'contender' | 'rebuild' | 'injury' | 'consolidate';
const FILTERS: [Filter, string][] = [['all', 'All expendables'], ['bench', 'High-value bench'], ['young', 'Blocked young talent'], ['vet', 'Veteran depth'], ['bubble', 'Keeper bubble'], ['contender', 'Contender targets'], ['rebuild', 'Rebuilding targets'], ['injury', 'Injury replacements'], ['consolidate', 'Consolidation candidates']];
type Pl = Record<string, import('../lib/sleeper').SPlayer> | undefined;

export default function Expendables() {
  const V = useValues();
  const onBlock = useOnBlock(V.cur?.teams); // players their own owner put on the trade block
  const [me] = useMyPerson();
  const [sp, setSp] = useSearchParams();
  // on the Trade block page the three parts stack (Players, By team, then How it works folded); alone they're tabs
  const [tab, bar, panel] = usePageTab([{ key: 'list', label: 'Players' }, { key: 'team', label: 'By team', title: 'Spare players by team' }, { key: 'how', label: 'How it works' }]);
  const set = (k: string, v: string | null) => setSp((p) => { const n = liveParams(p); if (v == null) n.delete(k); else n.set(k, v); return n; }, { replace: true });
  const cur = V.cur, players = V.players.data, wr = V.moves.data?.wr;
  const posOf = (p: string) => (/^[A-Z]{2,3}$/.test(p) ? ['DEF'] : playerPositions(players, p));
  const usage = useMemo(() => {
    const m = new Map<string, { pts: number; weeks: number; starts: number; bench: number }>();
    for (const w of wr ?? []) if (w.season === cur?.season) for (const p of w.players) { const x = m.get(p) ?? { pts: 0, weeks: 0, starts: 0, bench: 0 }; const pts = w.pp[p] ?? 0; x.pts += pts; x.weeks++; if (w.starters.includes(p)) x.starts++; else x.bench += pts; m.set(p, x); }
    return m;
  }, [wr, cur?.season]);
  const list = useMemo(() => {
    if (!cur || !players || !wr) return null;
    const teams = cur.rosters.map((r) => ({ rid: r.roster_id, players: (r.players ?? []).filter((p) => !(r.reserve ?? []).includes(p) && !(r.taxi ?? []).includes(p)) }));
    const ppg = (p: string) => { const u = usage.get(p); return u && u.weeks ? u.pts / u.weeks : 0; };
    return expendables(teams, ppg, posOf, (cur.league.roster_positions ?? []).filter((s) => !['BN', 'IR', 'TAXI'].includes(s)), (p) => { const u = usage.get(p); return u && u.weeks ? u.starts / u.weeks : null; });
  }, [cur, players, wr, usage]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!cur || !list) return <><Head /><DataStatus states={[V.all, V.players]} /><Skeleton rows={4} h={60} /></>;
  const val = (p: string) => V.vals?.get(p)?.value ?? 0;
  const age = (p: string) => players?.[p]?.age ?? null;
  const winPct = (rid: number) => { const r = cur.rosters.find((x) => x.roster_id === rid)?.settings; const g = (r?.wins ?? 0) + (r?.losses ?? 0) + (r?.ties ?? 0); return g ? ((r?.wins ?? 0) + (r?.ties ?? 0) / 2) / g : 0.5; };
  const contender = (rid: number) => winPct(rid) >= 0.5;
  const injured = (rid: number, pos: string) => (cur.rosters.find((r) => r.roster_id === rid)?.starters ?? []).some((p) => posOf(p)[0] === pos && ['Out', 'IR', 'Doubtful', 'PUP'].includes(players?.[p]?.injury_status ?? ''));
  const vals = [...list].map((e) => val(e.pid)).filter((x) => x > 0).sort((a, b) => b - a);
  const topV = vals[Math.floor(vals.length * 0.4)] ?? 0;
  const teamRank = (e: Expendable) => { const r = cur.rosters.find((x) => x.roster_id === e.owner); return [...(r?.players ?? [])].sort((a, b) => val(b) - val(a)).indexOf(e.pid) + 1; };
  const exp = list.filter(isExpendable);
  const sameTeamPos = (e: Expendable) => exp.filter((x) => x.owner === e.owner && posOf(x.pid)[0] === posOf(e.pid)[0]).length >= 2;
  const filter = (sp.get('f') as Filter) || 'all';
  const pos = sp.get('pos') ?? '';
  const pass = (e: Expendable) => {
    const p = posOf(e.pid)[0];
    if (pos && p !== pos) return false;
    switch (filter) {
      case 'bench': return val(e.pid) >= topV && (e.startPct ?? 0) < 0.4 && val(e.pid) > 0;
      case 'young': return (age(e.pid) ?? 99) <= 24 && (e.startPct ?? 0) < 0.5;
      case 'vet': return (age(e.pid) ?? 0) >= 29;
      case 'bubble': { const r = teamRank(e); return r >= MAX_KEEPERS - 2 && r <= MAX_KEEPERS + 3; }
      case 'contender': return !!e.best && contender(e.best.rid);
      case 'rebuild': return (age(e.pid) ?? 99) <= 25 && e.fits.some((f) => !contender(f.rid) && f.gain >= 1);
      case 'injury': return e.fits.some((f) => f.gain >= 2 && injured(f.rid, p));
      case 'consolidate': return sameTeamPos(e);
      default: return true;
    }
  };
  const rows = (filter === 'bubble' || filter === 'young' ? list.filter((e) => e.loss <= 1) : exp).filter(pass).sort((a, b) => (b.best?.gain ?? 0) - (a.best?.gain ?? 0));
  const nm = (rid: number) => shortTeam(cur.teams.find((t) => t.rosterId === rid)?.people ?? []);
  const myTeam = cur.teams.find((t) => me && t.people.includes(me));
  const posSel = (label: string) => <select aria-label={label} value={pos} onChange={(e) => set('pos', e.target.value || null)}><option value="">All positions</option>{['QB', 'RB', 'WR', 'TE', 'K', 'DEF'].map((p) => <option key={p}>{p}</option>)}</select>;
  return (
    <>
      <Head />
      <DataStatus states={[V.all, V.players, V.moves]} />
      {bar}
      {panel('list', <>
        <div className="pp-sel">
          <select aria-label="Filter" value={filter} onChange={(e) => set('f', e.target.value === 'all' ? null : e.target.value)}>{FILTERS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          {posSel('Position')}
        </div>
        {!rows.length ? <div className="card empty">Nobody fits this filter right now.</div> : <div className="sob-mgr">{rows.slice(0, 40).map((e, i) => <Card key={e.pid} e={e} blocked={onBlock(e.owner, e.pid)} open={(sp.get('p') ?? (i === 0 ? e.pid : '')) === e.pid} toggle={() => set('p', sp.get('p') === e.pid ? '' : e.pid)} val={val} age={age} usage={usage.get(e.pid)} players={players} nm={nm} contender={contender} injured={injured} list={list} posOf={posOf} />)}</div>}
      </>)}
      {panel('team', <>
        <div className="pp-sel">
          <select aria-label="Team" value={sp.get('team') ?? String(myTeam?.rosterId ?? cur.teams[0].rosterId)} onChange={(e) => set('team', e.target.value)}>{cur.teams.map((t) => <option key={t.rosterId} value={t.rosterId}>{teamPeopleLabel(t.people)}</option>)}</select>
          {posSel(tab === 'team' ? 'Position' : 'Position for the team view')}
        </div>
        <TeamTab rid={Number(sp.get('team') ?? myTeam?.rosterId ?? cur.teams[0].rosterId)} list={list} exp={exp} val={val} players={players} nm={nm} pos={pos} posOf={posOf} />
      </>)}
      {panel('how', <How />, true)}
      <p className="small muted">Uses this season’s GLDL points per game (weeks on any roster) and today’s rosters (IR and taxi left out). Values: the site’s RosterAudit-based ratings. Suggestions only, never offers. <Link to="/trade-center?tab=finder">Trade finder ›</Link></p>
    </>
  );
}

function Head() { return <div className="pagehead"><div><div className="eyebrow"><Link to="/trade-center?tab=block">Trade block</Link></div><h1>The Expendables</h1></div></div>; }

function Card({ e, blocked, open, toggle, val, age, usage, players, nm, contender, injured, list, posOf }: { e: Expendable; blocked?: boolean; open: boolean; toggle: () => void; val: (p: string) => number; age: (p: string) => number | null; usage?: { pts: number; weeks: number; starts: number; bench: number }; players: Pl; nm: (r: number) => string; contender: (r: number) => boolean; injured: (r: number, pos: string) => boolean; list: Expendable[]; posOf: (p: string) => string[] }) {
  const p = players?.[e.pid]; const pos = posOf(e.pid)[0];
  const dests = e.fits.filter((f) => f.gain >= 1).slice(0, 3);
  return (
    <div className={`card ${open ? 'open' : ''}`}>
      <button className="sob-mh" onClick={toggle} aria-expanded={open}><span><b>{playerName(players, e.pid)} · {pos}{blocked && <span className="tag gold ex-block">Owner listed him</span>}</b><small>{nm(e.owner)} · {e.startPct == null ? 'no weeks yet' : `started ${Math.round(e.startPct * 100)}%`} · value {val(e.pid) ? Math.round(val(e.pid)).toLocaleString() : '—'}</small></span><span className="small">+{whole(e.best?.gain ?? 0)}/wk to {e.best ? nm(e.best.rid) : '—'}</span><em>{open ? '▲' : '▼'}</em></button>
      {open && <div className="sob-mb">
        <div className="nm-kv">
          <span>Owner</span><b>{nm(e.owner)}</b>
          <span>Age · NFL depth chart</span><b>{age(e.pid) ?? '—'} · {p?.depth_chart_order ? `${p.depth_chart_position ?? pos}${p.depth_chart_order}` : '—'}</b>
          <span>Points a week (this season)</span><b>{usage?.weeks ? whole(usage.pts / usage.weeks) : '—'}</b>
          <span>Bench points this season</span><b>{usage ? whole(usage.bench) : '—'}</b>
          <span>Depth on his team ({pos})</span><b>No. {e.depth}</b>
          <span>Importance to {nm(e.owner)}</span><b>{e.loss <= 0.05 ? 'None: not in the best lineup' : `${margin(e.loss)} a week`}</b>
          <span>Best importance elsewhere</span><b>{e.best ? `+${margin(e.best.gain)} a week for ${nm(e.best.rid)}` : '—'}</b>
        </div>
        {e.insurance && <p className="sob-say need">He’s {nm(e.owner)}’s only {pos} backup. Losing him leaves no cover for an injury.</p>}
        <h4>Best fits</h4>
        {!dests.length ? <p className="small">No team’s best lineup improves by a point or more.</p> : <div className="card nm-lgl">{dests.map((f) => {
          const back = list.filter((x) => x.owner === f.rid && x.loss <= 1 && val(x.pid) > 0 && Math.abs(val(x.pid) - val(e.pid)) <= Math.max(150, val(e.pid) * 0.3) && e.fits.length).slice(0, 2);
          return <div key={f.rid} className="nm-lg ex-fit"><span><b>{nm(f.rid)}</b><small>{f.replaces ? `Replaces ${playerName(players, f.replaces)}` : 'Bench depth'}{f.starts ? ' · would start' : ''}{contender(f.rid) ? ' · contender' : ' · rebuilding'}{injured(f.rid, pos) ? ` · injured ${pos} starter` : ''}</small>{back.length > 0 && <small>Could send back: {back.map((x) => `${playerName(players, x.pid)} (${Math.round(val(x.pid)).toLocaleString()})`).join(', ')}</small>}</span><span className="small">cost ~{val(e.pid) ? Math.round(val(e.pid)).toLocaleString() : '—'}</span><Link to={`/trade-center?tab=calc&lab-a=${e.owner}&lab-b=${f.rid}&lab-give=${e.pid}`}>+{margin(f.gain)} ›</Link></div>;
        })}</div>}
      </div>}
    </div>
  );
}

function TeamTab({ rid, list, exp, val, players, nm, pos, posOf }: { rid: number; list: Expendable[]; exp: Expendable[]; val: (p: string) => number; players: Pl; nm: (r: number) => string; pos: string; posOf: (p: string) => string[] }) {
  const mine = exp.filter((e) => e.owner === rid && (!pos || posOf(e.pid)[0] === pos));
  const wanted = list.filter((e) => e.owner !== rid && isExpendable(e) && e.fits.find((f) => f.rid === rid && f.gain >= 2) && (!pos || posOf(e.pid)[0] === pos)).sort((a, b) => b.fits.find((f) => f.rid === rid)!.gain - a.fits.find((f) => f.rid === rid)!.gain);
  return (
    <>
      <h2 className="ww-h">{nm(rid)} could move</h2>
      {!mine.length ? <div className="card empty">Nobody on this roster is expendable right now.</div> : <div className="card nm-lgl">{mine.map((e) => <div key={e.pid} className="nm-lg"><span><b>{playerName(players, e.pid)}</b><small>value {val(e.pid) ? Math.round(val(e.pid)).toLocaleString() : '—'} · best fit {e.best ? nm(e.best.rid) : '—'}</small></span><span /><em>+{whole(e.best?.gain ?? 0)}</em></div>)}</div>}
      <h2 className="ww-h">Other teams’ expendables that would help {nm(rid)}</h2>
      {!wanted.length ? <div className="card empty">None would add 2+ points a week.</div> : <div className="card nm-lgl">{wanted.slice(0, 15).map((e) => { const f = e.fits.find((x) => x.rid === rid)!; return <div key={e.pid} className="nm-lg"><span><b>{playerName(players, e.pid)}</b><small>{nm(e.owner)} · {f.replaces ? `replaces ${playerName(players, f.replaces)}` : 'depth'}</small></span><span className="small">value {val(e.pid) ? Math.round(val(e.pid)).toLocaleString() : '—'}</span><Link to={`/trade-center?tab=calc&lab-a=${e.owner}&lab-b=${rid}&lab-give=${e.pid}`}>+{margin(f.gain)} ›</Link></div>; })}</div>}
    </>
  );
}

function How() {
  return (
    <div className="card sc-how">
      <h3>How a player is judged expendable</h3>
      <ul>
        <li>Each team’s <b>best legal lineup</b> is built from this season’s points per game (FLEX and Superflex included).</li>
        <li><b>Importance to his owner:</b> how many points a week that lineup loses without him.</li>
        <li><b>Importance elsewhere:</b> how many points a week each other team’s best lineup gains with him.</li>
        <li>He’s <b>expendable</b> when he costs his own team 1 point a week or less and would add 2 or more somewhere else.</li>
        <li><b>Insurance:</b> if he’s the team’s only backup at his position, the card warns about losing injury cover rather than hiding it.</li>
      </ul>
      <h3>Filters</h3>
      <ul>
        <li><b>High-value bench:</b> top 40% of rostered values, started less than 40% of weeks.</li>
        <li><b>Blocked young talent:</b> 24 or younger, started less than half the time.</li>
        <li><b>Veteran depth:</b> 29 or older.</li>
        <li><b>Keeper bubble:</b> ranked {MAX_KEEPERS - 2}–{MAX_KEEPERS + 3} by value on his team ({MAX_KEEPERS} keepers).</li>
        <li><b>Contender / rebuilding targets:</b> best fit has a winning record / young players that help a losing team.</li>
        <li><b>Injury replacements:</b> helps a team with a starter at his position who’s Out, Doubtful or on IR.</li>
        <li><b>Consolidation candidates:</b> teams with two or more expendables at one position.</li>
      </ul>
      <p className="small muted">Trade cost is today’s value. “Could send back” lists the destination’s own low-importance players of similar value. Points per game uses this season only; rookies and stashes without weeks count as 0, so check the player card before acting.</p>
    </div>
  );
}
