/** An element's words as the reader sees them. Names carry a full and a short version and show one of them, so reading
 *  textContent would give both. */
export function seenText(el: Element | null | undefined): string {
  if (!el) return ''; const c = el.cloneNode(true) as HTMLElement, narrow = !!el.querySelector('.ns') && getComputedStyle(el.querySelector('.ns')!).display !== 'none';
  c.querySelectorAll(narrow ? '.nf' : '.ns').forEach((x) => x.remove()); return (c.textContent ?? '').replace(/\s+/g, ' ').trim();
}
