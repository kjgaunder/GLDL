// The viewer's own team: asked for once, remembered on this device, used by the menu, Home and every tool with a team picker.
import { useMyPerson } from './gameday';
import { useLeague } from './context';
import type { Team } from './model';

export function useMyTeam(): { me: ReturnType<typeof useMyPerson>[0]; setMe: ReturnType<typeof useMyPerson>[1]; team: Team | undefined; /** its page, or null when no team is chosen (or the season hasn't loaded) */ to: string | null } {
  const [me, setMe] = useMyPerson(), cur = useLeague().current.data, team = me ? cur?.teams.find((t) => t.people.includes(me as never)) : undefined;
  return { me, setMe, team, to: cur && team ? `/team/${cur.season}/${team.rosterId}` : null };
}
