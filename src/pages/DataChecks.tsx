// Data checks for officials (audit, Dec 2026): every check, its result, and each place two numbers disagree.
// Read-only; an official decides what a difference means.
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAll, useMoves } from './exploreData';
import { runChecks, SAVED, savedCheck, type CheckStatus } from '../lib/diagnostics';
import { Skeleton } from '../components/kit';
import { api, backendReady, db } from '../lib/backend';
import { useLeague } from '../lib/context';
import { lockLabel } from '../lib/picks';

const WORD: Record<CheckStatus, string> = { ok: 'OK', warn: 'Look at this', fail: 'Problem', info: 'Note' };

export default function DataChecks() {
  const all = useAll(); const moves = useMoves(all.data);
  const checks = useMemo(() => (all.data ? runChecks(all.data, moves.data) : null), [all.data, moves.data]);
  const [open, setOpen] = useState<string | null>(null);
  if (!checks) return all.error ? <div className="notice">Sleeper data didn’t load, so the checks can’t run: {all.error.message}</div> : <Skeleton rows={6} h={50} />;
  const bad = checks.filter((c) => c.status === 'fail' || c.status === 'warn').length;
  return (
    <section className="dc">
      <SetupChecks />
      <p className="purpose">{bad ? `${bad} of ${checks.length} checks found something to look at.` : `All ${checks.length} checks pass.`} Seasons {all.data!.seasons.map((s) => s.season).reverse().join(', ')}{moves.loading ? ' (moves still loading)' : ''}. Nothing here changes any data.</p>
      {checks.map((c) => (
        <article key={c.key} className={`card pad dc-check ${c.status}`}>
          <div className="dc-top"><b>{c.title}</b><span className={`dc-st ${c.status}`}>{WORD[c.status]}</span></div>
          <div className="small">{c.summary}</div>
          <details className="small" open={open === c.key} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open ? c.key : open === c.key ? null : open)}>
            <summary>{c.rows.length ? `Show ${c.rows.length} item${c.rows.length === 1 ? '' : 's'}` : 'What this checks'}</summary>
            <p className="muted">{c.what}</p>
            {c.rows.length > 0 && <ul className="dc-rows">{c.rows.slice(0, 200).map((r, i) => <li key={i}><b>{r.label}</b> {r.detail}{r.to && <> <Link to={r.to}>Open ›</Link></>}</li>)}</ul>}
            {c.rows.length > 200 && <p className="muted">Showing the first 200.</p>}
          </details>
        </article>
      ))}
    </section>
  );
}

/** League setup at a glance: the database updates, this week's lock, the alert sender. */
function SetupChecks() {
  const { current, nfl, sleeperWeek } = useLeague();
  const season = current.data?.season, week = nfl.data?.week;
  const [rows, setRows] = useState<{ k: string; ok: CheckStatus; title: string; text: string }[] | null>(null);
  useEffect(() => {
    if (!backendReady || !season) return;
    let alive = true;
    (async () => {
      const out: { k: string; ok: CheckStatus; title: string; text: string }[] = [];
      // the site moves to the next week once every NFL game of the week is final, before Sleeper does
      if (week && sleeperWeek && week !== sleeperWeek) out.push({ k: 'week', ok: 'info', title: 'Current week', text: `Week ${week} on the site. Sleeper still says Week ${sleeperWeek}, but every Week ${sleeperWeek} NFL game is final, so the site moved on; Sleeper catches up on its own.` });
      const sb = await db().catch(() => null);
      if (sb) for (const t of SAVED) { const got = await sb.from(t[0]).select(t[1]).order(t[1], { ascending: false }).limit(1), at = (got.data as unknown as Record<string, string>[] | null)?.[0]?.[t[1]]; out.push(savedCheck(t, got, at && new Date(at.length > 10 ? at : `${at}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'America/Detroit' }))); }
      const locks = await api.pickLocks(season).catch(() => null);
      // update 9 adds one column; asking for it is the check (the trade block itself came with update 8)
      const k9 = sb && locks ? await sb.from('trade_block').select('keeping').limit(1) : null;
      if (k9) out.push(k9.error ? { k: 'u9', ok: 'fail', title: 'Database update 9', text: 'Not run yet. The “won’t trade” list on the trade block needs it: paste supabase/UPDATE-9-UNTRADEABLES.sql into Supabase → SQL Editor and run it. Until then the block itself still saves.' } : { k: 'u9', ok: 'ok', title: 'Database update 9', text: 'Installed: each team’s “won’t trade” list saves with its trade block.' });
      if (!locks) out.push({ k: 'u8', ok: 'fail', title: 'Database update 8', text: 'Not run yet. Weekly picks, award winners, trivia scores and phone alerts need it: paste supabase/UPDATE-8-AWARDS-PICKS-ALERTS.sql into Supabase → SQL Editor and run it.' });
      else {
        out.push({ k: 'u8', ok: 'ok', title: 'Database update 8', text: 'Installed: weekly picks, award winners, trivia scores and phone alerts are ready.' });
        const l = week ? locks.find((x) => x.week === week) : undefined;
        out.push(l ? { k: 'lock', ok: 'ok', title: `Week ${week} picks lock`, text: `${Date.parse(l.lock_at) <= Date.now() ? 'Locked' : 'Locks'} ${lockLabel(l.lock_at)} (${l.source === 'espn' ? 'from the NFL schedule' : 'set by an official'}).` }
          : { k: 'lock', ok: 'info', title: `Week ${week ?? ''} picks lock`, text: 'Not set yet. It fills in from the NFL schedule a few times a day during the season, or set it on the Weekly picks tab.' });
        const ov = await api.pushOverview().catch(() => null);
        out.push(!ov ? { k: 'push', ok: 'warn', title: 'Phone alerts', text: 'Couldn’t read the alert setup.' }
          : ov.sender_url ? { k: 'push', ok: 'ok', title: 'Phone alerts', text: `Sender connected; ${ov.devices} device${ov.devices === 1 ? '' : 's'} from ${ov.owners} owner${ov.owners === 1 ? '' : 's'} signed up${ov.waiting ? `, ${ov.waiting} waiting to send` : ''}.` }
          : { k: 'push', ok: 'info', title: 'Phone alerts', text: 'Not set up yet (optional). The Phone alerts tab walks through it.' });
      }
      if (alive) setRows(out);
    })();
    return () => { alive = false; };
  }, [season, week, sleeperWeek]);
  if (!rows) return null;
  return (
    <article className="card pad dc-check dc-setup">
      <div className="dc-top"><b>League setup</b></div>
      <ul className="dc-rows">{rows.map((r) => <li key={r.k}><span className={`dc-st ${r.ok}`}>{WORD[r.ok]}</span> <b>{r.title}</b> {r.text}</li>)}</ul>
    </article>
  );
}
