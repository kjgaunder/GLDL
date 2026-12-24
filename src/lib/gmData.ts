// The saved results of the data job's look back at decisions, injuries, nemeses and schedules, as hooks. Each file loads
// once per visit, only on a page that uses it, and every page reads the same numbers.
import { useAsync } from './hooks';
import { sharedTitle } from './coChamps';
import { dataFile } from './nflData';
import type { GmFile } from './gm';
import type { League, Regret } from './regret';
import type { Rebuilt } from './rebuilt';
import type { TaxFile } from './injuryTax';
import type { NemesisFile } from './nemesis';
import type { Universe } from './universe';
import type { AgingFile } from './aging';
import type { Discovery } from './discover';
import { teamPeopleLabel, shortName, personName } from './model';

export interface RegretFile { v: 1; built: string; valued: string; week: { season: string; week: number }; list: Regret[]; league: League }
export interface RebuiltFile { v: 1; built: string; valued: string; week: { season: string; week: number }; teams: Rebuilt[] }
export interface ValueFile { v: 1; built: string; valued: string; months: string[]; p: Record<string, number[]> }
const file = <T,>(name: string) => () => useAsync(() => dataFile<T>(name), [name]);
export const useGm = file<GmFile & { valued: string }>('gm.json');
export const useRegrets = file<RegretFile>('regrets.json');
export const useRebuilt = file<RebuiltFile>('rebuilt.json');
// a co-champion won the title: the replay only knows the final's winner, so the saved file is corrected as it is read
const withCoChamps = (f: TaxFile | null): TaxFile | null => { if (f) for (const S of f.seasons) for (const t of S.teams) if (sharedTitle(S.season, t.rid) && t.real.title === false) t.real.title = true; return f; };
const injuriesRaw = file<TaxFile>('injuries.json');
export const useInjuries = (): ReturnType<typeof injuriesRaw> => { const q = injuriesRaw(); if (q.data) withCoChamps(q.data); return q; };
export const useNemeses = file<NemesisFile>('nemesis.json');
export const useInsights = file<{ v: 1; built: string; list: Discovery[] }>('insights.json');
export const useAging = file<AgingFile>('aging.json');
export const useValueHistory = file<ValueFile>('values.json');
export const useUniverse = (season: string | null | undefined) => useAsync(() => (season ? dataFile<Universe>(`universe/${season}.json`) : Promise.resolve(null)), [season]);
export const useUniverses = (seasons: string[]) => useAsync(() => Promise.all(seasons.map((s) => dataFile<Universe>(`universe/${s}.json`))).then((l) => l.filter((x): x is Universe => !!x)), [seasons.join(',')]);

/** A manager's key in these files ("curtis-elliot+josiah-goff") and back. */
export const mKey = (people: readonly string[]) => people.join('+');
export const mPeople = (m: string) => m.split('+');
export const mName = (m: string) => teamPeopleLabel(mPeople(m) as never);
/** Short: "Kyle G.", "Ryan", "Curtis & Josiah" */
export const mShort = (m: string) => { const p = mPeople(m); return p.length > 1 ? p.map((x) => personName(x).split(' ')[0]).join(' & ') : shortName(p[0]); };
const D = (iso: string) => new Date(`${iso.slice(0, 10)}T12:00:00Z`);
export const dayText = (iso: string) => D(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
export const onDay = (ts: number) => new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/New_York' });
export const monthOf = (ts: number) => new Date(ts).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'America/New_York' });
