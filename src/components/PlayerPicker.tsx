// Choosing a player anywhere on the site (Dec 2026): one button showing who's picked, and one full-screen list instead of
// a menu with 300 names. It opens on the players you're most likely to want (your starters, your bench, this week's
// opponent, players you just looked at); search reaches everyone.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLeague } from '../lib/context';
import { useMyPerson } from '../lib/gameday';
import { usePlayers } from '../pages/exploreData';
import { useValues } from '../pages/valueData';
import { playerName, playerPositions } from '../lib/allData';
import { shortPeople } from '../lib/model';
import { isDefId } from '../lib/pronoun';

const POS = ['All', 'QB', 'RB', 'WR', 'TE', 'K', 'DEF'];
interface Row { pid: string; name: string; pos: string; team: string; owner: string; note?: string; v: number }
export interface PickerProps {
  pid?: string | null; onPick: (pid: string) => void; /** what the button is for ("Player", "Compare with") */ label: string; placeholder?: string;
  /** offer "Nobody" */ none?: string; /** only players on GLDL rosters */ rostered?: boolean; /** only these, each with an optional note */ only?: { pid: string; note?: string }[]; exclude?: string[]; color?: string;
}

export function Face({ pid, size = 36 }: { pid: string; size?: number }) {
  const [ok, setOk] = useState(true);
  useEffect(() => setOk(true), [pid]);
  // no NFL logos on the site: a defense shows its letters
  return <span className="face" style={{ width: size, height: size }} aria-hidden="true">{ok && !isDefId(pid) ? <img src={`https://sleepercdn.com/content/nfl/players/thumb/${pid}.jpg`} alt="" loading="lazy" onError={() => setOk(false)} /> : <b>{isDefId(pid) ? pid : ''}</b>}</span>;
}

export function PlayerPicker(p: PickerProps) {
  const [open, setOpen] = useState(false);
  const players = usePlayers();
  const name = p.pid ? playerName(players.data, p.pid) : '';
  return (
    <>
      <button type="button" className="pkr-btn" style={p.color ? { borderColor: p.color } : undefined} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        {p.pid ? <Face pid={p.pid} /> : <span className="face" aria-hidden="true"><b>+</b></span>}
        <span className="pkr-t"><small>{p.label}</small><b>{p.pid ? name : p.placeholder ?? 'Pick a player'}</b></span>
        <span className="pkr-c" aria-hidden="true">{p.pid ? 'Change' : 'Add'}</span>
      </button>
      {open && <Panel {...p} onClose={() => setOpen(false)} />}
    </>
  );
}

function Panel({ pid, onPick, label, none, rostered, only, exclude = [], onClose }: PickerProps & { onClose: () => void }) {
  const dlg = useRef<HTMLDialogElement>(null), input = useRef<HTMLInputElement>(null);
  const { current, games, week } = useLeague(); const cur = current.data;
  const players = usePlayers(); const V = useValues(); const [me] = useMyPerson();
  const [q, setQ] = useState(''), [pos, setPos] = useState('All');
  useEffect(() => { const d = dlg.current; if (d && !d.open) { if (d.showModal) d.showModal(); else d.setAttribute('open', ''); } if (typeof matchMedia === 'undefined' || matchMedia('(pointer: fine)').matches) input.current?.focus(); }, []); // no keyboard over the list on a phone
  const P = players.data;
  const owner = useMemo(() => { const m = new Map<string, string>(); for (const r of cur?.rosters ?? []) { const t = cur!.teams.find((x) => x.rosterId === r.roster_id); for (const id of [...(r.players ?? []), ...(r.reserve ?? []), ...(r.taxi ?? [])]) m.set(id, t ? shortPeople(t.people) : ''); } return m; }, [cur]);
  const row = (id: string, note?: string): Row => ({ pid: id, name: playerName(P, id), pos: isDefId(id) ? 'DEF' : playerPositions(P, id)[0] ?? '', team: isDefId(id) ? id : P?.[id]?.team ?? 'FA', owner: owner.get(id) ?? '', note, v: V.vals?.get(id)?.trade ?? 0 });
  const fits = (r: Row) => (pos === 'All' || r.pos === pos) && !exclude.includes(r.pid);
  const groups = useMemo((): [string, Row[]][] => {
    if (!P) return [];
    const t = q.trim().toLowerCase();
    if (only) return [['', only.map((o) => row(o.pid, o.note)).filter((r) => fits(r) && (!t || r.name.toLowerCase().includes(t)))]];
    if (t.length >= 2) {
      const score = (n: string) => (n.startsWith(t) ? 3 : n.split(/\s+/).some((w) => w.startsWith(t)) ? 2 : n.includes(t) ? 1 : 0);
      const hits = Object.keys(P).filter((id) => ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'].includes(P[id].position ?? '') && (rostered ? owner.has(id) : P[id].team || owner.has(id))).map((id) => ({ r: row(id), s: score(playerName(P, id).toLowerCase()) })).filter((x) => x.s && fits(x.r));
      return [['', hits.sort((a, b) => b.s - a.s || Number(!!b.r.owner) - Number(!!a.r.owner) || b.r.v - a.r.v || a.r.name.localeCompare(b.r.name)).slice(0, 40).map((x) => x.r)]];
    }
    const out: [string, string[]][] = [];
    const mine = cur?.teams.find((x) => me && x.people.includes(me)), rosterOf = (rid?: number) => cur?.rosters.find((r) => r.roster_id === rid), set = (xs?: (string | null)[] | null) => (xs ?? []).filter((x): x is string => !!x && x !== '0');
    const now = games.data?.raw[week], startersOf = (rid?: number) => { const m = now?.find((x) => x.roster_id === rid); return set(m?.starters?.length ? m.starters : rosterOf(rid)?.starters); };
    if (mine) {
      const st = startersOf(mine.rosterId); out.push(['Your starters', st], ['Your bench', set(rosterOf(mine.rosterId)?.players).filter((x) => !st.includes(x)).sort((a, b) => row(b).v - row(a).v)]);
      const m = now?.find((x) => x.roster_id === mine.rosterId), g = games.data?.games.find((x) => x.weeks.includes(week) && (x.a.rosterId === mine.rosterId || x.b.rosterId === mine.rosterId));
      const opp = (m?.matchup_id != null ? now?.find((x) => x.matchup_id === m.matchup_id && x.roster_id !== mine.rosterId)?.roster_id : undefined) ?? (g ? (g.a.rosterId === mine.rosterId ? g.b.rosterId : g.a.rosterId) : undefined);
      const ot = cur?.teams.find((x) => x.rosterId === opp); if (ot) out.push([`This week’s opponent: ${shortPeople(ot.people)}`, startersOf(ot.rosterId)]);
    }
    let seen: string[] = []; try { seen = (JSON.parse(localStorage.getItem('gldl.recent') ?? '[]') as { to: string }[]).map((x) => /^\/explore\/player\/(\w+)/.exec(x.to)?.[1]).filter((x): x is string => !!x && !!P[x]); } catch { /* storage blocked */ }
    out.splice(mine ? 1 : 0, 0, ['Recently viewed', rostered ? seen.filter((x) => owner.has(x)) : seen]);
    out.push([mine ? 'Everyone else on a GLDL roster' : 'On GLDL rosters', [...owner.keys()].filter((id) => P[id] || isDefId(id)).sort((a, b) => row(b).v - row(a).v)]);
    const used = new Set<string>();
    return out.map(([g, ids]): [string, Row[]] => [g, [...new Set(ids)].filter((id) => !used.has(id)).map((id) => { used.add(id); return row(id); }).filter(fits).slice(0, g.startsWith('Everyone') || g.startsWith('On GLDL') ? 60 : 40)]).filter(([, l]) => l.length);
  }, [P, q, pos, cur, games.data, week, me, V.vals, owner, only]); // eslint-disable-line react-hooks/exhaustive-deps
  const pick = (id: string) => { onPick(id); onClose(); };
  return (
    <dialog ref={dlg} className="pkr" aria-label={label} onClose={onClose} onClick={(e) => { if (e.target === dlg.current) onClose(); }}>
      <div className="pkr-in">
        <div className="pkr-h"><b>{label}</b><button type="button" className="chip" onClick={onClose}>Close</button></div>
        <input ref={input} type="search" value={q} placeholder="Search any name" aria-label="Search players" onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && groups[0]?.[1][0] && q.trim()) pick(groups[0][1][0].pid); }} />
        <div className="pkr-pos" role="group" aria-label="Position">{POS.map((x) => <button key={x} type="button" className={pos === x ? 'on' : ''} aria-pressed={pos === x} onClick={() => setPos(x)}>{x}</button>)}</div>
        <div className="pkr-list">
          {none && !q && <button type="button" className="pkr-row" onClick={() => pick('')}><span className="face" aria-hidden="true"><b>–</b></span><span className="pkr-n"><b>{none}</b></span></button>}
          {!P ? <p className="muted pad">Loading players…</p> : !groups.some(([, l]) => l.length) ? <p className="muted pad">No player matches. Try part of a last name.</p>
            : groups.map(([g, list]) => <section key={g || 'hits'}>{g && <h3>{g}</h3>}{list.map((r) => <button key={r.pid} type="button" className={`pkr-row ${r.pid === pid ? 'on' : ''}`} onClick={() => pick(r.pid)}><Face pid={r.pid} /><span className="pkr-n"><b>{r.name}</b><small><span className={`pos ${r.pos}`}>{r.pos}</span> {r.team}{r.owner ? ` · ${r.owner}` : ' · free agent'}</small></span>{r.note && <em>{r.note}</em>}</button>)}</section>)}
        </div>
      </div>
    </dialog>
  );
}
