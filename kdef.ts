// Kickers and defenses (league member's call, Dec 2026): any one you start is all but guaranteed points, so a kicker
// or defense never leads a list about which single player mattered most. They are left out of Free Agent Acquisition
// and go to the bottom of every impact list, whatever their number. A Sleeper defense's id is its team code, so it is
// recognised even when no position is on hand.
export const isKDef = (pid: string, pos?: string | null) => pos === 'K' || pos === 'DEF' || /^[A-Z]{2,3}$/.test(pid);
/** Put in front of any other ordering: skill players first, kickers and defenses after them. */
export const kdefLast = <T,>(pidOf: (x: T) => string, posOf: (pid: string) => string | null | undefined) => (a: T, b: T) => Number(isKDef(pidOf(a), posOf(pidOf(a)))) - Number(isKDef(pidOf(b), posOf(pidOf(b))));
