// Makes every plain results table sortable: tap a header to sort by that column, tap again to flip.
// Tables built with DataTable sort themselves (class "dt"); tables marked data-nosort, ones with merged cells,
// or with expandable detail rows are left alone.
const num = (t: string) => { const m = t.replace(/[,$%]/g, '').match(/^[−-]?\d+(\.\d+)?/); return m ? Number(m[0].replace('−', '-')) : null; };

export function installAutoSort() {
  document.addEventListener('click', (ev) => {
    const th = (ev.target as HTMLElement).closest('th');
    if (!th || (ev.target as HTMLElement).closest('button, a, select, input')) return;
    const table = th.closest('table.tbl') as HTMLTableElement | null;
    if (!table || table.classList.contains('dt') || table.dataset.nosort != null || !th.closest('thead')) return;
    const tbody = table.tBodies[0]; if (!tbody) return;
    const rows = [...tbody.rows];
    if (rows.length < 3 || rows.some((r) => [...r.cells].some((c) => c.colSpan > 1))) return;
    const col = [...th.parentElement!.children].indexOf(th);
    const dir = th.dataset.sort === 'desc' ? 'asc' : 'desc';
    table.querySelectorAll('th[data-sort]').forEach((x) => { delete (x as HTMLElement).dataset.sort; });
    th.dataset.sort = dir;
    const key = (r: HTMLTableRowElement) => (r.cells[col]?.innerText ?? '').trim();
    const allNum = rows.every((r) => { const k = key(r); return k === '' || k === '—' || num(k) != null; });
    rows.sort((a, b) => {
      const x = key(a), y = key(b);
      if (allNum) { const p = num(x) ?? -Infinity, q = num(y) ?? -Infinity; return dir === 'desc' ? q - p : p - q; }
      return dir === 'desc' ? y.localeCompare(x) : x.localeCompare(y);
    });
    for (const r of rows) tbody.appendChild(r);
  });
}
