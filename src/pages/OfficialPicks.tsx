// Official panel → Weekly picks: each week's lock time (the first NFL kickoff). The database fills these in on its
// own from the NFL schedule; an official can fill empty weeks now or move a week that hasn't locked yet.
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, type PickLock } from '../lib/backend';
import { useLeague } from '../lib/context';
import { lastSeasonWeek } from '../lib/model';
import { firstKickoffs } from '../lib/picks';
import { fmtLong, fromEtInput, toEtInput } from '../lib/time';

export default function OfficialPicks() {
  const { current, nfl } = useLeague();
  const season = current.data?.season;
  const last = current.data ? lastSeasonWeek(current.data.league, current.data.season) : 17;
  const [locks, setLocks] = useState<PickLock[] | null>(null);
  const [edit, setEdit] = useState<Record<number, string>>({});
  const [msg, setMsg] = useState<{ ok?: string; err?: string }>({});
  const [busy, setBusy] = useState(false);
  const load = () => { if (season) api.pickLocks(season).then(setLocks, (e: Error) => { setLocks([]); setMsg({ err: /does not exist|schema cache/i.test(e.message) ? 'Run the database update (update 8) in Supabase first.' : e.message }); }); };
  useEffect(load, [season]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!season || !locks) return <section className="card pad"><h3>Weekly picks lock times</h3><div className="empty">Loading…</div></section>;
  const fromWeek = Math.max(1, Math.min(nfl.data?.week ?? 1, last));
  const weeks = Array.from({ length: last }, (_, i) => i + 1);
  const now = Date.now();
  const run = async (p: () => Promise<string>) => { setBusy(true); setMsg({}); try { setMsg({ ok: await p() }); load(); } catch (e) { setMsg({ err: (e as Error).message }); } setBusy(false); };
  return (
    <section className="card pad" style={{ marginBottom: 12 }}>
      <h3>Weekly picks lock times ({season})</h3>
      <p className="muted small">Picks for a week lock at its first NFL kickoff. The site fills these in on its own from the NFL schedule a few times a day; times you set here stay as you set them. A week that has locked can’t be reopened. <Link to="/picks">Open weekly picks</Link></p>
      <div className="chips" style={{ margin: '6px 0 10px' }}>
        <button className="chip on" disabled={busy} onClick={() => void run(async () => {
          const empty = weeks.filter((w) => w >= fromWeek && !locks.some((l) => l.week === w));
          if (!empty.length) return 'Every week from here on already has a lock time.';
          const t = await firstKickoffs(season, empty);
          if (!t.length) throw new Error('ESPN’s schedule didn’t answer. Try again later, or set the times by hand below.');
          const n = await api.setPickLocks(season, t);
          return `Set ${n} week${n === 1 ? '' : 's'} from the NFL schedule.`;
        })}>Fill empty weeks from the NFL schedule</button>
      </div>
      {msg.ok && <div className="notice info" role="status">{msg.ok}</div>}
      {msg.err && <div className="notice" role="status">{msg.err}</div>}
      <table className="tbl"><thead><tr><th>Week</th><th>Locks</th><th>Set by</th><th>Change (Eastern)</th></tr></thead>
        <tbody>{weeks.filter((w) => w >= fromWeek - 1).map((w) => {
          const l = locks.find((x) => x.week === w); const past = !!l && Date.parse(l.lock_at) <= now;
          return <tr key={w}><td>Week {w}</td><td>{l ? fmtLong(new Date(l.lock_at)) : <span className="muted">Not set</span>}{past && <span className="muted"> · locked</span>}</td><td>{l ? (l.source === 'espn' ? 'NFL schedule' : 'An official') : '—'}</td>
            <td>{past ? '—' : <span className="lock-edit"><input type="datetime-local" aria-label={`Week ${w} lock time`} value={edit[w] ?? toEtInput(l?.lock_at)} onChange={(e) => setEdit({ ...edit, [w]: e.target.value })} />
              <button className="chip" disabled={busy || !edit[w]} onClick={() => void run(async () => { await api.setPickLocks(season, [{ week: w, lock_at: fromEtInput(edit[w]) }]); setEdit((x) => { const n = { ...x }; delete n[w]; return n; }); return `Week ${w} now locks ${fmtLong(new Date(fromEtInput(edit[w])))}.`; })}>Save</button></span>}</td></tr>;
        })}</tbody></table>
    </section>
  );
}
