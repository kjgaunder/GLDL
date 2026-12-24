// "Share as a picture" (4.4): a score or a trade drawn on the league's frame, to send in a text. The picture is made
// on this device when asked for; nothing is uploaded. Phones open their share sheet; a computer saves the file.
import { useState } from 'react';
import { CARD, type CardText } from '../lib/shareCard';

const FONT = '"Saira Semi Condensed", "Saira Variable", Saira, "Arial Narrow", Arial, sans-serif';
function image(src: string): Promise<HTMLImageElement> { return new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('The frame didn’t load.')); i.src = src; }); }

/** The frame first, then every line shrunk to fit its space. */
export async function drawCard(lines: CardText[]): Promise<HTMLCanvasElement> {
  const c = document.createElement('canvas'); c.width = CARD.w; c.height = CARD.h;
  const g = c.getContext('2d'); if (!g) throw new Error('This browser can’t draw pictures.');
  g.drawImage(await image(`${import.meta.env.BASE_URL}art/share-frame.png`), 0, 0, CARD.w, CARD.h);
  try { await Promise.all([600, 800, 900].map((w) => document.fonts.load(`${w} 40px ${FONT}`))); } catch { /* the fallback font draws */ }
  for (const l of lines) {
    let size = l.size; const set = () => { g.font = `${l.weight} ${size}px ${FONT}`; };
    set(); while (size > 12 && g.measureText(l.text).width > l.max) { size -= 1; set(); }
    let text = l.text; while (text.length > 4 && g.measureText(text).width > l.max) text = `${text.slice(0, -2).trimEnd()}…`; // still too long at the smallest size
    g.fillStyle = l.color; g.textAlign = l.align; g.textBaseline = 'alphabetic'; g.fillText(text, l.x, l.y);
  }
  return c;
}

export function SharePicture({ lines, name, label = 'Share as a picture' }: { lines: () => CardText[]; /** the file's name, without .png */ name: string; label?: string }) {
  const [url, setUrl] = useState<string | null>(null), [blob, setBlob] = useState<Blob | null>(null), [msg, setMsg] = useState('');
  const file = () => new File([blob!], `${name}.png`, { type: 'image/png' });
  const make = async () => {
    setMsg('Drawing…');
    try { const c = await drawCard(lines()); const b = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/png')); if (!b) throw new Error('The picture couldn’t be made.'); setBlob(b); setUrl(URL.createObjectURL(b)); setMsg(''); }
    catch (e) { setMsg((e as Error).message); }
  };
  const canShare = !!blob && typeof navigator !== 'undefined' && !!navigator.canShare && navigator.canShare({ files: [file()] });
  const share = async () => { try { await navigator.share({ files: [file()], title: 'GLDL' }); } catch { /* closed the share sheet */ } };
  if (!url) return <p className="shr"><button type="button" className="btn ghost" onClick={make}>{label}</button>{msg && <span className="small muted" role="status"> {msg}</span>}</p>;
  return (
    <div className="shr card pad">
      <img className="shr-img" src={url} width={CARD.w} height={CARD.h} alt="The picture to share" />
      <div className="chips">{canShare && <button type="button" className="btn" onClick={share}>Share</button>}<a className="btn ghost" href={url} download={`${name}.png`}>Save the picture</a><button type="button" className="chip" onClick={() => { URL.revokeObjectURL(url); setUrl(null); setBlob(null); }}>Close</button></div>
    </div>
  );
}
