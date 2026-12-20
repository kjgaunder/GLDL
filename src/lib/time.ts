import { LEAGUE_TZ } from '../data/league';

// Offset (minutes) of a time zone at a given UTC instant.
function tzOffset(date: Date, tz: string): number {
  const f = new Intl.DateTimeFormat('en-US', {
    timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
  const parts = Object.fromEntries(f.formatToParts(date).map((p) => [p.type, p.value]));
  const asUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second);
  return (asUtc - date.getTime()) / 60000;
}

/** Wall-clock time in the league time zone -> Date. '2027-08-01', '23:59' */
export function etToDate(ymd: string, hm = '00:00', tz = LEAGUE_TZ): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  const [h, mi] = hm.split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, h, mi);
  let off = tzOffset(new Date(guess), tz);
  let t = guess - off * 60000;
  const off2 = tzOffset(new Date(t), tz);
  if (off2 !== off) { off = off2; t = guess - off * 60000; }
  return new Date(t);
}

export function fmtDate(d: Date, opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric', year: 'numeric' }) {
  return new Intl.DateTimeFormat('en-US', { timeZone: LEAGUE_TZ, ...opts }).format(d);
}
export function fmtTime(d: Date) {
  return new Intl.DateTimeFormat('en-US', { timeZone: LEAGUE_TZ, hour: 'numeric', minute: '2-digit' }).format(d).replace(':00', '');
}
export function ymdET(d: Date) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: LEAGUE_TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d);
}
export function addDays(ymd: string, n: number) {
  const [y, m, d] = ymd.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return t.toISOString().slice(0, 10);
}
export function weekday(ymd: string) {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=Sun
}

export function relTime(from: Date, to: Date) {
  const s = Math.round((to.getTime() - from.getTime()) / 1000);
  const a = Math.abs(s);
  if (a < 10) return 'just now';
  const unit = a < 60 ? [a, 'sec'] : a < 3600 ? [Math.round(a / 60), 'min'] : a < 86400 ? [Math.round(a / 3600), 'hr'] : [Math.round(a / 86400), 'day'];
  const label = `${unit[0]} ${unit[1]}${unit[0] === 1 || unit[1] === 'sec' || unit[1] === 'min' || unit[1] === 'hr' ? '' : 's'}`;
  return s >= 0 ? `in ${label}` : `${label} ago`;
}

/** "Sunday, February 14, 2027 at 6:00 PM ET" — the one long format used anywhere a date is being edited. */
export function fmtLong(d: Date) {
  const day = new Intl.DateTimeFormat('en-US', { timeZone: LEAGUE_TZ, weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).format(d);
  const t = new Intl.DateTimeFormat('en-US', { timeZone: LEAGUE_TZ, hour: 'numeric', minute: '2-digit' }).format(d);
  return `${day} at ${t} ET`;
}
/** Same for a wall-clock date and optional time in Eastern. */
export function fmtLongET(ymd: string | null | undefined, hm?: string | null) {
  if (!ymd) return 'No date set';
  if (!hm) return `${new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).format(new Date(`${ymd}T12:00:00Z`))} (no time)`;
  return fmtLong(etToDate(ymd, hm.slice(0, 5)));
}
/** ISO instant -> value for <input type="datetime-local"> in Eastern time, whatever the device's zone. */
export function toEtInput(iso?: string | null) {
  if (!iso) return '';
  const d = new Date(iso);
  const hm = new Intl.DateTimeFormat('en-GB', { timeZone: LEAGUE_TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d);
  return `${ymdET(d)}T${hm}`;
}
/** <input type="datetime-local"> value read as Eastern time -> ISO instant. */
export function fromEtInput(v: string) {
  const [ymd, hm] = v.split('T');
  return etToDate(ymd, hm || '00:00').toISOString();
}
