// Every GLDL owner is a man (league note, Dec 2026); a team that two people run together is "they".
export const joint = (people: readonly string[]) => people.length > 1;
export const he = (p: readonly string[]) => (joint(p) ? 'they' : 'he');
export const him = (p: readonly string[]) => (joint(p) ? 'them' : 'him');
export const his = (p: readonly string[]) => (joint(p) ? 'their' : 'his');
/** The verb that goes with the owner's name: verb(people, 'has', 'have'). */
export const verb = (p: readonly string[], one: string, two: string) => (joint(p) ? two : one);
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Words for a player; a team defense ("PIT") is "it". */
export const isDefId = (pid: string) => /^[A-Z]{2,3}$/.test(pid);
const PLAYER = { he: 'he', him: 'him', his: 'his', self: 'himself', He: 'He', His: 'His', hasnt: 'He hasn’t', hes: 'he’s' }, DEFENSE: typeof PLAYER = { he: 'it', him: 'it', his: 'its', self: 'itself', He: 'It', His: 'Its', hasnt: 'This defense hasn’t', hes: 'it’s' };
export const pw = (pid: string) => (isDefId(pid) ? DEFENSE : PLAYER);
