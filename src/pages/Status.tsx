import { useState } from 'react';
import { OFFICIAL_FLAGS, ROOT_LEAGUE_ID } from '../data/league';
import { API } from '../lib/sleeper';
import { cacheClear } from '../lib/cache';
import { findSuccessor, getLeagueOverride, loadSeason, setLeagueOverride, walkChain, type ChainEntry } from '../lib/model';
import { isFixtureMode } from '../lib/fixtures';
import { useLeague } from '../lib/context';

interface Check { name: string; ok: boolean | null; detail: string; ms?: number }

export default function Status() {
  const { resolution, phase, week } = useLeague();
  const [checks, setChecks] = useState<Check[]>([]);
  const [chain, setChain] = useState<ChainEntry[]>();
  const [running, setRunning] = useState(false);
  const [manual, setManual] = useState(getLeagueOverride() ?? '');

  async function run() {
    setRunning(true); setChecks([]);
    const add = (c: Check) => setChecks((x) => [...x, c]);
    const probe = async (name: string, path: string) => {
      const t = performance.now();
      try {
        const r = await fetch(API + path, { cache: 'no-store' });
        const ms = Math.round(performance.now() - t);
        if (!r.ok) return add({ name, ok: false, detail: `HTTP ${r.status}`, ms });
        const j = await r.json();
        add({ name, ok: true, detail: Array.isArray(j) ? `${j.length} records` : j?.name ? `“${String(j.name).trim()}” · season ${j.season}` : 'OK', ms });
      } catch (e) {
        add({ name, ok: false, detail: `${(e as Error).message}. The browser could not reach api.sleeper.app: offline, blocked by a network filter or extension, or a CORS failure.`, ms: Math.round(performance.now() - t) });
      }
    };
    const id = resolution.data?.id ?? ROOT_LEAGUE_ID;
    if (isFixtureMode()) add({ name: 'Mode', ok: null, detail: 'Fixture mode is on (?fixture=1). Live checks below still call Sleeper directly.' });
    await probe('NFL state', '/state/nfl');
    await probe('League', `/league/${id}`);
    await probe('Users', `/league/${id}/users`);
    await probe('Rosters', `/league/${id}/rosters`);
    await probe('Week matchups', `/league/${id}/matchups/${Math.max(1, Math.min(week || 1, 18))}`);
    await probe('Winners bracket', `/league/${id}/winners_bracket`);
    await probe('Traded picks', `/league/${id}/traded_picks`);
    try {
      const c = await walkChain(id); setChain(c);
      add({ name: 'Season chain', ok: true, detail: c.map((x) => `${x.season} (${x.teams})`).join(' ← ') + ' ← 2021 outside Sleeper' });
      const s = await loadSeason(id);
      const unm = s.teams.filter((t) => !t.assumedOwner).flatMap((t) => t.unmapped);
      add({ name: 'Owner map', ok: unm.length === 0, detail: unm.length ? `Unmapped user IDs: ${unm.join(', ')}. Add them to OWNER_MAP in src/data/league.ts.` : `All ${s.teams.length} rosters map to known managers.` });
      const succ = await findSuccessor(s);
      add({ name: 'Renewed league', ok: succ.status !== 'ambiguous', detail: succ.status === 'none' ? `No ${Number(s.season) + 1} league links back yet. The site stays on ${s.season}.` : succ.status === 'unique' ? `Found ${succ.candidates[0].season}: ${succ.candidates[0].league_id}. The site switches automatically.` : `Several candidates: ${succ.candidates.map((c) => c.league_id).join(', ')}. Choose one below.` });
    } catch (e) { add({ name: 'Season chain', ok: false, detail: (e as Error).message }); }
    setRunning(false);
  }

  return (
    <>
      <div className="pagehead"><div><div className="eyebrow">Diagnostics</div><h1>Connection check</h1></div></div>
      <div className="card pad">
        <div className="status">Current league ID <b className="mono">{resolution.data?.id ?? '…'}</b>{resolution.data?.hops.length ? ` · ${resolution.data.hops.join(', ')}` : ''} · phase {phase} · week {week || '—'}</div>
        <p style={{ fontSize: 14 }}>Reads only public Sleeper endpoints from your browser. No password or account is used.</p>
        <button className="chip on" onClick={run} disabled={running}>{running ? 'Checking…' : 'Run connection check'}</button>{' '}
        <button className="chip" onClick={() => cacheClear().then(() => location.reload())}>Clear saved data and reload</button>
      </div>
      {checks.length > 0 && (
        <div className="tbl-wrap card" style={{ marginTop: 12 }}><table className="tbl">
          <thead><tr><th>Check</th><th>Result</th><th className="num">ms</th></tr></thead>
          <tbody>{checks.map((c, i) => <tr key={i}><td className="mgr">{c.ok === true ? '✓ ' : c.ok === false ? '✕ ' : '• '}{c.name}</td><td style={{ fontSize: 13 }}>{c.detail}</td><td className="num">{c.ms ?? ''}</td></tr>)}</tbody>
        </table></div>
      )}
      <section>
        <div className="sechead"><h2>Manual league selection</h2></div>
        <div className="card pad">
          <p style={{ fontSize: 14, marginTop: 0 }}>Only needed if renewal is ambiguous. Saved in this browser only.</p>
          <div className="chips"><input type="text" inputMode="numeric" aria-label="Sleeper league ID" value={manual} onChange={(e) => setManual(e.target.value.trim())} placeholder={ROOT_LEAGUE_ID} />
            <button className="chip" onClick={() => { setLeagueOverride(manual || null); location.reload(); }}>Use this ID</button>
            <button className="chip" onClick={() => { setLeagueOverride(null); location.reload(); }}>Automatic</button></div>
          {chain && <div className="status" style={{ marginTop: 8 }}>Chain: {chain.map((c) => `${c.season} ${c.leagueId}`).join(' · ')}</div>}
        </div>
      </section>
      <section>
        <div className="sechead"><h2>Flagged for officials</h2></div>
        <div className="card pad">{OFFICIAL_FLAGS.map((f) => <div className="ev" key={f.id}><div><div className="what">{f.area}</div><div style={{ fontSize: 14 }}>{f.text}</div></div></div>)}</div>
      </section>
    </>
  );
}
