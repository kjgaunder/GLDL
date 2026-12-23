import { Navigate, useLocation } from 'react-router-dom';
import { SHARED_KEYS } from './nav';

/** Old address → the merged page, keeping its filters, opening the right part. The hosted page's own filters get
 *  its prefix (as the page reads them there); season, manager and team stay shared. `alias` renames an old key
 *  first (Villains' manager was `p`; on the merged page it follows the shared manager). */
export function ToSection({ to, section, embed, alias }: { to: string; section: string; embed?: string; alias?: Record<string, string> }) {
  const { search } = useLocation();
  return <Navigate to={`${to}?${toSectionQuery(search, section, embed, alias)}`} replace />;
}

export function toSectionQuery(search: string, section: string, embed?: string, alias?: Record<string, string>): string {
  const q = new URLSearchParams(search);
  const out = new URLSearchParams();
  let part: string | null = null;
  for (const [k, v] of q) {
    if (k === 'tab') { part = v; continue; }
    const name = alias?.[k] ?? k;
    out.set(embed && !SHARED_KEYS.has(name) ? `${embed}-${name}` : name, v);
  }
  out.set('tab', embed && part ? `${embed}-${part}` : section);
  return out.toString();
}

/** Old address → a merged page that hosts the old page with its own tabs: filters keep their names (the hosted page
 *  reads them as before), the old page's tab moves to its own key (<embed>-tab), and the merged page opens on the
 *  right section. */
export function ToPart({ to, section, embed, prefix, noHash, alias, extra }: { to: string; section: string; embed: string; /** the hosted page names its filters "<embed>-<key>" there */ prefix?: boolean; /** drop the old address's #anchor */ noHash?: boolean; /** rename an old key first (the Spoiler report's manager was `team`; there it follows the shared manager) */ alias?: Record<string, string>; /** more keys to set: the host's own tab when the old page sits inside a tab of a tab (Keepers' past cuts in Draft Central) */ extra?: Record<string, string> }) {
  const { search, hash: h } = useLocation();
  const hash = noHash ? '' : h;
  const q = new URLSearchParams(search);
  const out = new URLSearchParams();
  for (const [k0, v] of q) {
    if (k0 === 'tab') { out.set(`${embed}-tab`, v); continue; }
    const k = alias?.[k0] ?? k0;
    out.set(prefix && !SHARED_KEYS.has(k) ? `${embed}-${k}` : k, v);
  }
  out.set('tab', section);
  for (const [k, v] of Object.entries(extra ?? {})) out.set(k, v);
  return <Navigate to={`${to}?${out.toString()}${hash}`} replace />;
}

/** Old address → a page that took the old page in as a section: filters kept, scrolled to the section's anchor. */
export function ToAnchor({ to, anchor }: { to: string; anchor?: string }) {
  const { search } = useLocation();
  return <Navigate to={`${to}${search}${anchor ? `#${anchor}` : ''}`} replace />;
}

/** Old address → one tab of a page whose tab holds several parts (named by ?part=), filters kept: Draft Central's
 *  History, the Hall of Fame's How titles are won. `part` and `embed` name an old page that hosted one part
 *  (/explore/picks); without them the old ?tab= names the part (an old combined page: /explore/drafts?tab=trail). */
export function ToTabPart({ to, tab, parts, part, embed, prefix }: { to: string; tab: string; parts: string[]; part?: string; embed?: string; prefix?: boolean }) {
  const { search, hash } = useLocation();
  const q = new URLSearchParams(search);
  const out = new URLSearchParams();
  let at = part;
  for (const [k, v] of q) {
    if (k === 'tab') { if (embed) out.set(`${embed}-tab`, v); else at = v; continue; }
    out.set(embed && prefix && !SHARED_KEYS.has(k) ? `${embed}-${k}` : k, v);
  }
  out.set('tab', tab);
  if (at && parts.includes(at)) out.set('part', at);
  return <Navigate to={`${to}?${out.toString()}${hash}`} replace />;
}

/** Old Draft history addresses → Draft Central's History tab, opened at the part. */
export function ToDraftHistory({ part, embed, prefix }: { part?: string; embed?: string; prefix?: boolean }) {
  return <ToTabPart to="/draft" tab="history" parts={['firsts', 'classes', 'trail', 'board']} part={part} embed={embed} prefix={prefix} />;
}

/** An old combined page's address → the page that took in all of its parts under the same names: the same parts and
 *  filters at a new address (How points were scored → Team analytics). */
export function ToSame({ to, def }: { to: string; def: string }) {
  const { search, hash } = useLocation();
  const q = new URLSearchParams(search);
  if (!q.get('tab')) q.set('tab', def);
  return <Navigate to={`${to}?${q.toString()}${hash}`} replace />;
}

/** The old Power rankings page (power, odds and luck) → the Teams page's parts of the same names. Its filters already
 *  had each part's prefix; a card that opened one tab of Schedule luck (luck-ranks) opens that tab there. */
export function ToStrength() {
  const { search, hash } = useLocation();
  const q = new URLSearchParams(search);
  const t = q.get('tab') ?? 'power';
  const [part, sub] = t.includes('-') ? [t.split('-')[0], t.split('-').slice(1).join('-')] : [t, null];
  q.set('tab', ['power', 'odds', 'luck'].includes(part) ? part : 'power');
  if (sub && ['power', 'odds', 'luck'].includes(part)) q.set(`${part}-tab`, sub);
  return <Navigate to={`/teams?${q.toString()}${hash}`} replace />;
}

/** The old Calendar address → its section on the League office page. A link to one date (?event=) lets the
 *  calendar bring that date into view itself. */
export function ToCalendar() {
  const { search } = useLocation();
  const q = new URLSearchParams(search);
  return <Navigate to={`/s/office${search}${q.get('event') ? '' : '#g-calendar'}`} replace />;
}

/** The old Votes address → the Annual meeting page: its votes part, or proposals for /vote#proposals. */
export function ToVotes() {
  const { hash } = useLocation();
  return hash === '#proposals' ? <ToPart to="/meeting" section="proposals" embed="prop" noHash /> : <ToPart to="/meeting" section="votes" embed="vote" />;
}
