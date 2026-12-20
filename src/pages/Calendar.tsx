import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { allEvents, type Resolved } from '../lib/calendar';
import { EventRow } from '../components/ui';
import { useNow } from '../lib/hooks';
import { fmtDate, ymdET } from '../lib/time';

export default function Calendar() {
  const now = useNow(60000);
  const [view, setView] = useState<'list' | 'month'>('list');
  const evs = useMemo(() => allEvents(), []);
  const upcomingIdx = evs.findIndex((e) => e.at && e.at.getTime() + (e.exact ? 0 : 4 * 86400000) > now.getTime());
  const [sp] = useSearchParams();
  const focus = sp.get('event');
  useEffect(() => {
    if (!focus || view !== 'list') return;
    const el = document.getElementById(`ev-${focus}`);
    if (el) { el.scrollIntoView({ block: 'center' }); el.classList.add('ev-focus'); }
  }, [focus, view]);
  return (
    <>
      <div className="pagehead">
        <div><div className="eyebrow">All times Eastern (Detroit)</div><h1>Calendar</h1></div>
        <div className="chips" role="tablist" aria-label="View">
          <button role="tab" aria-selected={view === 'list'} className={`chip ${view === 'list' ? 'on' : ''}`} onClick={() => setView('list')}>List</button>
          <button role="tab" aria-selected={view === 'month'} className={`chip ${view === 'month' ? 'on' : ''}`} onClick={() => setView('month')}>Month</button>
        </div>
      </div>
      <p className="muted" style={{ fontSize: 13, marginTop: 0 }}>
        <span className="tag conf">confirmed</span> fixed date and time · <span className="tag tent">tentative</span> the rulebook marks it provisional · <span className="tag approx">approx.</span> tied to the NFL schedule; no exact kickoff is implied.
      </p>
      {view === 'list' ? <ListView evs={evs} firstUpcoming={upcomingIdx} /> : <MonthView evs={evs} now={now} />}
    </>
  );
}

function ListView({ evs, firstUpcoming }: { evs: Resolved[]; firstUpcoming: number }) {
  const seasons = [...new Set(evs.map((e) => e.season))];
  return (
    <>
      {seasons.map((s) => (
        <section key={s}>
          <div className="sechead"><h2>{s === '2026' ? '2026 season & offseason' : `${s}–${String(Number(s) + 1).slice(2)} (rulebook calendar)`}</h2></div>
          <div className="card pad">
            {evs.map((e, i) => e.season === s && (
              <div key={e.id} style={i < firstUpcoming && e.at ? { opacity: 0.5 } : undefined}>
                {i === firstUpcoming && <div className="eyebrow" style={{ color: 'var(--s5)', marginTop: 6 }}>▼ Next up</div>}
                <EventRow e={e} />
              </div>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}

function MonthView({ evs, now }: { evs: Resolved[]; now: Date }) {
  const [ym, setYm] = useState(() => ymdET(now).slice(0, 7));
  const [y, m] = ym.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lead = first.getUTCDay();
  const byDay = new Map<number, Resolved[]>();
  for (const e of evs) if (e.at) { const d = ymdET(e.at); if (d.startsWith(ym)) { const n = +d.slice(8); byDay.set(n, [...(byDay.get(n) ?? []), e]); } }
  const shift = (k: number) => { const d = new Date(Date.UTC(y, m - 1 + k, 1)); setYm(d.toISOString().slice(0, 7)); };
  const today = ymdET(now);
  const cells = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => i + 1)];
  const undated = evs.filter((e) => !e.at);
  return (
    <section>
      <div className="sechead">
        <button className="chip" onClick={() => shift(-1)} aria-label="Previous month">‹</button>
        <h2 aria-live="polite">{fmtDate(new Date(Date.UTC(y, m - 1, 15)), { month: 'long', year: 'numeric' })}</h2>
        <button className="chip" onClick={() => shift(1)} aria-label="Next month">›</button>
      </div>
      <div className="card" style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', overflow: 'hidden' }} role="grid">
        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => <div key={i} className="mono" style={{ background: 'var(--navy)', color: 'var(--ivory)', textAlign: 'center', fontSize: 11, padding: 4 }}>{d}</div>)}
        {cells.map((d, i) => {
          const list = d ? byDay.get(d) ?? [] : [];
          const isToday = d && `${ym}-${String(d).padStart(2, '0')}` === today;
          return (
            <div key={i} role="gridcell" style={{ minHeight: 64, borderTop: '1px solid var(--line-2)', borderLeft: i % 7 ? '1px solid var(--line-2)' : 0, padding: 4, background: isToday ? 'var(--tent-bg)' : undefined }}>
              {d && <div className="mono" style={{ fontSize: 11, color: isToday ? 'var(--s5)' : 'var(--muted)' }}>{d}</div>}
              {list.map((e) => <div key={e.id} title={`${e.title} · ${e.whenLabel}`} style={{ fontSize: 11, lineHeight: 1.2, marginTop: 2, padding: '2px 3px', borderRadius: 3, background: e.certainty === 'approximate' ? 'var(--info-bg)' : e.certainty === 'tentative' ? 'var(--tent-bg)' : 'var(--ok-bg)' }}>{e.certainty === 'approximate' ? '≈ ' : ''}{e.title}</div>)}
            </div>
          );
        })}
      </div>
      {undated.length > 0 && (
        <>
          <div className="sechead"><h3>Not yet on a date</h3></div>
          <div className="card pad">{undated.map((e) => <EventRow key={e.id} e={e} />)}</div>
        </>
      )}
    </section>
  );
}
