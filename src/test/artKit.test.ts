import { describe, expect, it } from 'vitest';
import { AWARD_ART, DIVISION_ART, LOTTERY_ART, SECTION_ART, TEAM_MARKS } from '../data/artKit';
import { awardSlug, hasAwardArt, hasTeamMark } from '../components/art';
import { AWARD_NAMES } from '../lib/awardWinners';
import { DIVISIONS, PEOPLE } from '../data/league';
import { HUBS } from '../components/hubs';
import { CARD, inFrame, scoreCard, tradeCard, TRADE_MAX_LINES } from '../lib/shareCard';
import { readFileSync, existsSync } from 'node:fs';

describe('the league’s artwork (graphics kit, 4.4)', () => {
  it('every current team has its two-letter mark, under the people the site knows', () => {
    const ids = new Set(PEOPLE.map((p) => p.id));
    expect(Object.keys(TEAM_MARKS)).toHaveLength(10);
    for (const [key, m] of Object.entries(TEAM_MARKS)) { for (const p of key.split('+')) expect(ids.has(p as never), p).toBe(true); expect(m.code).toMatch(/^[A-Z]{2}$/); expect(m.accent).toMatch(/^#[0-9a-f]{6}$/); expect(m.a.length).toBeGreaterThan(10); expect(m.b.length).toBeGreaterThan(10); }
    for (const d of DIVISIONS) for (const team of d.members) expect(hasTeamMark(team), team.join('+')).toBe(true);
    expect(hasTeamMark(['curtis-elliot', 'josiah-goff'])).toBe(true); expect(hasTeamMark(['josiah-goff', 'curtis-elliot'])).toBe(true); // either order
    expect(hasTeamMark(['josh-bushu'])).toBe(false); // a former member keeps his initials
  });
  it('every award the site names has a badge, and so do the punishment and the Toilet Bowl', () => {
    for (const a of AWARD_NAMES) expect(hasAwardArt(a), a).toBe(true);
    expect(hasAwardArt('Punishment')).toBe(true); expect(hasAwardArt('Toilet Bowl')).toBe(true); expect(hasAwardArt('Some New Award')).toBe(false);
    expect(awardSlug('Most Improved Team')).toBe('most-improved'); expect(awardSlug('Unluckiest Team')).toBe('unluckiest');
  });
  it('divisions, lottery balls and sections are all there', () => {
    for (const d of DIVISIONS) expect(DIVISION_ART[d.name.replace(/^Division\s*/i, '')], d.name).toBeTruthy();
    for (let n = 1; n <= 10; n++) expect(LOTTERY_ART[String(n)]).toBeTruthy(); expect(LOTTERY_ART.blank).toBeTruthy();
    const sec: Record<string, string> = { my: 'my-team', office: 'commissioners-office' };
    for (const h of HUBS) expect(SECTION_ART[sec[h.key] ?? h.key], h.key).toBeTruthy(); expect(SECTION_ART.home).toBeTruthy();
  });
  it('the drawings are plain drawings: nothing that runs or loads from elsewhere', () => {
    for (const set of [AWARD_ART, DIVISION_ART, LOTTERY_ART, SECTION_ART]) for (const svg of Object.values(set)) { expect(svg.startsWith('<svg')).toBe(true); expect(svg).not.toMatch(/<script|\son\w+=|href=|foreignObject|<image|url\(http/i); }
  });
  it('the big pictures are in place and small enough for a phone', () => {
    for (const [f, max] of [['public/art/trophy.png', 120_000], ['public/art/trophy-mask.png', 60_000], ['public/art/share-frame.png', 120_000], ['public/shield.svg', 80_000], ['public/favicon.ico', 80_000]] as const) { expect(existsSync(f), f).toBe(true); expect(readFileSync(f).length, f).toBeLessThan(max); }
  });
});

describe('share as a picture: everything stays inside the frame’s clear area', () => {
  it('a score card', () => {
    const l = scoreCard({ title: '2026 · Week 14 · Final', a: { name: 'Curtis & Josiah', score: '142', won: true }, b: { name: 'Kyle G.', score: '138', won: false }, note: 'Division 1 final' });
    expect(inFrame(l)).toBe(true); expect(l.find((x) => x.text === '142')!.color).not.toBe(l.find((x) => x.text === '138')!.color); // the winner stands out
    expect(inFrame(scoreCard({ title: 't', a: { name: 'A', score: '1', won: false }, b: { name: 'B', score: '1', won: false } }))).toBe(true);
  });
  it('a trade card with two, three, four and six teams, and a long list that is cut with a count', () => {
    const side = (n: number, k: number) => ({ name: `Team ${n}`, got: Array.from({ length: k }, (_, i) => `Player number ${i + 1} with a long name`) });
    for (const teams of [2, 3, 4, 6]) { const l = tradeCard({ title: 'Trade · Apr 26, 2025', sides: Array.from({ length: teams }, (_, i) => side(i + 1, i === 0 ? 9 : 2)) }); expect(inFrame(l), `${teams} teams`).toBe(true); expect(l.filter((x) => / got$/.test(x.text))).toHaveLength(teams); }
    const l = tradeCard({ title: 't', sides: [side(1, 9), side(2, 1)] });
    expect(l.some((x) => x.text === `and ${9 - (TRADE_MAX_LINES - 1)} more`)).toBe(true); expect(l.every((x) => x.x >= CARD.x0)).toBe(true);
    expect(tradeCard({ title: 't', sides: [{ name: 'A', got: [] }, side(2, 1)] }).some((x) => x.text === 'Nothing')).toBe(true);
  });
});

import { teamColor, teamInk } from '../components/kit';
import { TEAM_MARKS as MARKS_44 } from '../data/artKit';
describe('team colours match the marks', () => {
  it('each of the ten teams is painted in the colour of its own mark', () => {
    for (const k of Object.keys(MARKS_44)) expect(teamColor(k.split('+'))).toBe(MARKS_44[k].accent);
  });
  it('one manager of a joint team wears the team colour', () => {
    const joint = Object.keys(MARKS_44).find((k) => k.includes('+'))!;
    for (const p of joint.split('+')) expect(teamColor([p])).toBe(MARKS_44[joint].accent);
  });
  it('words on a team colour are readable: at least 4.5 to 1', () => {
    const lum = (c: string) => { const n = parseInt(c.slice(1), 16), f = (v: number) => { const x = v / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f((n >> 16) & 255) + 0.7152 * f((n >> 8) & 255) + 0.0722 * f(n & 255); };
    for (const k of [...Object.keys(MARKS_44), 'someone-gone']) { const p = k.split('+'), a = lum(teamColor(p)), b = lum(teamInk(p).length === 4 ? '#ffffff' : teamInk(p)); expect((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toBeGreaterThanOrEqual(4.5); }
  });
});
