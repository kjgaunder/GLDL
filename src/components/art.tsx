// Section icons, trophies and award badges from Phosphor Icons (MIT license, phosphoricons.com).
// Everything visual lives here, so any piece can be swapped for custom art later.
import { ArrowsLeftRight, ChartBar, ClockCounterClockwise, Crown, Fire, Football, Lightning, ListBullets, ShieldCheck, Star, TShirt, Trophy as PhTrophy, type Icon } from '@phosphor-icons/react';

export function Trophy({ size = 36 }: { size?: number }) {
  return <PhTrophy size={size} weight="fill" color="var(--gold, #d49b00)" className="art-trophy" aria-hidden="true" />;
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
