// Game day weather. Kickoff times and venues from ESPN's public scoreboard (unofficial, may change),
// with Sleeper's game dates as the backup. Forecasts from Open-Meteo, with the US National Weather Service
// as the backup. Stadium list: home stadium, location and roof for every NFL team.

export interface Stadium { name: string; city: string; lat: number; lon: number; roof: 'open' | 'dome' | 'retractable' }
export const STADIUMS: Record<string, Stadium> = {
  ARI: { name: 'State Farm Stadium', city: 'Glendale, AZ', lat: 33.5276, lon: -112.2626, roof: 'retractable' },
  ATL: { name: 'Mercedes-Benz Stadium', city: 'Atlanta, GA', lat: 33.7554, lon: -84.4008, roof: 'retractable' },
  BAL: { name: 'M&T Bank Stadium', city: 'Baltimore, MD', lat: 39.278, lon: -76.6227, roof: 'open' },
  BUF: { name: 'Highmark Stadium', city: 'Orchard Park, NY', lat: 42.7738, lon: -78.787, roof: 'open' },
  CAR: { name: 'Bank of America Stadium', city: 'Charlotte, NC', lat: 35.2258, lon: -80.8528, roof: 'open' },
  CHI: { name: 'Soldier Field', city: 'Chicago, IL', lat: 41.8623, lon: -87.6167, roof: 'open' },
  CIN: { name: 'Paycor Stadium', city: 'Cincinnati, OH', lat: 39.0954, lon: -84.516, roof: 'open' },
  CLE: { name: 'Huntington Bank Field', city: 'Cleveland, OH', lat: 41.5061, lon: -81.6995, roof: 'open' },
  DAL: { name: 'AT&T Stadium', city: 'Arlington, TX', lat: 32.7473, lon: -97.0945, roof: 'retractable' },
  DEN: { name: 'Empower Field at Mile High', city: 'Denver, CO', lat: 39.7439, lon: -105.0201, roof: 'open' },
  DET: { name: 'Ford Field', city: 'Detroit, MI', lat: 42.34, lon: -83.0456, roof: 'dome' },
  GB: { name: 'Lambeau Field', city: 'Green Bay, WI', lat: 44.5013, lon: -88.0622, roof: 'open' },
  HOU: { name: 'NRG Stadium', city: 'Houston, TX', lat: 29.6847, lon: -95.4107, roof: 'retractable' },
  IND: { name: 'Lucas Oil Stadium', city: 'Indianapolis, IN', lat: 39.7601, lon: -86.1639, roof: 'retractable' },
  JAX: { name: 'EverBank Stadium', city: 'Jacksonville, FL', lat: 30.3239, lon: -81.6373, roof: 'open' },
  KC: { name: 'GEHA Field at Arrowhead', city: 'Kansas City, MO', lat: 39.0489, lon: -94.4839, roof: 'open' },
  LV: { name: 'Allegiant Stadium', city: 'Las Vegas, NV', lat: 36.0909, lon: -115.1833, roof: 'dome' },
  LAC: { name: 'SoFi Stadium', city: 'Inglewood, CA', lat: 33.9535, lon: -118.3392, roof: 'dome' },
  LAR: { name: 'SoFi Stadium', city: 'Inglewood, CA', lat: 33.9535, lon: -118.3392, roof: 'dome' },
  MIA: { name: 'Hard Rock Stadium', city: 'Miami Gardens, FL', lat: 25.958, lon: -80.2389, roof: 'open' },
  MIN: { name: 'U.S. Bank Stadium', city: 'Minneapolis, MN', lat: 44.9737, lon: -93.2575, roof: 'dome' },
  NE: { name: 'Gillette Stadium', city: 'Foxborough, MA', lat: 42.0909, lon: -71.2643, roof: 'open' },
  NO: { name: 'Caesars Superdome', city: 'New Orleans, LA', lat: 29.9511, lon: -90.0812, roof: 'dome' },
  NYG: { name: 'MetLife Stadium', city: 'East Rutherford, NJ', lat: 40.8135, lon: -74.0745, roof: 'open' },
  NYJ: { name: 'MetLife Stadium', city: 'East Rutherford, NJ', lat: 40.8135, lon: -74.0745, roof: 'open' },
  PHI: { name: 'Lincoln Financial Field', city: 'Philadelphia, PA', lat: 39.9008, lon: -75.1675, roof: 'open' },
  PIT: { name: 'Acrisure Stadium', city: 'Pittsburgh, PA', lat: 40.4468, lon: -80.0158, roof: 'open' },
  SF: { name: "Levi's Stadium", city: 'Santa Clara, CA', lat: 37.403, lon: -121.97, roof: 'open' },
  SEA: { name: 'Lumen Field', city: 'Seattle, WA', lat: 47.5952, lon: -122.3316, roof: 'open' },
  TB: { name: 'Raymond James Stadium', city: 'Tampa, FL', lat: 27.9759, lon: -82.5033, roof: 'open' },
  TEN: { name: 'Nissan Stadium', city: 'Nashville, TN', lat: 36.1665, lon: -86.7713, roof: 'open' },
  WAS: { name: 'Northwest Stadium', city: 'Landover, MD', lat: 38.9076, lon: -76.8645, roof: 'open' },
};
const ESPN_FIX: Record<string, string> = { WSH: 'WAS', JAC: 'JAX', LA: 'LAR' };
const fixTeam = (t: string) => ESPN_FIX[t] ?? t;

export interface Kick { home: string; away: string; when: string | null; venue?: string; city?: string; indoor?: boolean; source: 'espn' | 'sleeper' }

/** Kickoff times from ESPN; falls back to Sleeper's dates (no time) if ESPN can't be read. */
export async function kickoffs(season: string, week: number, sleeperGames: { week: number; date: string; home: string; away: string }[]): Promise<Kick[]> {
  try {
    const r = await fetch(`https://site.api.espn.com/apis/site/v2/sports/football/nfl/scoreboard?dates=${season}&seasontype=2&week=${week}`);
    if (!r.ok) throw new Error(String(r.status));
    const j = await r.json();
    const out: Kick[] = (j.events ?? []).map((e: { date: string; competitions: { venue?: { fullName?: string; indoor?: boolean; address?: { city?: string; state?: string } }; competitors: { homeAway: string; team: { abbreviation: string } }[] }[] }) => {
      const c = e.competitions[0]; const h = c.competitors.find((x) => x.homeAway === 'home')!; const a = c.competitors.find((x) => x.homeAway === 'away')!;
      return { home: fixTeam(h.team.abbreviation), away: fixTeam(a.team.abbreviation), when: e.date, venue: c.venue?.fullName, city: c.venue?.address ? [c.venue.address.city, c.venue.address.state].filter(Boolean).join(', ') : undefined, indoor: c.venue?.indoor, source: 'espn' as const };
    });
    if (out.length) return out;
    throw new Error('empty');
  } catch {
    return sleeperGames.filter((g) => g.week === week).map((g) => ({ home: g.home, away: g.away, when: g.date ? `${g.date}T18:00:00Z` : null, source: 'sleeper' as const }));
  }
}

export interface Wx { temp: number; wind: number; gust: number; precip: number; code: number; source: 'open-meteo' | 'nws' }

function hourOf(when: string) { const d = new Date(when); return { date: when.slice(0, 10), utcHour: d.getUTCHours() }; }

/** One forecast per game at kickoff (or 1 PM Eastern when the time isn't known). */
export async function forecasts(kicks: Kick[]): Promise<Map<string, Wx>> {
  const out = new Map<string, Wx>();
  const outdoor = kicks.filter((k) => k.when && STADIUMS[k.home] && !isIndoor(k));
  if (!outdoor.length) return out;
  try {
    const lat = outdoor.map((k) => STADIUMS[k.home].lat).join(','), lon = outdoor.map((k) => STADIUMS[k.home].lon).join(',');
    const days = outdoor.map((k) => k.when!.slice(0, 10)).sort();
    const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&hourly=temperature_2m,precipitation_probability,wind_speed_10m,wind_gusts_10m,weather_code&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=UTC&start_date=${days[0]}&end_date=${days[days.length - 1]}`);
    if (!r.ok) throw new Error(String(r.status));
    const j = await r.json(); const arr = Array.isArray(j) ? j : [j];
    outdoor.forEach((k, i) => {
      const h = arr[i]?.hourly; if (!h) return; const { date, utcHour } = hourOf(k.when!);
      const idx = (h.time as string[]).indexOf(`${date}T${String(utcHour).padStart(2, '0')}:00`); if (idx < 0) return;
      // look across the ~3 hours of the game: worst wind and rain, temperature at kickoff
      const span = [idx, idx + 1, idx + 2].filter((x) => x < h.time.length);
      out.set(gameKey(k), { temp: h.temperature_2m[idx], wind: Math.max(...span.map((x) => h.wind_speed_10m[x] ?? 0)), gust: Math.max(...span.map((x) => h.wind_gusts_10m[x] ?? 0)), precip: Math.max(...span.map((x) => h.precipitation_probability[x] ?? 0)), code: h.weather_code[idx], source: 'open-meteo' });
    });
  } catch { /* fall through to the weather service */ }
  for (const k of outdoor) {
    if (out.has(gameKey(k))) continue;
    try {
      const s = STADIUMS[k.home];
      const p = await (await fetch(`https://api.weather.gov/points/${s.lat},${s.lon}`)).json();
      const f = await (await fetch(p.properties.forecastHourly)).json();
      const t = new Date(k.when!).getTime();
      const per = (f.properties.periods as { startTime: string; temperature: number; windSpeed: string; probabilityOfPrecipitation?: { value: number | null }; shortForecast: string }[]).find((x) => Math.abs(new Date(x.startTime).getTime() - t) < 3600_000);
      if (per) { const w = Number(per.windSpeed.match(/\d+/g)?.pop() ?? 0); out.set(gameKey(k), { temp: per.temperature, wind: w, gust: w, precip: per.probabilityOfPrecipitation?.value ?? 0, code: /snow/i.test(per.shortForecast) ? 73 : /rain|shower/i.test(per.shortForecast) ? 63 : 0, source: 'nws' }); }
    } catch { /* no forecast for this game */ }
  }
  return out;
}

export const gameKey = (k: { home: string; away: string }) => `${k.away}@${k.home}`;
export function isIndoor(k: Kick) { if (k.indoor != null) return k.indoor; const s = STADIUMS[k.home]; return !!s && s.roof !== 'open'; }

export type Flag = 'High wind' | 'Snow' | 'Rain' | 'Freezing' | 'Clear' | 'Indoors';
export function flagOf(w: Wx | undefined, indoor: boolean): { flag: Flag | null; score: number } {
  if (indoor) return { flag: 'Indoors', score: 0 };
  if (!w) return { flag: null, score: 0 };
  const snow = [71, 73, 75, 77, 85, 86].includes(w.code) || (w.precip >= 50 && w.temp <= 33);
  let score = 0;
  if (w.wind >= 15) score += (w.wind - 10) * 1.5; if (w.gust >= 25) score += (w.gust - 20);
  if (snow) score += w.precip / 3; else if (w.precip >= 40) score += w.precip / 5;
  if (w.temp <= 25) score += (25 - w.temp) / 2;
  const flag: Flag = w.wind >= 18 || w.gust >= 30 ? 'High wind' : snow && w.precip >= 30 ? 'Snow' : w.precip >= 50 ? 'Rain' : w.temp <= 25 ? 'Freezing' : 'Clear';
  return { flag, score };
}

export function wxLine(w: Wx) {
  const sky = [71, 73, 75, 77, 85, 86].includes(w.code) ? 'Snow' : [51, 53, 55, 61, 63, 65, 80, 81, 82].includes(w.code) ? 'Rain' : [95, 96, 99].includes(w.code) ? 'Storms' : w.code >= 1 && w.code <= 3 ? 'Clouds' : w.code === 0 ? 'Clear' : '';
  return { sky, chance: w.precip };
}
