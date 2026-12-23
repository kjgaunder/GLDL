// Shareable cards (Dec 2026 refinement): a square image drawn on the device in GLDL's poster style, then shared with
// the phone's share sheet or saved as a PNG. No outside service sees anything.

export interface CardSide { name: string; sub: string; score?: string; win?: boolean; color: string; initials: string }
export interface CardSpec {
  kicker: string;                 // "2026 · Week 14 · Final"
  title: string;                  // the big line
  sides?: CardSide[];             // a matchup: two teams and their scores
  stats?: { value: string; label: string }[]; // a season: three or four big numbers
  form?: ('W' | 'L' | 'T')[];     // a season's results in order
  badges?: string[];              // trophy shelf labels
  note?: string;                  // one line under everything
  file: string;                   // the image's name, without .png
}

const NAVY = '#10243a', GOLD = '#ffbc43', CREAM = '#fffcf1', RED = '#e2463c', GREEN = '#1f8a4c', STRIPES = ['#2f6fb3', '#7fb4d4', '#ffbc43', '#f2653a', '#c8302b'];
const HEAD = (w: number, px: number) => `${w} ${px}px 'Big Shoulders Display', 'Arial Narrow', sans-serif`;
const BODY = (w: number, px: number) => `${w} ${px}px 'Public Sans', system-ui, sans-serif`;

/** Shrinks a line until it fits the width. */
function fit(ctx: CanvasRenderingContext2D, text: string, max: number, font: (px: number) => string, start: number, min = 18) {
  let px = start;
  ctx.font = font(px);
  while (px > min && ctx.measureText(text).width > max) { px -= 2; ctx.font = font(px); }
  return px;
}

export async function drawCard(spec: CardSpec, size = 1080): Promise<HTMLCanvasElement> {
  try { await Promise.all([document.fonts.load(HEAD(900, 80)), document.fonts.load(HEAD(800, 40)), document.fonts.load(BODY(600, 30)), document.fonts.load(BODY(400, 30))]); } catch { /* system fonts */ }
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d')!;
  const s = size / 1080, X = 72 * s, W = size - 2 * X;
  ctx.fillStyle = NAVY; ctx.fillRect(0, 0, size, size);
  // the masthead stripe
  STRIPES.forEach((col, i) => { ctx.fillStyle = col; ctx.fillRect((i * size) / 5, 0, size / 5 + 1, 14 * s); });
  ctx.textBaseline = 'alphabetic';
  // brand
  ctx.fillStyle = GOLD; ctx.font = HEAD(900, 46 * s); ctx.fillText('GLDL', X, 104 * s);
  ctx.fillStyle = CREAM; ctx.globalAlpha = .7; ctx.font = BODY(600, 22 * s); ctx.fillText('Great Lakes Dynasty League', X + 118 * s, 100 * s); ctx.globalAlpha = 1;
  // kicker and title
  ctx.fillStyle = GOLD; ctx.font = BODY(600, 28 * s); ctx.fillText(spec.kicker.toUpperCase(), X, 190 * s);
  ctx.fillStyle = CREAM;
  fit(ctx, spec.title, W, (px) => HEAD(900, px), 104 * s, 44 * s);
  ctx.fillText(spec.title, X, 292 * s);
  let y = 350 * s;
  // a matchup card alone: center the two teams in the space under the title
  if (spec.sides?.length && !spec.stats?.length && !spec.form?.length && !spec.badges?.length) {
    const used = spec.sides.length * 208 * s - 18 * s + (spec.note ? 60 * s : 0);
    y = Math.max(y, 330 * s + (size - 130 * s - 330 * s - used) / 2);
  }
  if (spec.sides?.length) {
    for (const side of spec.sides) {
      const h = 190 * s;
      ctx.fillStyle = side.win ? CREAM : 'rgba(255,252,241,.08)'; ctx.fillRect(X, y, W, h);
      ctx.fillStyle = side.color; ctx.fillRect(X + 24 * s, y + 35 * s, 120 * s, 120 * s);
      ctx.fillStyle = '#fff'; ctx.font = HEAD(900, 56 * s); ctx.textAlign = 'center'; ctx.fillText(side.initials, X + 84 * s, y + 115 * s); ctx.textAlign = 'left';
      const ink = side.win ? NAVY : CREAM;
      const scoreW = side.score ? (ctx.font = HEAD(900, 110 * s), ctx.measureText(side.score).width) : 0;
      ctx.fillStyle = ink;
      fit(ctx, side.name, W - 200 * s - scoreW - 30 * s, (px) => HEAD(800, px), 54 * s, 28 * s);
      ctx.fillText(side.name, X + 170 * s, y + 92 * s);
      ctx.globalAlpha = .75; ctx.font = BODY(600, 26 * s); ctx.fillText(side.sub, X + 170 * s, y + 136 * s); ctx.globalAlpha = 1;
      if (side.score) { ctx.font = HEAD(900, 110 * s); ctx.textAlign = 'right'; ctx.fillStyle = side.win ? NAVY : CREAM; ctx.fillText(side.score, X + W - 28 * s, y + 132 * s); ctx.textAlign = 'left'; }
      y += h + 18 * s;
    }
  }
  if (spec.stats?.length) {
    const n = spec.stats.length, gap = 14 * s, w = (W - gap * (n - 1)) / n, h = 170 * s;
    spec.stats.forEach((st, i) => {
      const x = X + i * (w + gap);
      ctx.fillStyle = i === 0 ? GOLD : 'rgba(255,252,241,.08)'; ctx.fillRect(x, y, w, h);
      ctx.fillStyle = i === 0 ? NAVY : CREAM;
      fit(ctx, st.value, w - 30 * s, (px) => HEAD(900, px), 92 * s, 36 * s);
      ctx.fillText(st.value, x + 18 * s, y + 100 * s);
      ctx.font = BODY(600, 22 * s); ctx.globalAlpha = .8; ctx.fillText(st.label, x + 18 * s, y + 142 * s); ctx.globalAlpha = 1;
    });
    y += h + 26 * s;
  }
  if (spec.form?.length) {
    const n = spec.form.length, gap = 6 * s, w = Math.min(60 * s, (W - gap * (n - 1)) / n);
    spec.form.forEach((r, i) => {
      const x = X + i * (w + gap);
      ctx.fillStyle = r === 'W' ? GREEN : r === 'L' ? RED : '#8a97a6'; ctx.fillRect(x, y, w, w * 1.15);
      ctx.fillStyle = '#fff'; ctx.font = HEAD(900, w * .62); ctx.textAlign = 'center'; ctx.fillText(r, x + w / 2, y + w * .8); ctx.textAlign = 'left';
    });
    y += w * 1.15 + 28 * s;
  }
  if (spec.badges?.length) {
    let x = X;
    ctx.font = HEAD(800, 30 * s);
    for (const b of spec.badges.slice(0, 6)) {
      const w = ctx.measureText(b).width + 36 * s;
      if (x + w > X + W) { x = X; y += 62 * s; }
      if (y > size - 170 * s) break;
      ctx.fillStyle = GOLD; ctx.fillRect(x, y, w, 50 * s);
      ctx.fillStyle = NAVY; ctx.fillText(b, x + 18 * s, y + 36 * s);
      x += w + 10 * s;
    }
    y += 70 * s;
  }
  if (spec.note) { ctx.fillStyle = CREAM; ctx.globalAlpha = .85; fit(ctx, spec.note, W, (px) => BODY(400, px), 30 * s, 20 * s); ctx.fillText(spec.note, X, Math.min(y + 10 * s, size - 110 * s)); ctx.globalAlpha = 1; }
  // footer
  ctx.fillStyle = 'rgba(255,252,241,.6)'; ctx.font = BODY(600, 22 * s); ctx.fillText('gldl.netlify.app', X, size - 56 * s);
  ctx.textAlign = 'right'; ctx.fillText('From Sleeper results', X + W, size - 56 * s); ctx.textAlign = 'left';
  return c;
}

/** Share the card with the device's share sheet when it can take an image; otherwise save it. */
export async function shareCard(spec: CardSpec): Promise<'shared' | 'saved' | 'cancelled'> {
  const c = await drawCard(spec);
  const blob: Blob = await new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('no image'))), 'image/png'));
  const name = `${spec.file.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') || 'GLDL'}.png`;
  const file = new File([blob], name, { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (d: { files: File[] }) => boolean };
  if (nav.canShare?.({ files: [file] }) && nav.share) {
    try { await nav.share({ files: [file], title: spec.title }); return 'shared'; } catch (e) { if ((e as Error).name === 'AbortError') return 'cancelled'; }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return 'saved';
}
