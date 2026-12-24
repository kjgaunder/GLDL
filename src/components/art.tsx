// Section icons, trophies and award badges from Phosphor Icons (MIT license, phosphoricons.com).
// Everything visual lives here, so any piece can be swapped for custom art later.
import { AWARD_ART, DIVISION_ART, LOTTERY_ART, SECTION_ART, TEAM_MARKS } from '../data/artKit';
import { ArrowsLeftRight, ChartBar, ClockCounterClockwise, Crown, Fire, Football, Lightning, ListBullets, ShieldCheck, Star, TShirt, type Icon } from './icons';

/** The league's own artwork (Kyle's graphics kit, Dec 24, 2026): data/artKit.ts holds the small drawings, public/art the big ones. */
const uri = new Map<string, string>(), dataUri = (svg: string) => { let u = uri.get(svg); if (!u) uri.set(svg, (u = `data:image/svg+xml,${encodeURIComponent(svg)}`)); return u; };
const base = import.meta.env.BASE_URL;
/** One of the kit's drawings as a picture. Decorative: the name it goes with is always written beside it. */
function Kit({ svg, size, cls }: { svg: string | undefined; size: number; cls: string }) {
  return svg ? <img className={`kit-art ${cls}`} src={dataUri(svg)} width={size} height={size} alt="" loading="lazy" decoding="async" /> : null;
}
/** The site's award names and the kit's files. Best Trade has a drawing too, for when the league adds that award. */
const AWARD_SLUG: Record<string, string> = { MVP: 'mvp', 'Playoff MVP': 'playoff-mvp', 'Manager of the Year': 'manager-of-the-year', 'Most Improved Team': 'most-improved', 'Unluckiest Team': 'unluckiest', 'Trade Maker': 'trade-maker', 'Free Agent Acquisition': 'free-agent-acquisition', 'Rookie of the Year': 'rookie-of-the-year', 'Best Trade': 'best-trade', Punishment: 'punishment', 'Toilet Bowl': 'toilet-bowl' };
export const awardSlug = (name: string) => AWARD_SLUG[name] ?? name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
export const hasAwardArt = (name: string) => awardSlug(name) in AWARD_ART;
/** The badge for an award, by the name the site shows ("Playoff MVP") or the kit's slug. Nothing if the kit has none. */
export function AwardIcon({ name, size = 36 }: { name: string; size?: number }) { return <AwardArt slug={awardSlug(name)} size={size} />; }
export function AwardArt({ slug, size = 36 }: { slug: string; size?: number }) { return <Kit svg={AWARD_ART[slug]} size={size} cls="award" />; }
/** The division's shield: 1 and 2 for numbered divisions, A and B for lettered ones. */
export function DivisionArt({ name, size = 30 }: { name: string | number; size?: number }) { return <Kit svg={DIVISION_ART[String(name).replace(/^division\s*/i, '').trim().toUpperCase()]} size={size} cls="division" />; }
export function SectionArt({ section, size = 40 }: { section: string; size?: number }) { return <Kit svg={SECTION_ART[section]} size={size} cls="section" />; }
/** A lottery ball. 1 to 10 have their own; any other number is written over the blank one; no number is the blank one. */
export function LotteryBall({ n, size = 56 }: { n?: number | null; size?: number }) {
  const own = n != null ? LOTTERY_ART[String(n)] : undefined;
  if (own || n == null) return <Kit svg={own ?? LOTTERY_ART.blank} size={size} cls="ball" />;
  return <span className="kit-ball" style={{ width: size, height: size, fontSize: Math.round(size * 0.38) }}><Kit svg={LOTTERY_ART.blank} size={size} cls="ball" /><b>{n}</b></span>;
}
/** A team's two-letter mark, for the ten current teams. The first letter takes the ink colour of wherever it sits,
 *  so one drawing works on every wall; the second is the team's own colour. null for anyone else (the caller shows initials). */
export function TeamMarkArt({ people }: { people: readonly string[] }) {
  const m = TEAM_MARKS[people.join('+')] ?? TEAM_MARKS[[...people].sort().join('+')];
  if (!m) return null;
  return <svg viewBox={m.vb} aria-hidden="true" focusable="false"><g transform={m.g} fillRule="evenodd"><path fill="currentColor" d={m.a} /><path fill={m.accent} transform={m.bt} d={m.b} /></g></svg>;
}
/** The team's own colour from the kit (the second letter of its mark), or undefined for a team without a mark. */
export function teamAccent(people: readonly string[]): string | undefined {
  const exact = TEAM_MARKS[people.join('+')] ?? TEAM_MARKS[[...people].sort().join('+')];
  if (exact) return exact.accent;
  // one manager of a joint team (rivalry pages go by person) wears that team's colour
  if (people.length === 1) for (const k in TEAM_MARKS) if (k.split('+').includes(people[0])) return TEAM_MARKS[k].accent;
  return undefined;
}
export const hasTeamMark = (people: readonly string[]) => !!(TEAM_MARKS[people.join('+')] ?? TEAM_MARKS[[...people].sort().join('+')]);

/** The championship trophy. Big, it is the colour picture; small (in a list, beside a name), its outline in gold. */
export function Trophy({ size = 36 }: { size?: number }) {
  if (size >= 60) return <img className="art-trophy big" src={`${base}art/trophy.png`} width={Math.round(size * 2 / 3)} height={size} alt="" decoding="async" />;
  return <span className="art-trophy" style={{ width: Math.round(size * 2 / 3), height: size, ['--mask' as string]: `url(${base}art/trophy-mask.png)` }} aria-hidden="true" />;
}

const BADGES: Record<'star' | 'bolt' | 'flame' | 'shield' | 'crown', [Icon, string]> = {
  crown: [Crown, 'var(--gold, #d49b00)'], star: [Star, 'var(--blue-2)'], bolt: [Lightning, 'var(--orange, #f36032)'], flame: [Fire, '#d9472b'], shield: [ShieldCheck, '#2f8f5b'],
};
/** Small round badges for awards. */
export function Badge({ kind, size = 30 }: { kind: keyof typeof BADGES; size?: number }) {
  const [I, bg] = BADGES[kind];
  return <span className="art-badge" style={{ width: size, height: size, background: bg }} aria-hidden="true"><I size={Math.round(size * 0.58)} weight="fill" color="#fff" /></span>;
}

const ICONS: Record<string, Icon> = { league: ShieldCheck, scores: Football, insights: ChartBar, players: TShirt, trades: ArrowsLeftRight, history: ClockCounterClockwise, more: ListBullets };

/** The small header at the top of each section. */
export function HubArt({ hub, title }: { hub: string; title: string }) {
  const I = ICONS[hub] ?? ListBullets;
  return (
    <div className="hub-art" aria-hidden="true">
      <span className="hub-art-icon"><I size={20} weight="duotone" /></span>
      <span className="hub-art-title">{title}</span>
    </div>
  );
}
