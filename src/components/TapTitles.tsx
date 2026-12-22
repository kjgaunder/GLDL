// Phones have no hover, so information kept in an element's title (chart bars, heat-map cells, calendar
// dots) is shown in a small bubble when you tap it. Links and buttons keep their normal tap behavior.
import { useEffect } from 'react';

export function TapTitles() {
  useEffect(() => {
    let tip: HTMLDivElement | null = null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const hide = () => { clearTimeout(timer); tip?.remove(); tip = null; };
    const onUp = (ev: PointerEvent) => {
      if (ev.pointerType !== 'touch' && ev.pointerType !== 'pen') return;
      const target = ev.target as Element | null;
      // an HTML title attribute, or an SVG shape's <title> child (chart bars and dots)
      let el: Element | null | undefined = target?.closest?.('[title]');
      let text = el?.getAttribute('title') ?? null;
      if (!el && target?.closest?.('svg')) {
        for (let x: Element | null = target; x && x.tagName.toLowerCase() !== 'svg'; x = x.parentElement) {
          const t = Array.from(x.children).find((c) => c.tagName.toLowerCase() === 'title');
          if (t?.textContent) { el = x; text = t.textContent; break; }
        }
      }
      if (!el || el.closest('a, button, input, select, textarea, label, summary, [role=button]')) { hide(); return; }
      if (!text) { hide(); return; }
      hide();
      tip = document.createElement('div');
      tip.className = 'tap-tip';
      tip.setAttribute('role', 'status');
      tip.textContent = text;
      document.body.appendChild(tip);
      const r = el.getBoundingClientRect();
      const w = tip.offsetWidth, h = tip.offsetHeight, vw = document.documentElement.clientWidth;
      const left = Math.max(8, Math.min(vw - w - 8, r.left + r.width / 2 - w / 2));
      const above = r.top - h - 8;
      const top = above > 70 ? above : r.bottom + 8;
      tip.style.left = `${left + window.scrollX}px`;
      tip.style.top = `${top + window.scrollY}px`;
      timer = setTimeout(hide, 3200);
    };
    document.addEventListener('pointerup', onUp, { passive: true });
    window.addEventListener('scroll', hide, { passive: true });
    window.addEventListener('hashchange', hide);
    return () => { hide(); document.removeEventListener('pointerup', onUp); window.removeEventListener('scroll', hide); window.removeEventListener('hashchange', hide); };
  }, []);
  return null;
}
