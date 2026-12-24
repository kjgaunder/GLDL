// Compare two teams or two managers (audit, Dec 2026): pick the two sides and land on the page that does that
// comparison in full: teams within a season, managers across every season. Since the fourth round of combining it
// sits on the Compare page under the player comparison, which took over its players option.
import { formerOk } from '../lib/former';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAll } from './exploreData';
import { PEOPLE } from '../data/league';
import { teamPeopleLabel } from '../lib/model';
import { useMyPerson } from '../lib/gameday';

type Kind = 'teams' | 'managers';

export default function CompareHub() {
  const all = useAll();
  const [me] = useMyPerson();
  const [kind, setKind] = useState<Kind>('teams');
  const seasons = all.data?.seasons ?? [];
  const [season, setSeason] = useState('');
  const sd = seasons.find((s) => s.season === (season || seasons[0]?.season));
  const mine = sd?.teams.find((t) => me && t.people.includes(me as never));
  const [a, setA] = useState<string>(''); const [b, setB] = useState<string>('');
  const teamA = a || String(mine?.rosterId ?? sd?.teams[0]?.rosterId ?? '');
  const manA = a || (me ?? PEOPLE[0].id);
  const go = kind === 'teams' ? (sd && teamA && b && b !== teamA ? `/team/${sd.season}/${teamA}?tab=compare&vs=${b}` : null)
    : b && b !== manA ? `/explore/h2h?a=${manA}&b=${b}` : null;
  return (
    <>
      <div className="pagehead"><div><div className="eyebrow">League</div><h1>Compare</h1></div></div>
      <p className="purpose">Pick two teams to compare within a season (record, scoring, rosters, picks, season reports), or two managers to compare across every season (head-to-head and careers).</p>
      <div className="chips" role="tablist" aria-label="What to compare">{([['teams', 'Two teams'], ['managers', 'Two managers']] as const).map(([k, l]) => <button key={k} role="tab" aria-selected={kind === k} className={`chip ${kind === k ? 'on' : ''}`} onClick={() => { setKind(k); setA(''); setB(''); }}>{l}</button>)}</div>
      <div className="card pad cmp-pick">
        {kind === 'teams' && <>
          <label>Season <select data-no-viewbar value={sd?.season ?? ''} onChange={(e) => { setSeason(e.target.value); setA(''); setB(''); }}>{seasons.map((s) => <option key={s.season}>{s.season}</option>)}</select></label>
          <label>Team <select data-no-viewbar value={teamA} onChange={(e) => setA(e.target.value)}>{sd?.teams.map((t) => <option key={t.rosterId} value={t.rosterId}>{teamPeopleLabel(t.people)}</option>)}</select></label>
          <label>Against <select data-no-viewbar value={b} onChange={(e) => setB(e.target.value)}><option value="">Pick a team…</option>{sd?.teams.filter((t) => String(t.rosterId) !== teamA).map((t) => <option key={t.rosterId} value={t.rosterId}>{teamPeopleLabel(t.people)}</option>)}</select></label>
        </>}
        {kind === 'managers' && <>
          <label>Manager <select data-no-viewbar value={manA} onChange={(e) => setA(e.target.value)}>{PEOPLE.filter((p) => formerOk(p, manA)).map((p) => <option key={p.id} value={p.id}>{p.name}{p.former ? ' (former)' : ''}</option>)}</select></label>
          <label>Against <select data-no-viewbar value={b} onChange={(e) => setB(e.target.value)}><option value="">Pick a manager…</option>{PEOPLE.filter((p) => p.id !== manA && formerOk(p, b)).map((p) => <option key={p.id} value={p.id}>{p.name}{p.former ? ' (former)' : ''}</option>)}</select></label>
        </>}
        {go ? <Link className="btn" to={go}>Compare ›</Link> : <span className="small muted">Pick the second side.</span>}
      </div>
    </>
  );
}
