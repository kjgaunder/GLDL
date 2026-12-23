// My Team: straight to your own team page, or, the first time, one question asked once for the whole site.
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useLeague } from '../lib/context';
import { useMyTeam } from '../lib/myTeam';
import { useAuth } from '../lib/auth';
import { teamPeopleLabel } from '../lib/model';
import { Skeleton, TeamBadge } from '../components/kit';

export default function MyTeam() {
  const { to, setMe, team } = useMyTeam(), { member } = useAuth(), cur = useLeague().current.data, [sp] = useSearchParams(), go = useNavigate(), changing = sp.get('change') === '1' && !member?.person_id;
  // /my?tab=roster opens that tab of your team page
  if (to && !changing) { const rest = new URLSearchParams(sp); rest.delete('change'); const q = rest.toString(); return <Navigate to={q ? `${to}?${q}` : to} replace />; }
  if (!cur) return <Skeleton rows={6} />;
  return (
    <>
      <div className="pagehead"><div><h1>{changing ? 'Change your team' : 'Which team is yours?'}</h1><p className="muted">The site opens to it, picks it out in every table and chart, and starts every tool with it. Just following along? Pick a favorite.</p></div></div>
      <div className="myt">{[...cur.teams].sort((a, b) => teamPeopleLabel(a.people).localeCompare(teamPeopleLabel(b.people))).map((t) => <button key={t.rosterId} type="button" className={team === t ? 'on' : ''} onClick={() => { setMe(t.people[0]); go(`/team/${cur.season}/${t.rosterId}`); }}><TeamBadge people={t.people} size="lg" /><span><b>{teamPeopleLabel(t.people)}</b><small>{t.teamName}</small></span></button>)}</div>
      {team && <p style={{ marginTop: 14 }}><button type="button" className="btn ghost" onClick={() => { setMe(null); go('/'); }}>Forget my team on this device</button></p>}
    </>
  );
}
