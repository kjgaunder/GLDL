// Position filters shared by the player tables (4.3). FLEX is the league's flex spot (RB, WR, TE); SUPERFLEX adds QB.
// SUPERFLEX is only offered on tables that also list kickers and defenses: on a table of QB, RB, WR and TE alone it
// would be the same as All.
export const FLEX = ['RB', 'WR', 'TE'], SUPERFLEX = ['QB', 'RB', 'WR', 'TE'];
export const isGroup = (f: string) => f === 'FLEX' || f === 'SUPERFLEX';
export const posMatch = (filter: string, pos: string) => filter === 'All' || filter === 'ALL' || (filter === 'FLEX' ? FLEX.includes(pos) : filter === 'SUPERFLEX' ? SUPERFLEX.includes(pos) : pos === filter);
