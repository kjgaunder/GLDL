// Playoffs as a broadcast graphic: "Road to the title" and the Toilet Bowl, from the real divisional bracket.
// Scores can be hidden (spoiler-free); the choice is remembered in this browser.
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { divisionalBracket, shortTeam, teamPeopleLabel, type SeasonData, type SeasonGames } from '../lib/model';
import type { BGame } from '../lib/bracket';
import { payouts } from '../data/seasonRules';
import { HISTORY } from '../data/history';
import { allEvents } from '../lib/calendar';
import { vsScore } from '../lib/format';
import { matchupLink } from '../components/ui';
import { TrophySvg } from './HallOfFame';

const SHOW = 'gldl.showPlayoffScores';
function useShowScores(): [boolean, (v: boolean) => void] {
  const [on, setOn] = useState(() => { try { return localStorage.getItem(SHOW) !== 'off'; } catch { return true; } });
  return [on, (v) => { setOn(v); try { localStorage.setItem(SHOW, v ? 'on' : 'off'); } catch { /* blocked */ } }];
}

function ToiletSvg() {
  return (
    <svg viewBox="0 0 120 140" width="130" height="150" aria-hidden="true" className="hof-art">
      <defs><linearGradient id="tg" x1="0" x2="1"><stop offset="0" stopColor="#a8740a" /><stop offset=".5" stopColor="#ffd56b" /><stop offset="1" stopColor="#8f6208" /></linearGradient></defs>
      <rect x="66" y="10" width="34" height="54" rx="6" fill="url(#tg)" />
      <ellipse cx="54" cy="66" rx="40" ry="12" fill="url(#tg)" />
      <path d="M16 66 Q20 98 46 100 L62 100 Q88 98 92 66 Z" fill="url(#tg)" />
      <path d="M44 100 L40 116 L70 116 L66 100 Z" fill="url(#tg)" />
      <rect x="22" y="116" width="66" height="18" fill="#4a3018" stroke="url(#tg)" strokeWidth="2" />
      <text x="55" y="129" textAnchor="middle" fontSize="9" fontWeight="900" fill="#ffd56b" fontFamily="sans-serif">GLDL</text>
    </svg>
  );
}

export function PlayoffShow({ cur, sg, week }: { cur: SeasonData; sg: SeasonGames; week: number }) {
  const [sp] = useSearchParams();
  const [side, setSide] = useState<'champ' | 'tb'>(() => (sp.get('bowl') === 'tb' ? 'tb' : 'champ'));
  const [show, setShow] = useShowScores();
  const reg = sg.games.filter((g) => g.type === 'regular');
  const b = divisionalBracket(cur, reg, week, sg.raw);
  const G = (id: string) => b.games.find((g) => g.id === id)!;
  const T = (k?: string) => cur.teams.find((t) => t.key === k);
  const nm = (k?: string) => { const t = T(k); return t ? teamPeopleLabel(t.people) : '—'; };
  /** two cards sit side by side on a phone, so they use the short names: "Kyle G.", "Curtis & Josiah" */
  const nmS = (k?: string) => { const t = T(k); return t ? shortTeam(t.people) : '—'; };
  const pay = payouts(cur.season);
  const pun = HISTORY.find((h) => h.season === cur.season)?.punishment;
  const due = allEvents().find((e) => e.season === cur.season && /punishment/i.test(e.title));
  const href = (g: BGame) => { const ta = T(g.a?.key), tb = T(g.b?.key); const m = ta && tb ? (sg.raw[g.week] ?? []).find((x) => x.roster_id === ta.rosterId) : undefined; return m?.matchup_id != null ? matchupLink(cur.season, g.week, m.matchup_id) : null; };
  const status = (gs: BGame[]) => (gs.some((g) => g.status === 'live') ? <span className="po-live">● Live</span> : gs.every((g) => g.status === 'final') ? <span className="po-final">Final</span> : null);
  const sc = (g: BGame, s: 'a' | 'b') => (!show || !g.score || (g.status !== 'live' && g.status !== 'final') ? null : <b className="po-sc">{vsScore(g.score[s], g.score[s === 'a' ? 'b' : 'a'])}</b>);
  const row = (g: BGame, s: 'a' | 'b', bye?: boolean) => {
    const t = g[s]; const won = g.winner && t && g.winner.key === t.key; const lost = g.loser && t && g.loser.key === t.key, pts = sc(g, s);
    return <div className={`po-row ${show && won ? 'won' : ''} ${show && lost ? 'lost' : ''}`}>{t ? <><span className="po-seed">{t.seed}</span><span className="po-nm">{nmS(t.key)}</span>{bye && !pts && <span className="po-bye">Bye</span>}{pts}</> : <span className="po-tbd">{s === 'a' ? g.aFrom : g.bFrom}</span>}</div>;
  };
  const card = (g: BGame, cls?: string, bye?: boolean) => { const h = href(g); const body = <>{row(g, 'a', bye)}{row(g, 'b')}</>; return h ? <Link to={h} className={`po-card ${cls ?? ''}`}>{body}</Link> : <div className={`po-card ${cls ?? ''}`}>{body}</div>; };
  const W = cur.league.settings.playoff_week_start || 15;
  const placeName = (g: BGame, which: 'winner' | 'loser') => (show && g[which] ? nm(g[which]!.key) : null);
  const ch = G('ch'), tb = G('tb');
  return (
    <section className="po-show">
      <div className="po-tabs" role="tablist">{([['champ', 'Championship'], ['tb', 'Toilet Bowl']] as const).map(([k, l]) => <button key={k} role="tab" aria-selected={side === k} className={side === k ? `on t-${k}` : ''} onClick={() => setSide(k)}>{l}</button>)}</div>
      {side === 'champ' ? <>
        <div className="po-hero"><div><div className="po-kick">{cur.season} Playoffs</div><h2>Road to the title</h2></div><TrophySvg size={110} /></div>
        <div className="po-bar"><b>Week {W} · Wild Card</b>{status([G('wc1'), G('wc2')])}<label className="po-toggle"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Scores</label></div>
        <div className="po-pair"><div className="po-div d1"><div className="po-div-h">Division 1</div>{card(G('wc1'))}</div><div className="po-div d2"><div className="po-div-h">Division 2</div>{card(G('wc2'))}</div></div>
        <div className="po-conn" aria-hidden="true"><i className="d1" /><i className="d2" /></div>
        <div className="po-bar"><b>Week {W + 1} · Semifinals</b>{status([G('sf1'), G('sf2')])}</div>
        <div className="po-pair">{card(G('sf1'), 'd1', true)}{card(G('sf2'), 'd2', true)}</div>
        <div className="po-conn join" aria-hidden="true"><i className="d1" /><i className="d2" /></div>
        <div className="po-final-card">
          <div className="po-final-h">Week {W + 2} · Championship {status([ch])}</div>
          <div className="po-vs"><span>{ch.a ? nm(ch.a.key) : 'Division 1 winner'}{sc(ch, 'a') && <> {sc(ch, 'a')}</>}</span><em>VS</em><span>{ch.b ? nm(ch.b.key) : 'Division 2 winner'}{sc(ch, 'b') && <> {sc(ch, 'b')}</>}</span></div>
          <div className="po-pay"><span>🏆 Champion {pay.champion}{placeName(ch, 'winner') ? ` · ${placeName(ch, 'winner')}` : ''}</span><span>Runner-up {pay.runnerUp}</span></div>
        </div>
        <Link to={href(G('p3')) ?? '#'} className="po-mini"><b>Week {W + 2} · 3rd place</b><span>{G('p3').a && G('p3').b ? `${nm(G('p3').a!.key)} vs ${nm(G('p3').b!.key)}` : 'Semifinal losers'}</span><em>{pay.third}</em></Link>
        <Link to={href(G('p5')) ?? '#'} className="po-mini"><b>Week {W + 1} · 5th place</b><span>{G('p5').a && G('p5').b ? `${nm(G('p5').a!.key)} vs ${nm(G('p5').b!.key)}` : 'Wild Card losers'}</span></Link>
      </> : <>
        <div className="po-hero tbw"><div><div className="po-kick orange">{cur.season} Postseason</div><h2>Toilet Bowl</h2></div><ToiletSvg /></div>
        <div className="po-bar"><b>Week {W} · Opening round</b>{status([G('lb1'), G('lb2')])}<label className="po-toggle"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Scores</label></div>
        <div className="po-pair"><div className="po-div d1"><div className="po-div-h">Division 1</div>{card(G('lb1'))}</div><div className="po-div d2"><div className="po-div-h">Division 2</div>{card(G('lb2'))}</div></div>
        <div className="po-adv">Losers advance ↓</div>
        <div className="po-final-card tbw">
          <div className="po-final-h">Week {W + 1} · Toilet Bowl Final {status([tb])}</div>
          <div className="po-vs"><span>{tb.a ? nm(tb.a.key) : 'Division 1 loser'}{sc(tb, 'a') && <> {sc(tb, 'a')}</>}</span><em>VS</em><span>{tb.b ? nm(tb.b.key) : 'Division 2 loser'}{sc(tb, 'b') && <> {sc(tb, 'b')}</>}</span></div>
          <div className="po-tbres"><span className="safe">Winner · 9th · Safe{placeName(tb, 'winner') ? ` · ${placeName(tb, 'winner')}` : ''}</span><span className="doom">Loser · 10th{pun ? ' · Punishment' : ''}{placeName(tb, 'loser') ? ` · ${placeName(tb, 'loser')}` : ''}</span></div>
        </div>
        {pun && <div className="po-pun"><b>Last place: {pun}</b>{due?.at && <span>Due by {due.at.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}.</span>}<small>Voted at the league meeting.</small></div>}
        <div className="po-final-card seventh">
          <div className="po-final-h">Week {W + 1} · 7th place {status([G('p7')])}</div>
          <div className="po-vs"><span>{G('p7').a ? nm(G('p7').a!.key) : 'Division 1 winner'}{sc(G('p7'), 'a') && <> {sc(G('p7'), 'a')}</>}</span><em>VS</em><span>{G('p7').b ? nm(G('p7').b!.key) : 'Division 2 winner'}{sc(G('p7'), 'b') && <> {sc(G('p7'), 'b')}</>}</span></div>
          <div className="small" style={{ textAlign: 'center' }}>Sets the Toilet Bowl lottery bonuses (7th +2 entries, 8th +1).</div>
        </div>
      </>}
      {!show && <p className="small" style={{ textAlign: 'center', color: '#9fb1c3' }}>Scores and results are hidden. Turn on Scores to see them.</p>}
    </section>
  );
}
