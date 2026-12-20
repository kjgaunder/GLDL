import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { allEvents, type Resolved } from '../lib/calendar';
import { EventRow, RuleLinks } from '../components/ui';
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
      {view === 'list' ? <ListView evs={evs} firstUpcoming={upcomingIdx} /> : <MonthView evs={evs} now={now} />}
    </>
  );
}

const KIND: Record<string, [string, string]> = { game: ['Games', 'var(--blue-2, #007eae)'], deadline: ['Deadlines', 'var(--orange, #f36032)'], lottery: ['Lottery', 'var(--gold, #d49b00)'], draft: ['Draft', '#1f8a57'], meeting: ['Meeting', '#8a5cc2'], other: ['Other', '#6b7280'] };
const kindOf = (e: Resolved) => (e.focus && KIND[e.focus] ? e.focus : 'other');

function ListView({ evs, firstUpcoming }: { evs: Resolved[]; firstUpcoming: number }) {
  const [past, setPast] = useState(false);
  const shown = evs.filter((e, i) => past || i >= firstUpcoming || !e.at);
  const months = new Map<string, Resolved[]>();
  for (const e of shown) { const k = e.at ? e.at.toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'America/Detroit' }) : 'Date not set yet'; months.set(k, [...(months.get(k) ?? []), e]); }
  const used = [...new Set(evs.map(kindOf))];
  return (
    <>
      <div className="cal-legend">{used.map((k) => <span key={k}><i style={{ background: KIND[k][1] }} />{KIND[k][0]}</span>)}</div>
      {firstUpcoming > 0 && <button className="linkbtn small" onClick={() => setPast(!past)}>{past ? 'Hide past events' : `Show ${firstUpcoming} past events`}</button>}
      {[...months].map(([m, list]) => (
        <section key={m}>
          <div className="sechead"><h2>{m}</h2></div>
          <div className="cal-list">
            {list.map((e) => {
              const k = kindOf(e); const isNext = evs.indexOf(e) === firstUpcoming; const isPast = evs.indexOf(e) < firstUpcoming && !!e.at;
              return (
                <div key={e.id} id={`ev-${e.id}`} className={`cal-row card ${isNext ? 'next' : ''} ${isPast ? 'past' : ''}`} style={{ borderLeftColor: KIND[k][1] }}>
                  <div className="cal-date">{e.at ? <><b>{e.at.toLocaleDateString('en-US', { day: 'numeric', timeZone: 'America/Detroit' })}</b><span>{e.at.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'America/Detroit' })}</span></> : <b>—</b>}</div>
                  <div className="cal-main">
                    <div className="cal-title">{isNext && <span className="tag live">NEXT</span>} {e.title}</div>
                    <div className="cal-when">{e.whenLabel}{e.certainty !== 'confirmed' && <span className="muted"> · {e.certainty === 'tentative' ? 'tentative' : 'approximate'}</span>}</div>
                    {e.note && <div className="muted small">{e.note}</div>}
                  </div>
                  {e.rule && <RuleLinks text={e.rule} book={e.book} />}
                </div>
              );
            })}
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
  const [pick, setPick] = useState<number | null>(null);
  const used = [...new Set(evs.filter((e) => e.at && ymdET(e.at).startsWith(ym)).map(kindOf))];
  const sel = pick ? byDay.get(pick) ?? [] : [];
  return (
    <section>
      <div className="cal-mhead">
        <button className="chip" onClick={() => { shift(-1); setPick(null); }} aria-label="Previous month">‹</button>
        <h2 aria-live="polite">{fmtDate(new Date(Date.UTC(y, m - 1, 15)), { month: 'long', year: 'numeric' })}</h2>
        <button className="chip" onClick={() => { shift(1); setPick(null); }} aria-label="Next month">›</button>
        <button className="chip" onClick={() => { setYm(ymdET(now).slice(0, 7)); setPick(null); }}>Today</button>
      </div>
      {used.length > 0 && <div className="cal-legend">{used.map((k) => <span key={k}><i style={{ background: KIND[k][1] }} />{KIND[k][0]}</span>)}</div>}
      <div className="cal-grid card" role="grid">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => <div key={d} className="cal-dow">{d}</div>)}
        {cells.map((d, i) => {
          const list = d ? byDay.get(d) ?? [] : [];
          const isToday = d && `${ym}-${String(d).padStart(2, '0')}` === today;
          return (
            <button key={i} role="gridcell" disabled={!d} className={`cal-day ${isToday ? 'today' : ''} ${list.length ? 'has' : ''} ${d && pick === d ? 'sel' : ''}`} onClick={() => d && list.length && setPick(pick === d ? null : d)}>
              {d && <span className="cal-n">{d}</span>}
              <span className="cal-chips">{list.map((e) => <span key={e.id} className="cal-chip" style={{ background: KIND[kindOf(e)][1] }} title={`${e.title} · ${e.whenLabel}`}><span className="cal-chip-t">{e.title}</span></span>)}</span>
            </button>
          );
        })}
      </div>
      {pick && sel.length > 0 && <div className="cal-list" style={{ marginTop: 10 }}>{sel.map((e) => (
        <div key={e.id} className="cal-row card" style={{ borderLeftColor: KIND[kindOf(e)][1] }}>
          <div className="cal-date"><b>{pick}</b></div>
          <div className="cal-main"><div className="cal-title">{e.title}</div><div className="cal-when">{e.whenLabel}{e.certainty !== 'confirmed' && <span className="muted"> · {e.certainty === 'tentative' ? 'tentative' : 'approximate'}</span>}</div>{e.note && <div className="muted small">{e.note}</div>}</div>
          {e.rule && <RuleLinks text={e.rule} book={e.book} />}
        </div>))}</div>}
      {undated.length > 0 && (
        <>
          <div className="sechead"><h3>Not yet on a date</h3></div>
          <div className="card pad">{undated.map((e) => <EventRow key={e.id} e={e} />)}</div>
        </>
      )}
    </section>
  );
}
