import { plural } from '../lib/format';
// Officials only: rebuild what every player was worth at the end of each regular-season week since 2022, from
// Sleeper's weekly stats and GLDL scoring (no outside market existed in the data back then). Saved under a
// separate "rebuilt-" model so it never mixes with the live daily snapshots.
import { useState } from 'react';
import { useLeague } from '../lib/context';
import { useAll, usePlayers } from './exploreData';
import { useMoves } from './exploreData';
import { sleeper, type SStatLine } from '../lib/sleeper';
import { playerValues } from '../lib/values';
import { snapshotRows } from '../lib/snapshots';
import { MODEL } from '../lib/valuation';
import { api, backendReady } from '../lib/backend';
import { regularWeeks } from '../lib/model';

/** Add up weekly stat lines into season-to-date lines (games played included). */
export function sumLines(weeks: SStatLine[][]): SStatLine[] {
  const m = new Map<string, SStatLine>();
  for (const wk of weeks) for (const l of wk) {
    const x = m.get(l.player_id) ?? { player_id: l.player_id, stats: {} as Record<string, number>, player: l.player };
    for (const [k, v] of Object.entries(l.stats ?? {})) if (typeof v === 'number') x.stats[k] = (x.stats[k] ?? 0) + v;
    m.set(l.player_id, x);
  }
  return [...m.values()];
}
/** The Tuesday after week w (stats are final by then), counting from the season's first Thursday in September. */
export function weekDay(season: string, w: number) {
  const d = new Date(Date.UTC(+season, 8, 1)); while (d.getUTCDay() !== 4) d.setUTCDate(d.getUTCDate() + 1);
  d.setUTCDate(d.getUTCDate() + (w - 1) * 7 + 5);
  return d.toISOString().slice(0, 10);
}

export default function RebuildValues() {
  const { current } = useLeague();
  const all = useAll(); const moves = useMoves(all.data); const players = usePlayers();
  const [log, setLog] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const model = `rebuilt-${MODEL.version}`;
  const add = (x: string) => setLog((l) => [...l, x]);
  const run = async () => {
    const cur = current.data; if (!cur || !players.data || !all.data) return;
    setBusy(true); setLog([]);
    try {
      const done = new Set(await api.rebuiltDays(model));
      const seasons = all.data.seasons.map((s) => s.season).filter((s) => +s >= 2022).sort();
      for (const season of seasons) {
        const sd = all.data.seasons.find((s) => s.season === season)!;
        const reg = regularWeeks(sd.league);
        const [prev, prev2] = await Promise.all([sleeper.seasonStats(String(+season - 1)).then((r) => r.data).catch(() => undefined), sleeper.seasonStats(String(+season - 2)).then((r) => r.data).catch(() => undefined)]);
        const weekly: SStatLine[][] = [];
        for (let w = 1; w <= reg; w++) {
          const day = weekDay(season, w);
          const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Detroit' });
          if (day > today) break;
          weekly.push(await sleeper.weekStats(season, w).then((r) => r.data).catch(() => []));
          if (done.has(day)) { add(`${season} Week ${w}: already saved`); continue; }
          const rostered = new Set(moves.data?.wr.filter((x) => x.season === season && x.week === w).flatMap((x) => x.players) ?? []);
          const vals = playerValues(players.data, sumLines(weekly), prev, sd.league.scoring_settings ?? cur.league.scoring_settings ?? {}, sd.league.roster_positions?.length ? sd.league.roster_positions : cur.league.roster_positions, sd.teams.length || cur.teams.length,
            { prev2, rostered, ageOffset: +cur.season - +season, seasons: [season, String(+season - 1), String(+season - 2)] });
          const rows = snapshotRows(vals, rostered);
          const n = await api.saveRebuiltSnapshot(day, model, rows);
          add(`${season} Week ${w} (${day}): ${plural(n, 'player')} saved`);
        }
      }
      add('Done.');
    } catch (e) { add(`Stopped: ${(e as Error).message}`); } finally { setBusy(false); }
  };
  return (
    <section className="card pad" style={{ marginTop: 12 }}>
      <h3>Rebuild past player values</h3>
      <p className="small" style={{ marginTop: 0 }}>Works out every player’s value at the end of each regular-season week since 2022, using Sleeper’s weekly stats and GLDL scoring. There’s no outside market for the past, so these are GLDL-model values and show as “rebuilt” on player charts. Takes a few minutes; you can run it again later and it skips weeks already saved.</p>
      {!backendReady ? <div className="muted small">Needs the database connection.</div> : <button className="chip on" disabled={busy || !players.data || !all.data} onClick={run}>{busy ? 'Rebuilding…' : 'Rebuild past values'}</button>}
      {log.length > 0 && <pre className="small" style={{ maxHeight: 220, overflow: 'auto', whiteSpace: 'pre-wrap' }}>{log.join('\n')}</pre>}
    </section>
  );
}
