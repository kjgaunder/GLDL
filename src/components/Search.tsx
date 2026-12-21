// One search box for the whole site: players, managers, this season's teams, trades and pages.
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useAll, useMoves, usePlayers } from '../pages/exploreData';
import { playerName } from '../lib/allData';
import { PEOPLE } from '../data/league';
import { HUBS } from './hubs';
import { teamPeopleLabel } from '../lib/model';

interface Hit { kind: string; label: string; sub?: string; to: string; score: number }
const EXTRA: [string, string][] = [['/draft', 'Draft center'], ['/rules', 'Rulebook'], ['/meeting', 'Annual meeting'], ['/vote', 'Votes'], ['/proposals', 'Proposals'], ['/keepers', 'Keeper tracker'], ['/account', 'My account'], ['/official', 'Official panel'], ['/explore/h2h/all', 'Every matchup (head-to-head grid)'], ['/calendar', 'Calendar'], ['/trade-finder', 'Trade finder'], ['/teams', 'Teams'], ['/rivals', 'Rivalry Week'], ['/players/stats', 'Player stats'], ['/players/compare', 'Compare players'], ['/explore/whatif-rosters?tab=random', 'Random timeline'], ['/next-season', 'Next season schedule and opponents'], ['/league/around', 'Season Wrapped']];

export default function SearchOverlay({ onClose }: { onClose: () => void }) {
  const [q, setQ] = useState('');
  const [k, setK] = useState(0);
  const nav = useNavigate();
  const players = usePlayers(); const all = useAll(); const moves = useMoves(all.data);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => { input.current?.focus(); const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; addEventListener('keydown', esc); document.body.style.overflow = 'hidden'; return () => { removeEventListener('keydown', esc); document.body.style.overflow = ''; }; }, [onClose]);
  const hits = useMemo<Hit[]>(() => {
    const t = q.trim().toLowerCase(); if (t.length < 2) return [];
    const sc = (s: string) => { const x = s.toLowerCase(); return x === t ? 100 : x.startsWith(t) ? 80 : x.split(/\s+/).some((w) => w.startsWith(t)) ? 60 : x.includes(t) ? 30 : 0; };
    const out: Hit[] = [];
    for (const [to, label] of [...HUBS.flatMap((h) => h.tabs.filter((x) => x.to !== '/team/').map((x) => [x.to, `${x.label} · ${h.title}`] as [string, string])), ...EXTRA]) { const s = sc(label); if (s) out.push({ kind: 'Page', label, to, score: s + 5 }); }
    for (const p of PEOPLE) { const s = sc(p.name); if (s) out.push({ kind: 'Manager', label: p.name, sub: p.former ? 'former member' : undefined, to: `/explore/manager/${p.id}`, score: s + 10 }); }
    const cur = all.data?.seasons[0];
    for (const tm of cur?.teams ?? []) { const s = Math.max(sc(tm.teamName), sc(teamPeopleLabel(tm.people))); if (s) out.push({ kind: 'Team', label: tm.teamName, sub: `${teamPeopleLabel(tm.people)} · ${cur!.season}`, to: `/team/${cur!.season}/${tm.rosterId}`, score: s + 8 }); }
    const P = players.data;
    if (P) {
      const rostered = new Set(cur?.rosters.flatMap((r) => [...(r.players ?? []), ...(r.reserve ?? []), ...(r.taxi ?? [])]) ?? []);
      for (const [id, p] of Object.entries(P)) {
        if (!p.position || !['QB', 'RB', 'WR', 'TE', 'K', 'DEF'].includes(p.position)) continue;
        const s = sc(playerName(P, id)); if (!s) continue;
        out.push({ kind: 'Player', label: playerName(P, id), sub: [p.position, p.team ?? 'FA', rostered.has(id) ? 'on a GLDL roster' : ''].filter(Boolean).join(' · '), to: `/explore/player/${id}`, score: s + (rostered.has(id) ? 12 : 0) + (p.team ? 4 : 0) - Math.min(20, (p.search_rank ?? 9999) / 500) });
      }
      // trades involving a player whose name matches
      const ids = new Set(out.filter((h) => h.kind === 'Player' && h.score >= 60).slice(0, 6).map((h) => `player:${h.to.split('/').pop()}`));
      for (const e of moves.data?.events ?? []) if (e.kind === 'trade' && e.legs.some((l) => ids.has(l.asset))) {
        const who = e.legs.filter((l) => l.asset.startsWith('player:')).map((l) => playerName(P, l.asset.slice(7))).slice(0, 3).join(', ');
        out.push({ kind: 'Trade', label: `${e.season} trade · ${who}`, to: `/explore/trade/${e.id}`, score: 40 });
      }
    }
    return out.sort((a, b) => b.score - a.score).slice(0, 25);
  }, [q, players.data, all.data, moves.data]);
  useEffect(() => setK(0), [q]);
  const go = (h: Hit) => { nav(h.to); onClose(); };
  return createPortal(
    <div className="search-ov" role="dialog" aria-modal="true" aria-label="Search" onClick={onClose}>
      <div className="search-box card" onClick={(e) => e.stopPropagation()}>
        <input ref={input} type="search" placeholder="Search players, managers, teams, trades, pages…" value={q} onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); setK((x) => Math.min(hits.length - 1, x + 1)); } if (e.key === 'ArrowUp') { e.preventDefault(); setK((x) => Math.max(0, x - 1)); } if (e.key === 'Enter' && hits[k]) go(hits[k]); }} />
        <div className="search-hits">
          {q.trim().length < 2 ? <div className="muted small" style={{ padding: 10 }}>Type at least two letters.{!players.data && ' Player names are still loading.'}</div>
            : !hits.length ? <div className="muted small" style={{ padding: 10 }}>No matches.</div>
            : hits.map((h, i) => <button key={h.kind + h.to + i} className={`search-hit ${i === k ? 'on' : ''}`} onMouseEnter={() => setK(i)} onClick={() => go(h)}><span className="tag">{h.kind}</span><span><b>{h.label}</b>{h.sub && <span className="muted small" style={{ display: 'block' }}>{h.sub}</span>}</span></button>)}
        </div>
        <div className="muted small" style={{ padding: '6px 10px' }}>↑ ↓ to move · Enter to open · Esc to close</div>
      </div>
    </div>, document.body);
}
