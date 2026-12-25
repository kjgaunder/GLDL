// One search box for the whole site: players, managers, this season's teams, trades and pages.
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { useAll, useMoves, usePlayers } from '../pages/exploreData';
import { playerName } from '../lib/allData';
import { PEOPLE } from '../data/league';
import { HUBS } from './hubs';
import { teamPeopleLabel } from '../lib/model';
import { SECTIONS } from '../pages/SectionHub';
import { useMyPerson } from '../lib/gameday';
import { useLeague } from '../lib/context';
import { useKeeperWindow } from '../lib/keeperWindow';
import { PROSPECTS_2027 } from '../data/prospects2027';
import { prospectHref } from '../lib/prospectLink';

/** Every page once, with what it's for: the section hubs' cards (title and one-line purpose), then every tab and
 *  view in the navigation, then the extras. This is the feature directory search and "Every page" share. */
export function pageDirectory(): { to: string; label: string; sub: string; where: string }[] {
  const out = new Map<string, { to: string; label: string; sub: string; where: string }>();
  // one entry per address, a part of a combined page (?tab=, #anchor) included, so search can open the part itself
  const add = (to: string, label: string, sub: string, where: string) => { const k = to; if (!out.has(k)) out.set(k, { to, label, sub, where }); else if (!out.get(k)!.sub && sub) out.get(k)!.sub = sub; };
  for (const s of SECTIONS) for (const g of s.groups) for (const [to, t, sub] of g.cards) add(to, t, sub, `${s.title} · ${g.q}`);
  for (const h of HUBS) for (const t of h.tabs) { if (t.to !== '/team/') add(t.to, t.label, '', h.title); for (const [to, l] of t.views ?? []) add(to, l, '', `${h.title} · ${t.label}`); }
  for (const [to, l] of EXTRA) { const i = l.indexOf(':'); add(to, i > 0 ? l.slice(0, i) : l, i > 0 ? l.slice(i + 1).trim() : '', 'Commissioner’s Office'); }
  return [...out.values()];
}
/** Sections of a team page, so "carry" or "luck" can open them on your own team. Keepers is there only in the
 *  offseason before the cut-down (teamSections). */
export const TEAM_SECTIONS: [string, string][] = [['story', 'Storylines'], ['schedule', 'Schedule & results'], ['roster', 'Roster'], ['scoring', 'Scoring'], ['report', 'Season report'], ['keepers', 'Keepers'], ['outlook', 'Trade outlook'], ['future', 'Future'], ['picks', 'Draft picks'], ['luck', 'Schedule luck'], ['lineups', 'Lineup calls'], ['carry', 'Carry Index'], ['td', 'Touchdowns'], ['continuity', 'Lineup continuity'], ['exposure', 'NFL exposure'], ['oneplayer', 'One player away'], ['origins', 'Roster origins'], ['waivers', 'Waiver returns']];
export const teamSections = (keepersOpen: boolean) => TEAM_SECTIONS.filter(([id]) => id !== 'keepers' || keepersOpen);

interface Hit { kind: string; label: string; sub?: string; to: string; score: number }
export const EXTRA: [string, string][] = [['/s/office#g-every-page', 'Every page: all stats, history and tools'], ['/draft', 'Draft center'], ['/rules', 'Rulebook'], ['/meeting', 'Annual meeting'], ['/meeting?tab=votes', 'Votes: open ballots and every result'], ['/meeting?tab=meeting', 'Meeting mode: agenda, awards, punishment vote, the draft'], ['/meeting?tab=proposals', 'Proposals: suggest a rule change for the meeting'], ['/draft?tab=keepers', 'Keepers: who stays, who goes'], ['/account', 'My account'], ['/official', 'Official panel'], ['/explore/h2h#grid', 'Every matchup (head-to-head grid)'], ['/s/office#g-calendar', 'Calendar'], ['/trade-center?tab=finder', 'Trade finder'], ['/trade-center?tab=block', 'Trade block: players each team would move, what it wants, and who it can spare'], ['/draft?tab=mock', 'Mock draft: practice the rookie draft with the 2027 class'], ['/teams', 'Teams'], ['/explore/h2h#rivals', 'Rivalry Week: this year’s rival pairs'], ['/players/stats', 'Player stats'], ['/players/values?tab=bombs', 'Ticking time bombs: older players near the cliff'], ['/players/values?tab=bombs&bomb-tab=off', 'Players who fell off a cliff, and who was holding them'], ['/compare?tab=players', 'Compare players'], ['/explore/whatif-rosters', 'Alternate seasons: every schedule each season could have had'], ['/hall?tab=titles', 'Titles expected: who should have won more'], ['/scores?tab=next', 'Next season schedule and opponents'], ['/league/around', 'Season Wrapped'], ['/teams?tab=teams', 'Dynasty power: every team ranked'], ['/hall', 'Hall of Fame: trophy room, banners'], ['/hall?tab=seasons', 'Season vault, Toilet Bowl and punishments'], ['/hall?tab=rivalries', 'Rivalries: all-time series'], ['/explore/records?tab=season', 'Season by season records: each season’s highs and lows'], ['/kickoff?tab=weather', 'Game day weather: wind, snow, rain at kickoff'], ['/trade-center#ideas', 'Trade ideas: ideas for your team, saved deals (Trade center)'], ['/live', 'GLDL LIVE: Fantasy RedZone live scoring'], ['/live?tab=recap', 'Week replay: every scoring play of any finished week'], ['/league?tab=picture', 'Playoff picture: who to root for, clinch scenarios, tiebreakers'], ['/league?tab=bracket', 'Bracket: every playoff and Toilet Bowl game'], ['/teams?tab=luck', 'Schedule luck: expected wins, wins by schedule'], ['/teams?tab=odds', 'Playoff odds: chances for every team'], ['/explore/report', 'The Perfect GM: every manager graded on drafting, trades, lineups, waivers'], ['/explore/report?tab=away', 'The ones that got away: cuts, trades and picks people miss'], ['/explore/report?tab=rebuilt', 'What if every move had been right: rebuilt rosters'], ['/trade-center?tab=plan', 'Plan: play out a rebuild or a run at the title'], ['/teams?tab=injuries', 'Injuries: which teams were hit hardest, healthy records'], ['/my?change=1', 'Change my team'], ['/explore/analytics?tab=exposure', 'NFL team exposure: which NFL teams your lineup depends on'], ['/kickoff?tab=kickoff', 'Kickoff planner: late swap flex tips, auto-sub helper, late games'], ['/explore/movement?tab=origins', 'Roster origins: points from draft, trades, free agency; tenure; former players'], ['/draft?tab=history&part=trail', 'Pick trail: where each draft pick went, picks by owner, redraft'], ['/rules?tab=sandbox', 'Scoring sandbox: test a scoring rule change on past games'], ['/explore/trades?tab=partners', 'Trade partners: who trades with whom, repeat deals'], ['/free-agents?tab=returns', 'Waiver returns: what claims and free adds produced'], ['/draft?tab=keepers&keep-tab=past', 'Keeper cut review: where cut players landed'], ['/explore/records?tab=watch', 'Record watch: records in reach, just broken, near misses'], ['/explore/records?tab=scores', 'Score records: highs and lows by season, week and manager'], ['/draft?tab=history&part=board', 'Still on the board: who was available after each draft pick'], ['/hall?tab=titles&part=byes', 'Bye week effect: do playoff bye teams win?'], ['/scores?tab=corrections', 'Score corrections: stat changes after games, results flipped'], ['/explore/heartbreak?tab=nemeses', 'Nemeses: the players who keep beating you'], ['/explore/analytics?tab=continuity', 'Lineup continuity: weekly starter changes, starting streaks'], ['/hall?tab=titles&part=dna', 'Championship DNA: players who keep winning titles, how champions were built'], ['/hall?tab=titles&part=graveyard', 'Championship Graveyard: best teams that never won'], ['/explore/movement?tab=churn', 'Roster churn: pickups, trades, tenure, manager styles'], ['/explore/movement?tab=revolving', 'Revolving Door: most-traded players, player journeys'], ['/explore/movement?tab=stash', 'Stash tracker: bench stashes, first starts, breakouts'], ['/explore/analytics?tab=carry', 'Carry Index: which players carried each team'], ['/explore/heartbreak', 'Heartbreak Index: most painful losses'], ['/explore/heartbreak?tab=villains', 'GLDL Villains: who did the most damage'], ['/explore/heartbreak?tab=spoilers', 'Spoiler report: eliminated teams that changed the playoff race'], ['/explore/shuffle', 'Division shuffle: swap divisions and see who makes the playoffs'], ['/explore/analytics?tab=td', 'Touchdown dependency: TD share, regression, remove-TD simulator'], ['/explore/analytics?tab=bonus', '50+ yard bonus tracker: long-TD bonuses, games decided, bonus simulator'], ['/players/values?tab=monopoly', 'Positional monopoly: who owns the top players at each position'], ['/trade-center?tab=block#spare', 'The Expendables: trade candidates and best fits (on the Trade block page)'], ['/kickoff?tab=boom', 'Boom or bust: weekly boom/bust chances, start/sit'], ['/players/stats?tab=share', 'Target share, carry share, air yards and points share of each NFL team'], ['/players/stats?tab=splits', 'Player splits: by month, by week, vs each NFL team, home/away, fantasy playoffs'], ['/explore/whatif-rosters?tab=one', 'One player away: the player who could have changed your season'], ['/explore/whatif-rosters?tab=sched', 'Schedule and lineup what-ifs: swap schedules, play the median'], ['/explore/trades?tab=butterfly', 'Butterfly Effect: follow a trade or move forward, alternate history'], ['/time-machine', 'GLDL Time Machine: the league at any week or date'], ['/league/around?tab=recap', 'League Wrap: weekly recap, heartbreak and villain of the week'], ['/hall?tab=managers#alltime', 'All-time table: every manager’s wins, titles and points'], ['/players?tab=news', 'News: injuries and headlines that matter'], ['/picks?tab=trivia', 'GLDL trivia: today’s eight questions, same for everyone'], ['/explore/trades?tab=moves', 'All moves: every claim, add, drop and trade'], ['/teams?tab=usage', 'Started vs. bench: who actually played'], ['/draft?tab=history&part=classes', 'Draft classes: every pick, grades, steals and busts'], ['/explore/heartbreak?tab=closest', 'Closest games ever: the smallest margins']];

export default function SearchOverlay({ onClose }: { onClose: () => void }) {
  const [q, setQ] = useState('');
  const [k, setK] = useState(0);
  const nav = useNavigate();
  const players = usePlayers(); const all = useAll(); const moves = useMoves(all.data);
  const input = useRef<HTMLInputElement>(null);
  const [me] = useMyPerson();
  const dir = useMemo(pageDirectory, []);
  const [recent] = useState<{ to: string; label: string }[]>(() => { try { return (JSON.parse(localStorage.getItem('gldl.recent') ?? '[]') as { to: string; label: string }[]).slice(0, 6); } catch { return []; } });
  useEffect(() => { input.current?.focus(); const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); }; addEventListener('keydown', esc); document.body.style.overflow = 'hidden'; return () => { removeEventListener('keydown', esc); document.body.style.overflow = ''; }; }, [onClose]);
  const { current } = useLeague();
  const keepersOpen = useKeeperWindow(current.data).open;
  const hits = useMemo<Hit[]>(() => {
    const t = q.trim().toLowerCase(); if (t.length < 2) return [];
    const sc = (s: string) => { const x = s.toLowerCase(); return x === t ? 100 : x.startsWith(t) ? 80 : x.split(/\s+/).some((w) => w.startsWith(t)) ? 60 : x.includes(t) ? 30 : 0; };
    const out: Hit[] = [];
    // next season's rookies aren't in Sleeper yet, so they come from the site's own list (4.4)
    for (const r of PROSPECTS_2027) { const s = sc(r.name); if (s) out.push({ kind: 'Rookie', label: r.name, sub: `${r.pos} · ${r.school} · 2027 class`, to: prospectHref(r.name), score: s + 2 }); }
    for (const p of dir) { const s = Math.max(sc(p.label), sc(p.sub) * 0.6, sc(p.where) * 0.4); if (s) out.push({ kind: 'Page', label: p.label, sub: [p.sub, p.where].filter(Boolean).join(' · '), to: p.to, score: s + 5 }); }
    const curT = all.data?.seasons[0];
    const myT = me ? curT?.teams.find((t) => t.people.includes(me as never)) : undefined;
    if (myT && curT) for (const [id, l] of teamSections(keepersOpen)) { const s = sc(l); if (s) out.push({ kind: 'My team', label: l, sub: `${myT.teamName} · ${curT.season}`, to: `/team/${curT.season}/${myT.rosterId}?tab=${id}`, score: s + 4 }); }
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
  }, [q, players.data, all.data, moves.data, dir, me, keepersOpen]);
  useEffect(() => setK(0), [q]);
  const go = (h: Hit) => { nav(h.to); onClose(); };
  return createPortal(
    <div className="search-ov" role="dialog" aria-modal="true" aria-label="Search" onClick={onClose}>
      <div className="search-box card" onClick={(e) => e.stopPropagation()}>
        <input ref={input} type="search" placeholder="Search players, managers, teams, trades, pages…" value={q} onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); setK((x) => Math.min(hits.length - 1, x + 1)); } if (e.key === 'ArrowUp') { e.preventDefault(); setK((x) => Math.max(0, x - 1)); } if (e.key === 'Enter' && hits[k]) go(hits[k]); }} />
        <div className="search-hits">
          {q.trim().length < 2 ? (recent.length ? <><div className="muted small" style={{ padding: '8px 10px 2px' }}>Recent pages</div>{recent.map((r) => <button key={r.to} className="search-hit" onClick={() => { nav(r.to); onClose(); }}><span className="tag"> Page</span><span><b>{r.label}</b></span></button>)}</> : <div className="muted small" style={{ padding: 10 }}>Type at least two letters.{!players.data && ' Player names are still loading.'}</div>)
            : !hits.length ? <div className="muted small" style={{ padding: 10 }}>No matches.</div>
            : hits.map((h, i) => <button key={h.kind + h.to + i} className={`search-hit ${i === k ? 'on' : ''}`} onMouseEnter={() => setK(i)} onClick={() => go(h)}><span className="tag"> {h.kind}</span><span><b>{h.label}</b>{h.sub && <span className="muted small" style={{ display: 'block' }}>{h.sub}</span>}</span></button>)}
        </div>
        <div className="muted small" style={{ padding: '6px 10px' }}>↑ ↓ to move · Enter to open · Esc to close</div>
      </div>
    </div>, document.body);
}
