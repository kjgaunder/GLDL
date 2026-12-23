// Links into the Trade center (Dec 22, 2026, fourth round of combining): the trade finder, the calculator and the
// trade block share one page, each part keeping its own filters under its own prefix (tf-, lab-, tb-), as the page's
// hosted parts read them. The shared keys (season, who, team) keep their names. The old addresses still redirect.
type Q = Record<string, string | number | null | undefined>;
const SHARED = new Set(['season', 'who', 'team']);

function part(tab: string, embed: string, q: Q = {}, hash = ''): string {
  const n = new URLSearchParams({ tab });
  for (const [k, v] of Object.entries(q)) if (v != null && v !== '') n.set(SHARED.has(k) ? k : `${embed}-${k}`, String(v));
  // commas, colons and tildes are safe in a query; leaving them readable keeps addresses like teams=7,3&m=player:12~7
  const qs = n.toString().replace(/%2C/gi, ',').replace(/%3A/gi, ':').replace(/%7E/gi, '~');
  return `/trade-center?${qs}${hash ? `#${hash}` : ''}`;
}

/** The trade calculator: teams=7,3 and m=player:123~7 (who gets each asset), or the older a/b/give/get. */
export const calcHref = (q?: Q) => part('calc', 'lab', q);
/** The trade finder: mode=need&pos=RB, want=player:123, and the shared team (whose roster the packages come from). */
export const finderHref = (q?: Q) => part('finder', 'tf', q);
/** The trade block and the Expendables, optionally at one team's block (block-<team id>) or the Expendables (spare). */
export const blockHref = (hash?: string) => part('block', 'tb', {}, hash);
/** A test deal between two teams in the calculator: `get` goes to me, `give` goes to them. */
export const calcLink = (me: number, them: number, get: string[], give: string[]) =>
  calcHref({ teams: `${me},${them}`, m: [...get.map((id) => `${id}~${me}`), ...give.map((id) => `${id}~${them}`)].join(',') });
