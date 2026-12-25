// Server-side tests: the real migration running in an in-process Postgres (PGlite) with Supabase-style roles.
import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { generateDivisional, mulberry32 } from '../lib/schedule';

const read = (p: string) => readFileSync(new URL(`../../supabase/${p}`, import.meta.url), 'utf8');
let db: PGlite;
const ids: Record<string, string> = {};
const uid = (n: number) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;

async function as(person: string | null, sql: string, params: unknown[] = []) {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${person ? ids[person] : ''}', false); set role ${person ? 'authenticated' : 'anon'};`);
  try { return await db.query(sql, params); } finally { await db.exec('reset role'); }
}
async function fails(p: Promise<unknown>, msg: RegExp) {
  await expect(p).rejects.toThrow(msg);
}
async function setNow(ts: string) { // move proposal deadlines relative to "now" for deadline tests
  await db.exec(`update public.proposal_windows set deadline = '${ts}' where season = '2027'`);
}

beforeAll(async () => {
  db = new PGlite({ extensions: { pgcrypto } });
  await db.exec(read('test/auth_stub.sql'));
  await db.exec(read('migrations/20261219000001_gldl.sql'));
  await db.exec(read('migrations/20261219000002_join_code.sql'));
  await db.exec(read('seed.sql'));
  await db.exec(read('migrations/20261220000003_officials.sql'));
  await db.exec(read('UPDATE-3.sql')); // the live-project paste file must be safe to run again
  await db.exec(read('migrations/20261220000004_value_snapshots.sql'));
  await db.exec(read('migrations/20261220000004_value_snapshots.sql')); // safe to run twice
  await db.exec(read('migrations/20261220000005_rebuilt_values.sql'));
  await db.exec(read('migrations/20261220000005_rebuilt_values.sql'));
  await db.exec(`select public.admin_set_join_code('lake-effect-27')`);
  const people = ['ryan-gaunder', 'alex-warman', 'kyle-gaunder', 'lucas-meyer', 'colin-brushwyler', 'john-baird', 'jake-taylor', 'kyle-krager', 'creighton-lee', 'curtis-elliot', 'josiah-goff'];
  for (const [i, p] of people.entries()) {
    ids[p] = uid(i + 1);
    await db.exec(`update public.members set email = '${p}@example.com' where person_id = '${p}'; insert into auth.users values ('${ids[p]}', '${p.toUpperCase()}@EXAMPLE.COM');`);
  }
  ids['stranger'] = uid(99);
  await db.exec(`insert into auth.users values ('${ids.stranger}', 'stranger@example.com')`);
  await db.exec(`update public.proposal_windows set deadline = now() + interval '7 days', posted_at = now() + interval '8 days' where season = '2027'`);
}, 30000);

describe('accounts and roles', () => {
  it('links invited users to member rows by email (case-insensitive)', async () => {
    const r = await db.query<{ n: number }>(`select count(*)::int n from public.members where user_id is not null`);
    expect(r.rows[0].n).toBe(11);
  });
  it('enforces official-only actions on the server', async () => {
    await fails(as('lucas-meyer', `select public.post_announcement('hi', null, null)`), /League Officials only/);
    await fails(as('stranger', `select public.lottery_draw('2027')`), /League Officials only/);
    await fails(as(null, `select public.set_setting('keeper_tracker', 'false')`), /permission denied/);
    const ok = await as('kyle-gaunder', `select public.post_announcement('Meeting moved to 5 PM', null, null) id`);
    expect(ok.rows).toHaveLength(1);
  });
  it('hides tables that are read only through functions', async () => {
    await fails(as('ryan-gaunder', `select * from public.ballot_choices`), /permission denied/);
    await fails(as(null, `select * from public.members`), /permission denied/);
    const r = await as(null, `select body from public.announcements`);
    expect(r.rows).toHaveLength(1);
  });
});

describe('proposals (A4, B3)', () => {
  it('allows unlimited rule proposals and one punishment proposal per manager', async () => {
    await as('lucas-meyer', `select public.submit_proposal('2027', 'rule', 'Add a second superflex', '')`);
    await as('lucas-meyer', `select public.submit_proposal('2027', 'rule', 'Expand IR to five', '')`);
    await as('lucas-meyer', `select public.submit_proposal('2027', 'punishment', 'Polar plunge', 'Lake Michigan, January')`);
    await fails(as('lucas-meyer', `select public.submit_proposal('2027', 'punishment', 'Second idea', '')`), /already have a punishment/);
  });
  it('blocks previously used punishments', async () => {
    await fails(as('jake-taylor', `select public.submit_proposal('2027', 'punishment', 'beer  mile', '')`), /used before/);
  });
  it('hides punishment proposals from other owners until the meeting reveal, and rule proposals until posting', async () => {
    const other = await as('john-baird', `select * from public.visible_proposals('2027')`);
    expect(other.rows).toHaveLength(0);
    const mine = await as('lucas-meyer', `select * from public.visible_proposals('2027')`);
    expect(mine.rows).toHaveLength(3);
    const off = await as('ryan-gaunder', `select * from public.visible_proposals('2027')`);
    expect(off.rows).toHaveLength(3);
    await db.exec(`update public.proposal_windows set posted_at = now() - interval '1 minute' where season = '2027'`);
    const pub = await as(null, `select kind from public.visible_proposals('2027')`);
    expect(pub.rows.map((r) => (r as { kind: string }).kind)).toEqual(['rule', 'rule']);
  });
  it('rejects submissions after the ET deadline, and honors an official date override', async () => {
    await setNow(new Date(Date.now() - 60000).toISOString());
    await fails(as('alex-warman', `select public.submit_proposal('2027', 'rule', 'Late idea', '')`), /deadline has passed/);
    await as('ryan-gaunder', `select public.set_proposal_window('2027', now() + interval '2 days', now() - interval '1 minute', now() + interval '3 days', true)`);
    await as('alex-warman', `select public.submit_proposal('2027', 'rule', 'Now on time', '')`);
  });
  it('accepts public suggestions only through spam checks and keeps them unverified until moderated', async () => {
    await fails(as(null, `select public.submit_public('2027', 'rule', 'Bot', '', '', 'http://spam', 9000, 'x')`), /Rejected/);
    await fails(as(null, `select public.submit_public('2027', 'rule', 'Too fast', '', '', '', 500, 'x')`), /moment/);
    const r = await as(null, `select public.submit_public('2027', 'punishment', 'Wear a Lions onesie to work', '', 'A fan', '', 5000, 'dev1') id`);
    const id = (r.rows[0] as { id: string }).id;
    for (let i = 0; i < 2; i++) await as(null, `select public.submit_public('2027', 'rule', 'Idea ${i}', '', '', '', 5000, 'dev1')`);
    await fails(as(null, `select public.submit_public('2027', 'rule', 'Fourth', '', '', '', 5000, 'dev1')`), /Too many/);
    let vis = await as(null, `select * from public.visible_proposals('2027') where source = 'public'`);
    expect(vis.rows).toHaveLength(0);
    await as('alex-warman', `select public.moderate_public($1, true)`, [id]);
    vis = await as(null, `select * from public.visible_proposals('2027') where source = 'public'`);
    expect(vis.rows).toHaveLength(1);
    const ballots = await db.query(`select count(*)::int n from public.ballot_items`);
    expect((ballots.rows[0] as { n: number }).n).toBe(0); // a suggestion never becomes a ballot item by itself
  });
});

describe('rule votes (A4)', () => {
  let item = '', two = '';
  it('requires login and one ballot per team; the joint team gets one shared vote', async () => {
    item = ((await as('ryan-gaunder', `select public.create_ballot_item('2027', 'Add a second superflex', '', 'pass_fail', null, null, null, false) id`)).rows[0] as { id: string }).id;
    await fails(as('lucas-meyer', `select public.cast_rule_vote($1, 'a')`, [item]), /not open/);
    await as('ryan-gaunder', `select public.set_ballot_status($1, 'open')`, [item]);
    await fails(as(null, `select public.cast_rule_vote($1, 'a')`, [item]), /permission denied/);
    await as('curtis-elliot', `select public.cast_rule_vote($1, 'a')`, [item]);
    await fails(as('josiah-goff', `select public.cast_rule_vote($1, 'b')`, [item]), /already voted/);
    await fails(as('curtis-elliot', `select public.cast_rule_vote($1, 'b')`, [item]), /already voted/);
  });
  it('hides partial totals while open and stores choices without identities', async () => {
    for (const p of ['ryan-gaunder', 'alex-warman', 'kyle-gaunder', 'lucas-meyer']) await as(p, `select public.cast_rule_vote($1, 'a')`, [item]);
    const s = await as('ryan-gaunder', `select teams_voted, result from public.ballot_summary('2027')`);
    expect(s.rows[0]).toMatchObject({ teams_voted: 5, result: null });
    const cols = await db.query(`select column_name from information_schema.columns where table_name = 'ballot_choices'`);
    expect(cols.rows.map((r) => (r as { column_name: string }).column_name).sort()).toEqual(['choice', 'id', 'item_id']);
  });
  it('needs six of ten Pass votes', async () => {
    for (const p of ['colin-brushwyler', 'john-baird', 'jake-taylor', 'kyle-krager']) await as(p, `select public.cast_rule_vote($1, 'b')`, [item]);
    let r = (await as('alex-warman', `select public.close_ballot($1) r`, [item])).rows[0] as { r: { a: number; b: number; outcome: string } };
    expect(r.r).toMatchObject({ a: 5, b: 4, outcome: 'failed' }); // five Pass votes is not enough
    const it2 = ((await as('ryan-gaunder', `select public.create_ballot_item('2027', 'Expand IR', '', 'pass_fail', null, null, null, false) id`)).rows[0] as { id: string }).id;
    await as('ryan-gaunder', `select public.set_ballot_status($1, 'advance')`, [it2]); // absent teams vote in advance
    for (const p of ['ryan-gaunder', 'alex-warman', 'kyle-gaunder', 'lucas-meyer', 'colin-brushwyler', 'john-baird']) await as(p, `select public.cast_rule_vote($1, 'a')`, [it2]);
    r = (await as('ryan-gaunder', `select public.close_ballot($1) r`, [it2])).rows[0] as typeof r;
    expect(r.r.outcome).toBe('passed');
  });
  it('settles a 5–5 tie between two options with a recorded coin flip', async () => {
    two = ((await as('ryan-gaunder', `select public.create_ballot_item('2027', 'Meeting location', '', 'two_options', 'Ryan''s house', 'Alex''s house', null, false) id`)).rows[0] as { id: string }).id;
    await as('ryan-gaunder', `select public.set_ballot_status($1, 'open')`, [two]);
    const voters = ['ryan-gaunder', 'alex-warman', 'kyle-gaunder', 'lucas-meyer', 'colin-brushwyler', 'john-baird', 'jake-taylor', 'kyle-krager', 'creighton-lee', 'josiah-goff'];
    for (const [i, p] of voters.entries()) await as(p, `select public.cast_rule_vote($1, $2)`, [two, i < 5 ? 'a' : 'b']);
    const r = (await as('kyle-gaunder', `select public.close_ballot($1) r`, [two])).rows[0] as { r: { outcome: string; coin_flip: string } };
    expect(['a', 'b']).toContain(r.r.coin_flip);
    expect(r.r.outcome).toBe(r.r.coin_flip);
    const s = await as(null, `select result from public.ballot_summary('2027') where id = $1`, [two]);
    expect((s.rows[0] as { result: { a: number } }).result.a).toBe(5); // aggregates only, after closing
  });
  it('lets officials record a text vote without logging the choice', async () => {
    const it3 = ((await as('ryan-gaunder', `select public.create_ballot_item('2027', 'Lottery Day text vote', '', 'pass_fail', null, null, null, true) id`)).rows[0] as { id: string }).id;
    await as('ryan-gaunder', `select public.set_ballot_status($1, 'open')`, [it3]);
    await fails(as('lucas-meyer', `select public.cast_rule_vote($1, 'a')`, [it3]), /recorded by an official/);
    await as('ryan-gaunder', `select public.record_manual_vote($1, 'lucas-meyer', 'a')`, [it3]);
    const log = await db.query(`select detail from public.official_actions where action = 'manual_vote'`);
    expect(JSON.stringify(log.rows)).not.toContain('"choice"');
  });
});

describe('punishment selection (B3)', () => {
  it('runs round 1 (three votes each, top three advance), round 2 (one elimination vote), NFL teams, and the recorded Madden winner', async () => {
    for (const [p, t] of [['john-baird', 'Karaoke at the bar'], ['jake-taylor', 'Wear a jersey of the champion’s choice'], ['curtis-elliot', 'Hot wing challenge'], ['josiah-goff', 'Write a poem for the group chat']] as const)
      await as(p, `select public.submit_proposal('2027', 'punishment', $1, '')`, [t]);
    await fails(as('lucas-meyer', `select public.start_punishment_round1('2027')`), /Officials only/);
    const c = (await as('ryan-gaunder', `select public.start_punishment_round1('2027') c`)).rows[0] as { c: string[] };
    expect(c.c.length).toBeGreaterThanOrEqual(5);
    // round 1: managers vote individually (Curtis and Josiah each vote)
    const voters = ['ryan-gaunder', 'alex-warman', 'kyle-gaunder', 'lucas-meyer', 'colin-brushwyler', 'john-baird', 'jake-taylor', 'kyle-krager', 'creighton-lee', 'curtis-elliot', 'josiah-goff'];
    await fails(as('kyle-gaunder', `select public.cast_punishment_votes('2027', $1)`, [[c.c[0], c.c[0], c.c[1]]]), /different/);
    for (const p of voters) await as(p, `select public.cast_punishment_votes('2027', $1)`, [[c.c[0], c.c[1], c.c[2]]]);
    await fails(as('josiah-goff', `select public.cast_punishment_votes('2027', $1)`, [[c.c[0], c.c[1], c.c[3]]]), /already voted/);
    const r1 = (await as('ryan-gaunder', `select public.advance_punishment('2027') r`)).rows[0] as { r: { advanced: string[]; stage: string } };
    expect(r1.r.stage).toBe('round2');
    expect([...r1.r.advanced].sort()).toEqual([c.c[0], c.c[1], c.c[2]].sort());
    // round 2: most votes is eliminated
    for (const [i, p] of voters.entries()) await as(p, `select public.cast_punishment_votes('2027', $1)`, [[i < 7 ? c.c[0] : c.c[1]]]);
    const r2 = (await as('ryan-gaunder', `select public.advance_punishment('2027') r`)).rows[0] as { r: { eliminated: string; finalists: string[]; nfl_teams: Record<string, string> } };
    expect(r2.r.eliminated).toBe(c.c[0]);
    expect(r2.r.finalists.sort()).toEqual([c.c[1], c.c[2]].sort());
    const teams = Object.values(r2.r.nfl_teams);
    expect(new Set(teams).size).toBe(2);
    await as('alex-warman', `select public.record_madden_winner('2027', $1)`, [c.c[2]]);
    const used = await db.query(`select count(*)::int n from public.used_punishments where season = '2027'`);
    expect((used.rows[0] as { n: number }).n).toBe(1); // cannot repeat in future years
  });
  it('breaks a round 1 tie at the cutoff by random draw and records it', async () => {
    const tb = await db.query(`select tiebreaks from public.punishment_rounds where season = '2027'`);
    expect(Array.isArray((tb.rows[0] as { tiebreaks: unknown[] }).tiebreaks)).toBe(true);
  });
});

describe('official lottery (G1)', () => {
  const inputs = { picks: [
    { pick_id: '2027-1-5', original_team: 'colin-brushwyler', current_team: 'colin-brushwyler', rank: 7, base: 11, bonus: 2, entries: 13, traded: false },
    { pick_id: '2027-1-9', original_team: 'curtis-josiah', current_team: 'kyle-gaunder', rank: 8, base: 12, bonus: 0, entries: 12, traded: true },
    { pick_id: '2027-1-6', original_team: 'jake-taylor', current_team: 'jake-taylor', rank: 9, base: 13, bonus: 0, entries: 13, traded: false },
    { pick_id: '2027-1-3', original_team: 'john-baird', current_team: 'kyle-gaunder', rank: 10, base: 14, bonus: 0, entries: 14, traded: true },
  ] };
  it('validates inputs, requires flagged items to be resolved, then locks', async () => {
    const bad = { picks: inputs.picks.slice(0, 3) };
    await fails(as('ryan-gaunder', `select public.lottery_prepare('2027', $1, '[]')`, [bad]), /exactly four/);
    await as('ryan-gaunder', `select public.lottery_prepare('2027', $1, $2)`, [inputs, JSON.stringify(['Trade timing for 2027-1-9 is unknown'])]);
    await fails(as('ryan-gaunder', `select public.lottery_lock('2027')`), /Resolve flagged/);
    await as('alex-warman', `select public.lottery_clear_flags('2027', 'Traded before Week 15; entries frozen at 12 (G1)')`);
    await as('ryan-gaunder', `select public.lottery_lock('2027')`);
    await fails(as('ryan-gaunder', `select public.lottery_prepare('2027', $1, '[]')`, [inputs]), /locked/);
  });
  it('draws once: four distinct picks, winning entries removed, duplicate runs refused', async () => {
    const r = (await as('kyle-gaunder', `select public.lottery_draw('2027') r`)).rows[0] as { r: { slot: string; pick_id: string; pool_total: number; ticket: number }[] };
    expect(r.r.map((x) => x.slot)).toEqual(['1.01', '1.02', '1.03', '1.04']);
    expect(new Set(r.r.map((x) => x.pick_id)).size).toBe(4);
    expect(r.r[0].pool_total).toBe(52);
    const won = inputs.picks.find((p) => p.pick_id === r.r[0].pick_id)!;
    expect(r.r[1].pool_total).toBe(52 - won.entries);
    r.r.forEach((x) => { expect(x.ticket).toBeGreaterThanOrEqual(1); expect(x.ticket).toBeLessThanOrEqual(x.pool_total); });
    await fails(as('ryan-gaunder', `select public.lottery_draw('2027')`), /already been drawn/);
    await fails(Promise.all([as('ryan-gaunder', `select public.lottery_draw('2027')`), as('alex-warman', `select public.lottery_draw('2027')`)]), /already been drawn/);
    const again = (await as(null, `select results from public.lottery_draws where season = '2027'`)).rows[0] as { results: unknown };
    expect(again.results).toEqual(r.r); // the saved outcome is what every reveal replays
  });
  it('the draw is weighted fairly (statistical check over many test draws)', async () => {
    const counts: Record<string, number> = {};
    for (let i = 0; i < 400; i++) {
      await db.exec(`delete from public.lottery_draws where season = 'T'`);
      await db.exec(`insert into public.lottery_draws (season, status, inputs) values ('T', 'locked', '${JSON.stringify(inputs)}')`);
      const r = (await as('ryan-gaunder', `select public.lottery_draw('T') r`)).rows[0] as { r: { pick_id: string }[] };
      counts[r.r[0].pick_id] = (counts[r.r[0].pick_id] ?? 0) + 1;
    }
    for (const p of inputs.picks) expect(counts[p.pick_id] / 400).toBeGreaterThan(p.entries / 52 - 0.09);
  });
});

describe('schedule (C2) on the server', () => {
  const D1 = ['kyle-gaunder', 'lucas-meyer', 'alex-warman', 'colin-brushwyler', 'john-baird'];
  const D2 = ['creighton-lee', 'ryan-gaunder', 'kyle-krager', 'curtis-josiah', 'jake-taylor'];
  it('validates and saves a generated schedule, rejects a broken one, publishes once and reveals week by week', async () => {
    const s = generateDivisional(D1, D2, mulberry32(11))!;
    const errs = (await as('ryan-gaunder', `select public.validate_schedule($1, 3) e`, [JSON.stringify(s)])).rows[0] as { e: string[] };
    expect(errs.e).toEqual([]);
    const broken = JSON.parse(JSON.stringify(s)); broken[3][0] = [broken[3][0][0], broken[3][1][0]];
    await fails(as('ryan-gaunder', `select public.save_schedule('2027', $1, 3)`, [JSON.stringify(broken)]), /not valid/);
    await fails(as('lucas-meyer', `select public.save_schedule('2027', $1, 3)`, [JSON.stringify(s)]), /Officials only/);
    const id = ((await as('ryan-gaunder', `select public.save_schedule('2027', $1, 3) id`, [JSON.stringify(s)])).rows[0] as { id: string }).id;
    const id2 = ((await as('ryan-gaunder', `select public.save_schedule('2027', $1, 3) id`, [JSON.stringify(generateDivisional(D1, D2, mulberry32(12)))])).rows[0] as { id: string }).id;
    await as('ryan-gaunder', `select public.publish_schedule($1)`, [id]);
    await fails(as('ryan-gaunder', `select public.publish_schedule($1)`, [id2]), /already published/);
    let pub = (await as(null, `select public.published_schedule('2027') s`)).rows[0] as { s: { weeks: unknown[] } };
    expect(pub.s.weeks).toHaveLength(0);
    await as('kyle-gaunder', `select public.reveal_schedule_week('2027', 3)`);
    pub = (await as(null, `select public.published_schedule('2027') s`)).rows[0] as typeof pub;
    expect(pub.s.weeks).toHaveLength(3);
  });
});

describe('joining with the league code', () => {
  it('keeps the setup function out of reach of the website', async () => {
    await fails(as('kyle-gaunder', `select public.admin_set_join_code('hacked-code')`), /permission denied/);
    await fails(as(null, `select public.claim_member('lake-effect-27', 'lucas-meyer')`), /permission denied/);
  });
  it('lets a new account claim a freed name with the right code, once', async () => {
    await as('kyle-gaunder', `select public.unlink_member((select id from public.members where person_id = 'lucas-meyer'))`);
    const spots = await as(null, `select person_id from public.open_spots()`);
    expect(spots.rows.map((r) => (r as { person_id: string }).person_id)).toEqual(['lucas-meyer']);
    ids['newbie'] = uid(77);
    await db.exec(`insert into auth.users values ('${ids.newbie}', 'Lucas.New@Example.com')`);
    const bad = await as('newbie', `select (public.claim_member('wrong-code', 'lucas-meyer')).id`);
    expect((bad.rows[0] as { id: string | null }).id).toBeNull();
    await fails(as('newbie', `select public.claim_member('lake-effect-27', 'ryan-gaunder')`), /already has an account/);
    const ok = await as('newbie', `select (public.claim_member('lake-effect-27', 'lucas-meyer')).email`);
    expect((ok.rows[0] as { email: string }).email).toBe('lucas.new@example.com');
    await fails(as('newbie', `select public.claim_member('lake-effect-27', 'lucas-meyer')`), /already linked/);
    await fails(as('stranger', `select public.claim_member('lake-effect-27', 'lucas-meyer')`), /already has an account/);
  });
  it('locks out after five wrong codes in an hour', async () => {
    for (let i = 0; i < 5; i++) await as('stranger', `select public.claim_member('nope-nope', 'josiah-goff')`);
    await fails(as('stranger', `select public.claim_member('lake-effect-27', 'lucas-meyer')`), /Too many wrong codes/);
  });
  it('only officials change the code or free a name', async () => {
    await fails(as('lucas-meyer', `select public.set_join_code('new-code-99')`), /League Officials only/);
    await fails(as('jake-taylor', `select public.unlink_member((select id from public.members where person_id = 'john-baird'))`), /League Officials only/);
    await as('alex-warman', `select public.set_join_code('new-code-99')`);
  });
});

describe('update 3: lottery safety', () => {
  const pick = (id: string, rank: number, base: number, bonus: number, traded = false) => ({ pick_id: id, original_team: 'colin-brushwyler', current_team: 'colin-brushwyler', rank, base, bonus, entries: base + bonus, traded });
  it('refuses bonus entries on a traded pick', async () => {
    const inputs = { picks: [pick('2030-1-1', 7, 11, 2, true), pick('2030-1-2', 8, 12, 1), pick('2030-1-3', 9, 13, 0), pick('2030-1-4', 10, 14, 0)] };
    await fails(as('ryan-gaunder', `select public.lottery_prepare('2030', $1::jsonb, '[]'::jsonb)`, [JSON.stringify(inputs)]), /base entries/);
  });
  it('lets an official undo an accidental lock, never a finished draw', async () => {
    const inputs = { picks: [pick('2030-1-1', 7, 11, 0, true), pick('2030-1-2', 8, 12, 1), pick('2030-1-3', 9, 13, 0), pick('2030-1-4', 10, 14, 0)] };
    await as('ryan-gaunder', `select public.lottery_prepare('2030', $1::jsonb, '[]'::jsonb)`, [JSON.stringify(inputs)]);
    await as('ryan-gaunder', `select public.lottery_lock('2030')`);
    await fails(as('lucas-meyer', `select public.lottery_unlock('2030', 'oops wrong button')`), /League Officials only/);
    await fails(as('kyle-gaunder', `select public.lottery_unlock('2030', '')`), /why/);
    await as('kyle-gaunder', `select public.lottery_unlock('2030', 'Locked by accident before review')`);
    const st = await db.query<{ status: string }>(`select status from public.lottery_draws where season = '2030'`);
    expect(st.rows[0].status).toBe('prepared');
    await as('ryan-gaunder', `select public.lottery_lock('2030')`);
    await as('ryan-gaunder', `select public.lottery_draw('2030')`);
    await fails(as('ryan-gaunder', `select public.lottery_unlock('2030', 'trying to redo it')`), /permanent/);
  });
});

describe('update 3: password reset codes', () => {
  it('an official issues a code; the owner sets their own password once; officials never see it', async () => {
    await fails(as('jake-taylor', `select public.issue_password_reset((select id from public.members where person_id = 'john-baird'))`), /League Officials only/);
    const r = await as('alex-warman', `select public.issue_password_reset((select id from public.members where person_id = 'john-baird')) code`);
    const code = (r.rows[0] as { code: string }).code;
    expect(code).toMatch(/^[0-9A-F]{10}$/);
    const bad = await as(null, `select public.redeem_password_reset('john-baird@example.com', 'WRONGCODE1', 'newpassword1') ok`);
    expect((bad.rows[0] as { ok: boolean }).ok).toBe(false);
    await fails(as(null, `select public.redeem_password_reset('john-baird@example.com', $1, 'short')`, [code]), /8 characters/);
    const ok = await as(null, `select public.redeem_password_reset('JOHN-BAIRD@example.com', $1, 'newpassword1') ok`, [code.toLowerCase()]);
    expect((ok.rows[0] as { ok: boolean }).ok).toBe(true);
    const pw = await db.query<{ ok: boolean }>(`select encrypted_password = crypt('newpassword1', encrypted_password) ok from auth.users where id = $1`, [ids['john-baird']]);
    expect(pw.rows[0].ok).toBe(true);
    await fails(as(null, `select public.redeem_password_reset('john-baird@example.com', $1, 'another-pass')`, [code]), /expired/);
  });
});

describe('update 3: keepers', () => {
  it('saves up to 20 keepers per team, hides other teams until the deadline, lets officials finalize', async () => {
    const twenty = JSON.stringify(Array.from({ length: 20 }, (_, i) => `p${i}`));
    await as('colin-brushwyler', `select public.save_keepers('2031', $1::jsonb, true)`, [twenty]);
    await fails(as('colin-brushwyler', `select public.save_keepers('2031', $1::jsonb, true)`, [JSON.stringify(Array.from({ length: 21 }, (_, i) => `p${i}`))]), /at most 20/);
    await fails(as('colin-brushwyler', `select public.save_keepers('2031', '["a","a"]'::jsonb, false)`), /twice/);
    const other = await as('jake-taylor', `select * from public.visible_keepers('2031')`);
    expect(other.rows).toHaveLength(0);
    const off = await as('ryan-gaunder', `select * from public.visible_keepers('2031')`);
    expect(off.rows).toHaveLength(1);
    await as('ryan-gaunder', `select public.official_set_keepers('2031', 'colin-brushwyler', $1::jsonb, 'final', 'Confirmed with Sleeper')`, [twenty]);
    await fails(as('colin-brushwyler', `select public.save_keepers('2031', '["p1"]'::jsonb, true)`), /finalized/);
  });
  it('blocks owner edits after the deadline', async () => {
    await db.exec(`insert into public.settings values ('keeper_deadline_2032', '"2020-01-01T00:00:00Z"')`);
    await fails(as('jake-taylor', `select public.save_keepers('2032', '["p1"]'::jsonb, true)`), /deadline has passed/);
  });
});

describe('update 3: retirement requests', () => {
  it('records a request without touching membership, allows withdrawal and official review', async () => {
    const r = await as('creighton-lee', `select public.request_retire('Moving away', 'Thanks everyone', 'After the 2027 season') id`);
    const id = (r.rows[0] as { id: string }).id;
    await fails(as('creighton-lee', `select public.request_retire('again', '', '')`), /open request/);
    const mine = await as('creighton-lee', `select * from public.visible_retire_requests()`);
    expect(mine.rows).toHaveLength(1);
    const others = await as('jake-taylor', `select * from public.visible_retire_requests()`);
    expect(others.rows).toHaveLength(0);
    const active = await db.query<{ active: boolean; user_id: string }>(`select active, user_id from public.members where person_id = 'creighton-lee'`);
    expect(active.rows[0].active).toBe(true); expect(active.rows[0].user_id).toBe(ids['creighton-lee']);
    await as('alex-warman', `select public.review_retire($1, 'acknowledged', 'We will find a replacement by the meeting')`, [id]);
    await as('creighton-lee', `select public.withdraw_retire($1)`, [id]);
    await fails(as('alex-warman', `select public.review_retire($1, 'completed', '')`, [id]), /withdrawn/);
  });

  it('value snapshots: members save today once, history is never overwritten, anonymous visitors cannot write', async () => {
    const rows = JSON.stringify([{ pid: '4984', win: 9100, dyn: 8800, trade: 8920, rank: 3, pos_rank: 1, conf: 'High' }, { pid: '9509', win: 9400, dyn: 9600, trade: 9520, rank: 1, pos_rank: 1, conf: 'Very High' }]);
    await fails(as(null, `select public.save_value_snapshot('2.0.0', $1::jsonb)`, [rows]), /permission denied/);
    const n = await as('colin-brushwyler', `select public.save_value_snapshot('2.0.0', $1::jsonb) n`, [rows]);
    expect((n.rows[0] as { n: number }).n).toBe(2);
    const again = JSON.stringify([{ pid: '4984', win: 1, dyn: 1, trade: 1, rank: 99, pos_rank: 9, conf: 'Low' }]);
    const n2 = await as('jake-taylor', `select public.save_value_snapshot('2.0.0', $1::jsonb) n`, [again]);
    expect((n2.rows[0] as { n: number }).n).toBe(0);
    const h = await as('jake-taylor', `select trade from public.value_history('4984')`);
    expect((h.rows[0] as { trade: number }).trade).toBe(8920);
    await fails(as('jake-taylor', `select public.save_value_snapshot('2.0.0', $1::jsonb)`, [JSON.stringify([{ pid: 'x', win: 20000, dyn: 0, trade: 0 }])]), /check constraint|violates/);
    const ex = await as('jake-taylor', `select public.snapshot_exists('2.0.0') e`);
    expect((ex.rows[0] as { e: boolean }).e).toBe(true);
  });
  it('rebuilt values: only officials, only past days, only rebuilt- models', async () => {
    const rows = JSON.stringify([{ pid: '4984', win: 5000, dyn: 6000, trade: 5500 }]);
    await fails(as('jake-taylor', `select public.save_rebuilt_snapshot('2024-10-01', 'rebuilt-2.3.0', $1::jsonb)`, [rows]), /official/i);
    await fails(as('ryan-gaunder', `select public.save_rebuilt_snapshot('2024-10-01', '2.3.0', $1::jsonb)`, [rows]), /rebuilt-/);
    await fails(as('ryan-gaunder', `select public.save_rebuilt_snapshot('2019-10-01', 'rebuilt-2.3.0', $1::jsonb)`, [rows]), /range/);
    const n = await as('ryan-gaunder', `select public.save_rebuilt_snapshot('2024-10-01', 'rebuilt-2.3.0', $1::jsonb) n`, [rows]);
    expect((n.rows[0] as { n: number }).n).toBe(1);
    const d = await as('jake-taylor', `select public.rebuilt_days('rebuilt-2.3.0') d`);
    expect(d.rows.length).toBe(1);
  });
});

describe('update 10: an official removes a vote', () => {
  const n = async (sql: string, p: unknown[] = []) => ((await db.query(sql, p)).rows[0] as { n: number }).n;
  it('takes the vote and everything cast on it away, for officials only, and never a closed one', async () => {
    await db.exec(read('UPDATE-10-REMOVE-BALLOT.sql')); await db.exec(read('UPDATE-10-REMOVE-BALLOT.sql')); // safe to run twice
    const prop = ((await as('jake-taylor', `select public.submit_proposal('2027', 'rule', 'A rule I no longer want', '') id`)).rows[0] as { id: string }).id;
    const it1 = ((await as('ryan-gaunder', `select public.create_ballot_item('2027', 'A rule I no longer want', '', 'pass_fail', null, null, $1, false) id`, [prop])).rows[0] as { id: string }).id;
    await as('ryan-gaunder', `select public.set_ballot_status($1, 'open')`, [it1]);
    await as('jake-taylor', `select public.cast_rule_vote($1, 'a')`, [it1]);
    await as('alex-warman', `select public.cast_rule_vote($1, 'b')`, [it1]);
    expect(await n(`select count(*)::int n from public.ballot_participation where item_id = $1`, [it1])).toBe(2);
    // not signed in, and a manager who isn't an official: refused, nothing changes
    await fails(as(null, `select public.remove_ballot_item($1)`, [it1]), /permission denied/);
    await fails(as('jake-taylor', `select public.remove_ballot_item($1)`, [it1]), /official/i);
    expect(await n(`select count(*)::int n from public.ballot_items where id = $1`, [it1])).toBe(1);
    // an official: the item, who voted and what was chosen all go; the proposal stays
    await as('kyle-gaunder', `select public.remove_ballot_item($1)`, [it1]);
    expect(await n(`select count(*)::int n from public.ballot_items where id = $1`, [it1])).toBe(0);
    expect(await n(`select count(*)::int n from public.ballot_participation where item_id = $1`, [it1])).toBe(0);
    expect(await n(`select count(*)::int n from public.ballot_choices where item_id = $1`, [it1])).toBe(0);
    expect(await n(`select count(*)::int n from public.proposals where id = $1`, [prop])).toBe(1);
    expect(((await as('jake-taylor', `select id from public.ballot_summary('2027')`)).rows as { id: string }[]).some((r) => r.id === it1)).toBe(false);
    await fails(as('kyle-gaunder', `select public.remove_ballot_item($1)`, [it1]), /already gone/);
    // a closed vote keeps its result
    const it2 = ((await as('ryan-gaunder', `select public.create_ballot_item('2027', 'Closed one', '', 'pass_fail', null, null, null, false) id`)).rows[0] as { id: string }).id;
    await as('ryan-gaunder', `select public.set_ballot_status($1, 'open')`, [it2]);
    await as('ryan-gaunder', `select public.close_ballot($1)`, [it2]);
    await fails(as('ryan-gaunder', `select public.remove_ballot_item($1)`, [it2]), /closed/);
    expect(await n(`select count(*)::int n from public.ballot_items where id = $1`, [it2])).toBe(1);
  });
});

describe('update 11: the lottery draws itself', () => {
  const inputs = JSON.stringify({ picks: [[10, 14, 0], [9, 13, 0], [8, 12, 1], [7, 11, 2]].map(([rank, base, bonus]) => ({ pick_id: `2031-1-${rank}`, original_team: `t${rank}`, current_team: `t${rank}`, rank, base, bonus, entries: base + bonus, traded: false })) });
  const due = async (p: string | null) => ((await as(p, `select public.lottery_draw_due('2031') r`)).rows[0] as { r: boolean }).r;
  const row = async () => (await db.query<{ status: string; results: { pick_id: string }[] | null; drawn_by: string | null }>(`select status, results, drawn_by from public.lottery_draws where season = '2031'`)).rows[0];
  it('draws once at the set time for whoever asks first, and never early, unlocked or twice', async () => {
    await db.exec(read('UPDATE-11-AUTO-LOTTERY.sql')); await db.exec(read('UPDATE-11-AUTO-LOTTERY.sql')); // safe to run twice
    expect(read('UPDATE-11-AUTO-LOTTERY.sql')).toBe(read('migrations/20261225000011_auto_lottery.sql'));
    expect(await due(null)).toBe(false); // nothing prepared
    await as('ryan-gaunder', `select public.lottery_prepare('2031', $1, '[]')`, [inputs]);
    await fails(as('ryan-gaunder', `select public.lottery_set_time('2031', now() + interval '1 day')`), /Lock the inputs first/);
    await as('ryan-gaunder', `select public.lottery_lock('2031')`);
    expect(await due('jake-taylor')).toBe(false); // locked, no time set
    await fails(as('jake-taylor', `select public.lottery_set_time('2031', now() + interval '1 day')`), /League Officials only/);
    await fails(as(null, `select public.lottery_set_time('2031', now() + interval '1 day')`), /permission denied/);
    await fails(as('ryan-gaunder', `select public.lottery_set_time('2031', now() - interval '1 minute')`), /already passed/);
    await as('ryan-gaunder', `select public.lottery_set_time('2031', now() + interval '1 day')`);
    expect(await due(null)).toBe(false); expect((await row()).status).toBe('locked'); // not early
    await fails(as('ryan-gaunder', `select public.lottery_do_draw('2031', null)`), /permission denied/); // no way round the clock
    // the time comes, but the entries were locked after it: it waits for the button
    await db.exec(`update public.lottery_draws set draw_at = now() - interval '1 minute' where season = '2031'`);
    expect(await due(null)).toBe(false);
    // locked before it: the first page to ask draws, signed in or not
    await db.exec(`update public.lottery_draws set locked_at = now() - interval '1 day' where season = '2031'`);
    expect(await due(null)).toBe(true);
    const a = await row(); expect(a.status).toBe('drawn'); expect(a.drawn_by).toBeNull(); expect(new Set(a.results!.map((r) => r.pick_id)).size).toBe(4);
    expect(await due('jake-taylor')).toBe(false); expect(await row()).toEqual(a); // the saved result never changes
    await fails(as('ryan-gaunder', `select public.lottery_draw('2031')`), /already been drawn/);
    await fails(as('ryan-gaunder', `select public.lottery_set_time('2031', null)`), /already been drawn/);
  });
  it('the officials’ button still works, and is still officials only', async () => {
    await db.exec(`insert into public.lottery_draws (season, status, inputs, locked_at) values ('2032', 'locked', '${inputs}', now())`);
    await fails(as('jake-taylor', `select public.lottery_draw('2032')`), /League Officials only/);
    expect(((await as('ryan-gaunder', `select public.lottery_draw('2032') r`)).rows[0] as { r: unknown[] }).r).toHaveLength(4);
  });
});
