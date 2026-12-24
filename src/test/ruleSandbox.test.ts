import { describe, expect, it } from 'vitest';
import { ALL_RULES, flips, MAX_CHANGES, moreText, parseMore, ruleGroup, ruleLabel, sandbox, usable, RULE_GROUPS, noEffect } from '../lib/sandbox';

const raw = { 1: [{ roster_id: 1, matchup_id: 1, starters: ['a'], players: ['a'] }, { roster_id: 2, matchup_id: 1, starters: ['b'], players: ['b'] }] } as never;
const stats = new Map([[1, [{ player_id: 'a', stats: { rec: 10, rec_yd: 50 } }, { player_id: 'b', stats: { rush_yd: 100, rush_td: 1, rec_fd: 2 } }]]]) as never;
const scoring = { rec: 0, rec_yd: 0.1, rush_yd: 0.1, rush_td: 6 };

describe('rule sandbox: stacked scoring changes', () => {
  it('one change, then two together, then one the league does not use today', () => {
    const one = sandbox(raw, stats, scoring, 'rec', 1, [1]);
    expect([one[0].cur, one[0].test]).toEqual([[5, 16], [15, 16]]); // a full point per catch isn't enough on its own
    const two = sandbox(raw, stats, scoring, 'rec', 1, [1], { rush_td: 4 });
    expect(two[0].test).toEqual([15, 14]); // with touchdowns cut to four as well, the result flips
    expect(flips(two)).toHaveLength(1);
    expect(flips(one)).toHaveLength(0);
    const unused = sandbox(raw, stats, scoring, 'rec', 1, [1], { rec_fd: 1 });
    expect(unused[0].test).toEqual([15, 18]); // receiving first downs are worth nothing today; here they count one each
  });
  it('the address holds at most four changes after the first, and drops anything it cannot read', () => {
    expect(parseMore('rec:1,pass_td:6,bad,x:y,rush_td:4')).toEqual([['rec', 1], ['pass_td', 6], ['rush_td', 4]]);
    expect(parseMore('a:1,b:2,c:3,d:4,e:5,f:6')).toHaveLength(MAX_CHANGES - 1);
    expect(moreText([['rec', 0.5], ['pass_td', 6]])).toBe('rec:0.5,pass_td:6');
    expect(parseMore(null)).toEqual([]);
  });
  it('offers the scoring settings Sleeper has, not only the ones in use', () => { expect(ALL_RULES()).toEqual(expect.arrayContaining(['rec_fd', 'bonus_rush_yd_100', 'pass_cmp', 'kr_yd'])); });
  it('names every scoring option in Sleeper, under Sleeper’s headings and in its order (4.4)', () => {
    // every key in the league's own Sleeper settings, 2022 to 2026, the individual-defender ones included
    const league = ['pass_td_50p', 'rec_td_50p', 'rush_td_50p', 'fgm_yds', 'def_st_ff', 'def_st_fum_rec', 'pass_yd', 'rec', 'fum_lost', 'pts_allow_0', 'yds_allow_550p', 'st_td', 'idp_def_td', 'idp_ff', 'idp_fum_rec', 'idp_int', 'idp_sack'];
    expect(ALL_RULES()).toEqual(expect.arrayContaining(league)); for (const k of league) { expect(ruleLabel(k)).not.toMatch(/_/); expect(ruleGroup(k)).not.toBe('Other'); }
    // the options on Sleeper's screens the 4.3 list was missing
    expect(ALL_RULES()).toEqual(expect.arrayContaining(['tkl', 'tkl_solo', 'tkl_ast', 'blk_kick_ret_yd', 'pts_allow', 'yds_allow', 'def_st_tkl_solo', 'st_tkl_solo', 'fg_ret_yd', 'fgmiss_50_59', 'fgmiss_60p', 'bonus_rush_td_qb', 'idp_tkl', 'idp_pass_def', 'idp_blk_kick']));
    expect(ruleLabel('rec_td_50p')).toBe('50+ yard reception TD bonus'); expect(ruleGroup('bonus_fd_rb')).toBe('Bonuses'); expect(ruleGroup('int_ret_yd')).toBe('Team defense'); expect(ruleGroup('fum_lost')).toBe('Fumbles');
    expect(RULE_GROUPS).toEqual(['Passing', 'Rushing', 'Receiving', 'Kicking', 'Team defense', 'Special teams (team)', 'Special teams (player)', 'Fumbles', 'Bonuses', 'Individual defenders (IDP)']);
    expect(ALL_RULES().slice(0, 3)).toEqual(['pass_yd', 'pass_td', 'pass_fd']); // Sleeper's own order, not the alphabet
    expect(noEffect('idp_sack')).toBe(true); expect(noEffect('sack')).toBe(false); expect(usable('idp_sack')).toBe(true);
    expect(new Set(ALL_RULES()).size).toBe(ALL_RULES().length); expect(ALL_RULES().length).toBeGreaterThanOrEqual(145);
  });
});
