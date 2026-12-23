// The files the data job saves, checked against each other and against the league's own history: if two pages would say
// two different things about the same season, a test here fails before anyone sees it.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { HISTORY } from '../data/history';
import type { GmFile } from '../lib/gm';
import type { TaxFile } from '../lib/injuryTax';
import type { NemesisFile } from '../lib/nemesis';
import type { Universe } from '../lib/universe';
import type { AgingFile } from '../lib/aging';
import type { Discovery } from '../lib/discover';
import type { RebuiltFile, RegretFile } from '../lib/gmData';

const DIR = 'public/data/', has = existsSync(`${DIR}index.json`), read = <T,>(f: string) => JSON.parse(readFileSync(DIR + f, 'utf8')) as T, SEASONS = ['2022', '2023', '2024', '2025', '2026'];
describe.skipIf(!has)('saved data', () => {
  const files = has ? read<{ files: Record<string, string> }>('index.json').files : {}, gm = has ? read<GmFile>('gm.json') : (null as never), reg = has ? read<RegretFile>('regrets.json') : (null as never), reb = has ? read<RebuiltFile>('rebuilt.json') : (null as never), tax = has ? read<TaxFile>('injuries.json') : (null as never), nem = has ? read<NemesisFile>('nemesis.json') : (null as never), uni = new Map(has ? SEASONS.map((s) => [s, read<Universe>(`universe/${s}.json`)] as const) : []), ins = has ? read<{ list: Discovery[] }>('insights.json').list : [];
  const managers = new Set(has ? gm.managers.map((m) => m.m) : []), po = (s: string) => (Number(s) >= 2026 ? 6 : 4);

  it('the list of files matches the files', () => { for (const [f, h] of Object.entries(files)) expect(createHash('sha1').update(readFileSync(DIR + f)).digest('hex').slice(0, 10), f).toBe(h); });
  it('every season of schedules adds up', () => {
    for (const [s, u] of uni) {
      const real = u.teams.reduce((n, t) => n + t.w, 0), l = u.teams.reduce((n, t) => n + t.l, 0); expect(real, s).toBe(l);
      for (const t of u.teams) { expect(t.hist.reduce((a, b) => a + b, 0), `${s} ${t.id}`).toBe(u.sims); expect(t.hist.reduce((a, b, i) => a + b * i, 0) / u.sims).toBeCloseTo(t.avg, 1); expect(t.w).toBeGreaterThanOrEqual(t.worst); expect(t.w).toBeLessThanOrEqual(t.best); }
      expect(u.teams.reduce((n, t) => n + t.po, 0), s).toBe(po(s) * u.sims); expect(u.teams.filter((t) => t.made), s).toHaveLength(po(s)); if (u.post) expect(u.teams.reduce((n, t) => n + t.ti, 0), s).toBe(u.sims);
    }
  });
  it('champions are the ones in the league’s history, and nobody has won a season still being played', () => {
    for (const [s, u] of uni) { const h = HISTORY.find((x) => x.season === s)!, m = tax.seasons.find((x) => x.season === s)!; if (!u.post) { expect(u.champion).toBeNull(); expect(ins.some((d) => new RegExp(`won the ${s} title`).test(d.text))).toBe(false); } else expect(m.teams.find((t) => String(t.rid) === u.champion)!.m).toBe(h.champions[0].people.join('+')); }
  });
  it('schedules, injuries and grades tell the same season', () => {
    for (const x of tax.seasons) for (const t of x.teams) { const u = uni.get(x.season)!.teams.find((y) => y.id === String(t.rid))!; expect([t.real.w, t.real.l], `${x.season} ${t.m}`).toEqual([u.w, u.l]); expect(t.real.made).toBe(u.made); expect(t.cost).toBeGreaterThanOrEqual(0); expect(managers.has(t.m)).toBe(true); const l = gm.lines.find((y) => y.season === x.season && y.rid === t.rid)!; expect(l.m).toBe(t.m); expect(l.actual).toBeLessThanOrEqual(l.best + 0.01); }
  });
  it('what one side of a trade got is what the others gave, at the same prices', () => {
    const by = new Map<string, typeof gm.trades>(); for (const t of gm.trades) by.set(t.id, [...(by.get(t.id) ?? []), t]);
    for (const [id, l] of by) { expect(l.length, id).toBeGreaterThanOrEqual(2); expect(l.flatMap((t) => t.got).sort(), id).toEqual(l.flatMap((t) => t.gave).sort()); if (l.length === 2) { expect(l[0].then[0]).toBe(l[1].then[1]); expect(l[0].since[0]).toBe(l[1].since[1]); } }
  });
  it('drafts: one player, one pick', () => { const by = new Map<string, string[]>(); for (const d of gm.drafts) by.set(d.season, [...(by.get(d.season) ?? []), d.pid]); for (const [s, l] of by) expect(new Set(l).size, s).toBe(l.length); });
  it('grades are ranked in the order of their scores', () => { for (const k of ['overall', 'draft', 'trade', 'wire', 'lineup', 'keep', 'build', 'future']) { const l = gm.managers.flatMap((m) => m.grades.filter((g) => g.key === k && g.rank)).sort((a, b) => a.rank - b.rank); for (let i = 1; i < l.length; i++) expect(l[i].score, k).toBeLessThanOrEqual(l[i - 1].score + 1e-9); } });
  it('every regret comes from a real draft, trade, cut or claim', () => { const ids = new Set([...gm.drafts.map((d) => d.id), ...gm.trades.map((t) => t.id), ...gm.exits.map((e) => e.id)]); expect(new Set(reg.list.map((x) => x.id)).size).toBe(reg.list.length); for (const x of reg.list) { expect(managers.has(x.m)).toBe(true); expect(x.score).toBeGreaterThan(0); expect(x.score).toBeLessThanOrEqual(100); if (['trade', 'cut', 'keeper', 'expansion'].includes(x.type)) expect(ids.has(x.id.split('|')[0]), x.id).toBe(true); } for (let i = 1; i < reg.list.length; i++) expect(reg.list[i].score).toBeLessThanOrEqual(reg.list[i - 1].score); });
  it('rebuilt rosters are legal, and hindsight never does worse than what really happened', () => {
    for (const t of reb.teams) for (const k of ['real', 'fair', 'hind'] as const) { const r = t[k]; expect(new Set(r.players.map((p) => p.pid)).size, `${t.m} ${k}`).toBe(r.players.length); expect(new Set(r.picks).size).toBe(r.picks.length); }
    for (const t of reb.teams) expect(t.hind.value + t.hind.capital, t.m).toBeGreaterThanOrEqual((t.real.value + t.real.capital) * 0.98);
  });
  it('nemeses: averages, records and titles that check out', () => { for (const t of nem.teams) { expect(managers.has(t.m)).toBe(true); for (const x of t.list) { expect(x.avg * x.n).toBeCloseTo(x.pts, -1); expect(x.w + x.l).toBeLessThanOrEqual(x.n); expect(x.decided).toBeLessThanOrEqual(x.l); expect(x.meets).toHaveLength(x.n); } for (const p of Object.values(t.roles)) expect(t.list.some((x) => x.pid === p), `${t.m} ${p}`).toBe(true); } });
  it('discoveries read like sentences, link somewhere and are about real managers', () => {
    expect(ins.length).toBeGreaterThan(30); for (const d of ins) { expect(d.text, d.id).toMatch(/^[A-Z].*[.!?]$/); expect(d.text, d.id).not.toMatch(/undefined|NaN|null|\.\.|  /); expect(d.to, d.id).toMatch(/^\/[a-z]/); for (const m of d.who) expect(managers.has(m), d.id).toBe(true); }
    for (const d of ins) { const m = d.id.match(/^uni-(\d+)-missed-(\d+)$/); if (!m) continue; const t = uni.get(m[1])!.teams.find((x) => x.id === m[2])!, p = Math.round((t.po / uni.get(m[1])!.sims) * 100); expect(d.text).toContain(`${p}%`); expect(t.made).toBe(false); }
  });
  it('ages: value can fall to nothing or grow, within reason', () => { const a = read<AgingFile>('aging.json'); for (const y of ['one', 'two'] as const) for (const p of Object.values(a[y])) for (const [mean, low, high, n] of Object.values(p)) { expect(mean).toBeGreaterThan(0); expect(mean).toBeLessThan(2.5); expect(low).toBeLessThanOrEqual(high); expect(n).toBeGreaterThan(0); } });
});
