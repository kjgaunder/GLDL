// What you need to win: turn a points gap into football terms (touchdowns, yards, catches, field goals)
// using the league's own scoring settings, for the whole lineup and for each starter still to play.
export interface Unit { key: string; label: string; one: string; value: number; pos: string[] }

/** The ways to score that matter, worth > 0 in this league's scoring. */
export function units(sc: Record<string, number>): Unit[] {
  const u: Unit[] = [];
  const add = (key: string, label: string, one: string, pos: string[]) => { const v = sc[key]; if (v && v > 0) u.push({ key, label, one, value: v, pos }); };
  if (sc.rec_td && sc.rec_td === sc.rush_td) add('rec_td', 'rushing or receiving TDs', 'rushing or receiving TD', ['RB', 'WR', 'TE', 'QB']);
  else { add('rush_td', 'rushing TDs', 'rushing TD', ['RB', 'QB', 'WR']); add('rec_td', 'receiving TDs', 'receiving TD', ['WR', 'TE', 'RB']); }
  add('pass_td', 'passing TDs', 'passing TD', ['QB']);
  if (sc.rec_yd && sc.rec_yd === sc.rush_yd) add('rec_yd', 'rushing or receiving yards', 'yard', ['RB', 'WR', 'TE', 'QB']);
  else { add('rush_yd', 'rushing yards', 'rushing yard', ['RB', 'QB']); add('rec_yd', 'receiving yards', 'receiving yard', ['WR', 'TE', 'RB']); }
  add('pass_yd', 'passing yards', 'passing yard', ['QB']);
  add('rec', 'catches', 'catch', ['WR', 'TE', 'RB']);
  const fg = sc.fgm_40_49 ?? sc.fgm ?? sc.fgm_30_39;
  if (fg && fg > 0) u.push({ key: 'fg', label: 'field goals (40–49 yds)', one: 'field goal', value: fg, pos: ['K'] });
  add('sack', 'defensive sacks', 'sack', ['DEF']);
  add('int', 'interceptions', 'interception', ['DEF']);
  add('def_td', 'defensive TDs', 'defensive TD', ['DEF']);
  return u;
}

export const countFor = (pts: number, u: Unit) => Math.ceil(pts / u.value - 1e-9);

/** A natural mix for one position: touchdowns first, the rest in yards (or catches). */
export function mixFor(pts: number, pos: string, sc: Record<string, number>): string | null {
  if (pts <= 0) return null;
  const us = units(sc).filter((u) => u.pos.includes(pos));
  const td = us.find((u) => /td/.test(u.key) && (pos !== 'QB' || u.key === 'pass_td'));
  const yd = us.find((u) => /yd/.test(u.key) && (pos !== 'QB' || u.key === 'pass_yd'));
  const one = us[0];
  if (!td || !yd) return one ? `${countFor(pts, one)} ${countFor(pts, one) === 1 ? one.one : one.label}` : null;
  const tds = Math.floor(pts / td.value);
  const rest = pts - tds * td.value;
  const yds = Math.ceil(rest / yd.value - 1e-9);
  const parts = [tds ? `${tds} ${tds === 1 ? td.one : td.label}` : '', yds ? `${yds} ${yd.label.replace('rushing or receiving ', '').replace(/^(\w+) yards$/, '$1 yards')}` : ''].filter(Boolean);
  return parts.join(' + ');
}

export interface SideStarter { pid: string; pos: string; pts: number; proj: number | null; done: boolean }
export interface Need { now: number; remProj: number; finalProj: number; missing: number }
export function sideNeed(xs: SideStarter[]): Need {
  let now = 0, rem = 0, missing = 0;
  for (const x of xs) { now += x.pts; if (x.done) continue; if (x.proj == null) { missing++; continue; } rem += Math.max(0, x.proj - (x.pts || 0)); }
  return { now, remProj: rem, finalProj: now + rem, missing };
}
