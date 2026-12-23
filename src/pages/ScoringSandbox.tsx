import { liveParams } from '../lib/query';
// Scoring sandbox: change one scoring rule and see which past games and standings would change.
// Preview only: recalculated in this browser from Sleeper's stats; official scores never change.
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useAll } from './exploreData';
import { sleeper, type SStatLine } from '../lib/sleeper';
import { teamPeopleLabel, regularWeeks, DIVISIONAL_FROM, type SeasonData, shortLabel } from '../lib/model';
import { flips, ruleGroup, ruleLabel, sandbox, savedTests, saveTests, winnerOf, type SavedTest, type SGame } from '../lib/sandbox';
import { scenario, type OTeam } from '../lib/odds';
import { rulesForSeason } from '../data/seasonRules';
import { usePageTab, useParamKey, useResetParams, useTabParam } from '../components/nav';
import { DataStatus, matchupLink } from '../components/ui';
import { Skeleton } from '../components/kit';
import { margin, vsScore } from '../lib/format';

const sgn = (x: number) => `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x).toFixed(2)}`;

export default function ScoringSandbox() {
  const all = useAll();
  const [sp, setSp] = useSearchParams();
  const [tab, bar] = usePageTab([{ key: 'test', label: 'Rule test' }, { key: 'stand', label: 'Standings' }, { key: 'saved', label: 'Saved tests' }]);
  // on the Rules page its tab and filters get its prefix (sbx-tab, sbx-rule…); the season stays shared
  const K = useParamKey(); const tabKey = useTabParam(); const reset = useResetParams(K);
  const addr = (k: string) => (k === 'tab' ? tabKey : K(k));
  const set = (k: string, v: string | null) => setSp((p) => { const n = liveParams(p); if (v == null) n.delete(addr(k)); else n.set(addr(k), v); return n; }, { replace: true });
  const seasons = (all.data?.seasons ?? []).filter((s) => Object.values(all.data!.raw[s.season]?.raw ?? {}).some((ms) => ms.some((m) => (m.starters ?? []).length)));
  const season = sp.get(K('season')) ?? seasons[0]?.season ?? '';
  const sd = seasons.find((s) => s.season === season);
  const [result, setResult] = useState<{ key: string; from: number; to: number; upTo: number; games: SGame[]; season: string; missing: number[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (!all.data || !sd) return <><Head /><Skeleton rows={4} h={60} /></>;
  const scoring = sd.league.scoring_settings ?? {};
  const keys = Object.keys(scoring).sort((a, b) => ruleGroup(a).localeCompare(ruleGroup(b)) || ruleLabel(a).localeCompare(ruleLabel(b)));
  const key = sp.get(K('rule')) && sp.get(K('rule'))! in scoring ? sp.get(K('rule'))! : keys.includes('def_forced_punts') ? 'def_forced_punts' : keys[0];
  const raw = all.data.raw[season]?.raw ?? {};
  const regW = regularWeeks(sd.league);
  const doneW = all.data.games.filter((g) => g.season === season && g.type === 'regular' && g.final).map((g) => g.weeks[0]);
  const lastW = Math.max(0, ...doneW);
  const upTo = Math.min(Number(sp.get(K('upto')) ?? lastW), lastW);
  const toStr = sp.get(K('to')) ?? '0';
  const to = Number(toStr);
  const run = async (k = key, val = to, u = upTo) => {
    setBusy(true); setErr(null);
    try {
      const weeks = Array.from({ length: Math.min(u, regW) }, (_, i) => i + 1);
      const lines = await Promise.all(weeks.map((w) => sleeper.weekStats(season, w).then((r) => r.data).catch(() => [] as SStatLine[])));
      const byW = new Map(weeks.map((w, i) => [w, lines[i]]));
      const have = weeks.filter((_, i) => lines[i].length);
      if (!have.length) throw new Error('Sleeper’s weekly stats didn’t load.');
      setResult({ key: k, from: scoring[k], to: val, upTo: u, games: sandbox(raw, byW, scoring, k, val, have).filter((g) => g.cur[0] + g.cur[1] > 0), season, missing: weeks.filter((w) => !have.includes(w)) });
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  const nm = (rid: number) => teamPeopleLabel(sd.teams.find((t) => t.rosterId === rid)?.people ?? []);
  const stale = result && (result.key !== key || result.to !== to || result.upTo !== upTo || result.season !== season);
  return (
    <>
      <Head />
      <DataStatus states={[all]} />
      {bar}
      <div className="pp-sel">
        <select aria-label="Season" value={season} onChange={(e) => { setResult(null); reset({ season: e.target.value, tab, rule: null, to: null, upto: null }); }}>{seasons.map((s) => <option key={s.season} value={s.season}>Season {s.season}</option>)}</select>
        <select aria-label="Weeks" value={upTo} onChange={(e) => set('upto', e.target.value)}>{Array.from({ length: lastW }, (_, i) => lastW - i).map((w) => <option key={w} value={w}>Weeks 1–{w}</option>)}</select>
      </div>
      {tab === 'saved' ? <Saved onLoad={(t) => { reset({ season: t.season, rule: t.key, to: String(t.to), upto: String(t.weeks), tab: 'test' }); setResult(null); }} />
        : <>
          {tab === 'test' && <>
            <h2 className="ww-h">Change one rule</h2>
            <select className="sb-rule" aria-label="Scoring rule" value={key} onChange={(e) => { set('rule', e.target.value); set('to', String(scoring[e.target.value] ?? 0)); }}>
              {[...new Set(keys.map(ruleGroup))].map((g) => <optgroup key={g} label={g}>{keys.filter((k) => ruleGroup(k) === g).map((k) => <option key={k} value={k}>{g} · {ruleLabel(k)}</option>)}</optgroup>)}
            </select>
            <div className="lk-cards sb-vals"><div><span>Current</span><b>{sgn(scoring[key])}</b></div><div><span>Test</span><input type="number" step="0.05" value={toStr} onChange={(e) => set('to', e.target.value)} aria-label="Test value" /></div></div>
            <button className="ww-sleeper sb-run" onClick={() => void run()} disabled={busy}>{busy ? 'Recalculating…' : 'Recalculate season'}</button>
            {err && <p className="notice small">{err}</p>}
          </>}
          {!result ? (tab === 'stand' ? <div className="card empty">Run a rule test first, then compare standings here.</div> : null)
            : <>{stale && <p className="notice small">The settings changed since this run. Tap Recalculate to update.</p>}
              {result.missing.length > 0 && <p className="notice small">Sleeper had no stats for week{result.missing.length > 1 ? 's' : ''} {result.missing.join(', ')}, so {result.missing.length > 1 ? 'they were' : 'it was'} left out.</p>}
              {tab === 'test' ? <Flips r={result} nm={nm} season={season} onSave={() => { const t: SavedTest = { id: String(Date.now()), season, key: result.key, from: result.from, to: result.to, weeks: result.upTo, flips: flips(result.games).length, at: new Date().toISOString().slice(0, 10) }; saveTests([t, ...savedTests()]); }} set={set} />
                : <Standings r={result} sd={sd} nm={nm} />}</>}
          <p className="muted small center">Preview only · Official scores stay unchanged. Recalculated from Sleeper’s weekly stats with the {season} rules; a total can differ from the official score by a stat correction.</p>
        </>}
    </>
  );
}

function Head() { return <div className="pagehead"><div><div className="eyebrow"><Link to="/rules">League tools</Link></div><h1>Scoring sandbox</h1></div></div>; }

function Flips({ r, nm, season, onSave, set }: { r: { key: string; from: number; to: number; games: SGame[] }; nm: (rid: number) => string; season: string; onSave: () => void; set: (k: string, v: string | null) => void }) {
  const [team, setTeam] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const fl = flips(r.games);
  const teams = new Set(fl.flatMap((g) => [g.a, g.b]));
  const shown = fl.filter((g) => !team || g.a === Number(team) || g.b === Number(team));
  const avg = r.games.length ? r.games.reduce((s, g) => s + Math.abs(g.test[0] - g.cur[0]) + Math.abs(g.test[1] - g.cur[1]), 0) / (r.games.length * 2) : 0;
  const f = (s: string) => shortLabel(s);
  return (
    <>
      <div className="sechead"><h2>Results that flip</h2><select aria-label="Team" value={team} onChange={(e) => setTeam(e.target.value)}><option value="">Everyone</option>{[...new Set(r.games.flatMap((g) => [g.a, g.b]))].map((t) => <option key={t} value={t}>{nm(t)}</option>)}</select></div>
      <div className="lk-cards"><div><b>{fl.length} of {r.games.length}</b><span>games</span></div><div><b>{teams.size}</b><span>teams affected</span></div><div><b>{margin(avg)}</b><span>avg change per team</span></div></div>
      {shown.map((g) => { const id = `${g.week}-${g.mid}`; const o = open === id || (open == null && g === shown[0]); const wc = winnerOf(g.cur), wt = winnerOf(g.test); const before = Math.abs(g.cur[0] - g.cur[1]), after = Math.abs(g.test[0] - g.test[1]); const loser = wc === 0 ? g.a : g.b; return (
        <div key={id} className={`card sb-flip ${o ? 'open' : ''}`}>
          <button className="ro-p-h" onClick={() => setOpen(o ? '' : id)} aria-expanded={o}><b>Week {g.week} · {f(nm(g.a))} vs {f(nm(g.b))}</b><span>{o ? '▲' : '▼'}</span></button>
          {o && <div className="ro-p-b">
            <div className="sb-tbl"><div className="head"><span>Manager</span><span>Current</span><span>Test</span></div>
              {[0, 1].map((i) => <div key={i}><span>{nm(i ? g.b : g.a)}</span><span className={wc === i ? 'win' : ''}>{vsScore(g.cur[i], g.cur[1 - i])}</span><span className={wt === i ? 'win' : ''}>{vsScore(g.test[i], g.test[1 - i])}</span></div>)}</div>
            <p className="small">{f(nm(g.a))}’s starters: {g.stat[0]} {ruleLabel(r.key).toLowerCase()}. {f(nm(g.b))}’s: {g.stat[1]}.</p>
            <div className="mr-call"><b>{wt === -1 ? `A ${margin(before)}-point ${f(nm(wc === 0 ? g.a : g.b))} win becomes a tie.` : wc === -1 ? `A tie becomes a ${margin(after)}-point ${f(nm(wt === 0 ? g.a : g.b))} win.` : `A ${margin(before)}-point win for ${f(nm(wc === 0 ? g.a : g.b))} becomes a ${margin(after)}-point loss.`}</b>{wt !== -1 && wc !== -1 && <span>{f(nm(loser))} wins instead.</span>}</div>
            <Link to={matchupLink(season, g.week, g.mid)}>View scoring plays ›</Link>
          </div>}
        </div>); })}
      {!fl.length && <div className="card empty">No game changes winner with {ruleLabel(r.key)} at {sgn(r.to)} instead of {sgn(r.from)}.</div>}
      <div className="ex-links row"><button className="linkbtn" onClick={() => set('tab', 'stand')}>Compare standings ›</button><button className="linkbtn" onClick={() => { onSave(); setSaved(true); }}>{saved ? 'Saved ✓' : 'Save this test'}</button></div>
    </>
  );
}

function Standings({ r, sd, nm }: { r: { games: SGame[] }; sd: SeasonData; nm: (rid: number) => string }) {
  const divisional = Number(sd.season) >= DIVISIONAL_FROM;
  const key = (rid: number) => sd.teams.find((t) => t.rosterId === rid)!.key;
  const teams: OTeam[] = sd.teams.map((t) => ({ key: t.key, div: divisional ? t.division ?? 1 : 1, ppg: 100, sd: 20 }));
  const h2h = rulesForSeason(sd.season).headToHead;
  const cur = scenario(teams, r.games.map((g) => ({ a: key(g.a), b: key(g.b), aPts: g.cur[0], bPts: g.cur[1] })), [], {}, h2h);
  const tst = scenario(teams, r.games.map((g) => ({ a: key(g.a), b: key(g.b), aPts: g.test[0], bPts: g.test[1] })), [], {}, h2h);
  const cut = divisional ? 3 : sd.league.settings.playoff_teams || 4;
  const divs = [...new Set(teams.map((t) => t.div))].sort();
  return (
    <>
      {divs.map((d) => (
        <section key={d} className="card mr-tbl" style={{ marginTop: 10 }}>
          {divs.length > 1 && <div className="ex-team-h">Division {d}</div>}
          <div className="mr-row head sb4"><span>Manager</span><span>Current</span><span>Test</span><span>Seed</span></div>
          {sd.teams.filter((t) => (divisional ? t.division ?? 1 : 1) === d).sort((a, b) => tst.seedOf.get(a.key)! - tst.seedOf.get(b.key)!).map((t) => { const c = cur.st.get(t.key)!, s = tst.st.get(t.key)!; const cs = cur.seedOf.get(t.key)!, ts = tst.seedOf.get(t.key)!; return (
            <div key={t.key} className={`mr-row sb4 ${cs !== ts ? 'me' : ''}`}><span>{nm(t.rosterId)}</span><span>{c.wins}–{c.losses}</span><span>{s.wins}–{s.losses}</span><span>{ts}{cs !== ts ? ` (was ${cs})` : ''}{(cs <= cut) !== (ts <= cut) ? (ts <= cut ? ' ↑ in' : ' ↓ out') : ''}</span></div>); })}
        </section>
      ))}
      <p className="muted small">Both columns are recalculated from Sleeper’s stats so only the rule differs. Top {cut}{divisional ? ' per division' : ''} make the playoffs.</p>
    </>
  );
}

function Saved({ onLoad }: { onLoad: (t: SavedTest) => void }) {
  const [list, setList] = useState(savedTests);
  if (!list.length) return <div className="card empty">No saved tests yet. Run a rule test and tap “Save this test”. Saved tests stay in this browser.</div>;
  return (
    <div className="card mr-tbl">
      {list.map((t) => <div key={t.id} className="mr-row sb-saved"><button className="linklike" onClick={() => onLoad(t)}>{ruleLabel(t.key)}: {sgn(t.from)} → {sgn(t.to)}</button><span className="small">{t.season} · wks 1–{t.weeks}</span><span>{t.flips} flip{t.flips === 1 ? '' : 's'}</span><button className="chip" onClick={() => { const n = list.filter((x) => x.id !== t.id); saveTests(n); setList(n); }} aria-label="Delete this saved test">✕</button></div>)}
    </div>
  );
}
