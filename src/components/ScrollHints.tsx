// Wide tables scroll sideways on phones. A soft fade on the edge that has more columns makes that obvious
// (and goes away once you reach the end), so nobody misses the columns off screen.
import { useEffect } from 'react';

const SEL = '.tbl-wrap';
function mark(el: Element) {
  const e = el as HTMLElement;
  const more = e.scrollWidth - e.clientWidth > 4;
  e.classList.toggle('fade-r', more && e.scrollLeft + e.clientWidth < e.scrollWidth - 4);
  e.classList.toggle('fade-l', more && e.scrollLeft > 4);
}
export function ScrollHints() {
  useEffect(() => {
    let raf = 0;
    const all = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => document.querySelectorAll(SEL).forEach(mark)); };
    const onScroll = (ev: Event) => { const t = ev.target as Element | null; if (t && t instanceof Element && t.matches(SEL)) mark(t); };
    document.addEventListener('scroll', onScroll, { capture: true, passive: true });
    window.addEventListener('resize', all, { passive: true });
    const mo = new MutationObserver(all);
    const main = document.getElementById('main') ?? document.body;
    mo.observe(main, { childList: true, subtree: true });
    all();
    return () => { cancelAnimationFrame(raf); mo.disconnect(); document.removeEventListener('scroll', onScroll, { capture: true }); window.removeEventListener('resize', all); };
  }, []);
  return null;
}
