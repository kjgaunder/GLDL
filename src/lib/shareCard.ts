// A score or a trade as a picture to text to someone (4.4), drawn on the league's own frame (public/art/share-frame.png,
// 1200 × 630, from Kyle's graphics kit). This file only decides what goes where; components/ShareCard.tsx draws it.
// The frame's shield (top) and league name (bottom) stay clear: everything here sits inside x 100 to 1100, y 150 to 500.
export const CARD = { w: 1200, h: 630, x0: 100, x1: 1100, y0: 150, y1: 500 };
export const INK = { light: '#f1f7ff', dim: '#9fb4cc', gold: '#fcc42a', blue: '#3cbaff', orange: '#ff773d' };
export interface CardText { text: string; x: number; /** baseline */ y: number; size: number; weight: 600 | 800 | 900; color: string; align: 'left' | 'center' | 'right'; /** the text is shrunk to fit this width */ max: number }

const t = (text: string, x: number, y: number, size: number, weight: CardText['weight'], color: string, max: number, align: CardText['align'] = 'center'): CardText => ({ text, x, y, size, weight, color, align, max });

/** A final score: who played, what they scored, and what the game was. The winner's score is gold. */
export function scoreCard(i: { title: string; a: { name: string; score: string; won: boolean }; b: { name: string; score: string; won: boolean }; note?: string }): CardText[] {
  const L = 350, R = 850, colW = 420;
  return [
    t(i.title, 600, 190, 30, 600, INK.dim, 900),
    t(i.a.name, L, 262, 46, 800, INK.light, colW), t(i.b.name, R, 262, 46, 800, INK.light, colW),
    t(i.a.score, L, 405, 132, 900, i.a.won ? INK.gold : INK.light, colW), t(i.b.score, R, 405, 132, 900, i.b.won ? INK.gold : INK.light, colW),
    t('–', 600, 388, 80, 800, INK.dim, 60),
    ...(i.note ? [t(i.note, 600, 478, 30, 600, INK.light, 900)] : []),
  ];
}

export const TRADE_MAX_LINES = 6;
/** A trade: what each team got, a column a team (up to four; more teams than that are listed two to a row). */
export function tradeCard(i: { title: string; sides: { name: string; got: string[] }[] }): CardText[] {
  const out: CardText[] = [t(i.title, 600, 190, 30, 600, INK.dim, 900)], n = Math.min(4, i.sides.length), colW = (CARD.x1 - CARD.x0) / Math.max(1, n), accents = [INK.blue, INK.orange, INK.gold, INK.light];
  const lines = i.sides.length > 4 ? 2 : TRADE_MAX_LINES, size = n >= 4 ? 22 : n === 3 ? 25 : 28, step = Math.round(size * 1.32);
  i.sides.slice(0, 8).forEach((s, k) => {
    const col = k % n, row = Math.floor(k / n), x = CARD.x0 + colW * col + 12, top = 240 + row * 132, w = colW - 24;
    out.push(t(`${s.name} got`, x, top, n >= 4 ? 28 : 34, 800, accents[k % accents.length], w, 'left'));
    const got = s.got.length ? s.got : ['Nothing'], show = got.length > lines ? got.slice(0, lines - 1) : got;
    show.forEach((g, j) => out.push(t(g, x, top + 14 + step * (j + 1), size, 600, INK.light, w, 'left')));
    if (got.length > show.length) out.push(t(`and ${got.length - show.length} more`, x, top + 14 + step * (show.length + 1), size, 600, INK.dim, w, 'left'));
  });
  return out;
}
/** Nothing may leave the clear part of the frame. */
export const inFrame = (l: CardText[]) => l.every((x) => x.y <= CARD.y1 && x.y - x.size * 0.8 >= CARD.y0 - 2 && (x.align === 'left' ? x.x >= CARD.x0 && x.x + x.max <= CARD.x1 + 1 : x.align === 'center' ? x.x - x.max / 2 >= CARD.x0 - 1 && x.x + x.max / 2 <= CARD.x1 + 1 : x.x - x.max >= CARD.x0 && x.x <= CARD.x1));
