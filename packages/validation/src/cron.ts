// Author: RAUSHAN KUMAR CHAUDHARY
/**
 * Cron expressions (5 fields, Vixie/cronie semantics) — parsed the same way in
 * the browser (schedule editor), the API (validation) and the host agent
 * (next run). Wall-clock only: callers map to and from a time zone.
 */

export const CRON_MACROS: Record<string, string> = {
  '@yearly': '0 0 1 1 *',
  '@annually': '0 0 1 1 *',
  '@monthly': '0 0 1 * *',
  '@weekly': '0 0 * * 0',
  '@daily': '0 0 * * *',
  '@midnight': '0 0 * * *',
  '@hourly': '0 * * * *',
};

export type CronFieldKey = 'minute' | 'hour' | 'day' | 'month' | 'weekday';

const RANGES: Record<CronFieldKey, [number, number]> = { minute: [0, 59], hour: [0, 23], day: [1, 31], month: [1, 12], weekday: [0, 7] };
const NAMES: Partial<Record<CronFieldKey, string[]>> = {
  month: ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'],
  weekday: ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'],
};
export const CRON_FIELDS: CronFieldKey[] = ['minute', 'hour', 'day', 'month', 'weekday'];

export interface CronSchedule {
  /** "@reboot" runs once at startup and has no next time. */
  reboot: boolean;
  fields: Record<CronFieldKey, { any: boolean; values: Set<number> }>;
}

function value(key: CronFieldKey, s: string): number {
  const names = NAMES[key];
  const byName = names ? names.indexOf(s.toLowerCase()) : -1;
  const n = byName >= 0 ? byName + (key === 'month' ? 1 : 0) : /^\d+$/.test(s) ? Number(s) : NaN;
  const [lo, hi] = RANGES[key];
  if (!Number.isInteger(n) || n < lo || n > hi) throw new Error(`${key}: "${s}" is out of range ${lo}–${hi}`);
  return n;
}

function field(key: CronFieldKey, raw: string): { any: boolean; values: Set<number> } {
  const [lo, hi] = RANGES[key];
  const values = new Set<number>();
  for (const part of raw.split(',')) {
    const [range = '', stepRaw] = part.split('/');
    const step = stepRaw == null ? 1 : Number(stepRaw);
    if (!Number.isInteger(step) || step < 1) throw new Error(`${key}: bad step "${stepRaw}"`);
    let from: number;
    let to: number;
    if (range === '*') [from, to] = [lo, key === 'weekday' ? 6 : hi];
    else if (range.includes('-')) {
      const [a = '', b = ''] = range.split('-');
      [from, to] = [value(key, a), value(key, b)];
      if (from > to) throw new Error(`${key}: range "${range}" is reversed`);
    } else {
      from = value(key, range);
      to = stepRaw == null ? from : key === 'weekday' ? 6 : hi;
    }
    for (let v = from; v <= to; v += step) values.add(key === 'weekday' && v === 7 ? 0 : v);
  }
  return { any: raw === '*', values };
}

/** Parse, or throw an Error whose message says what is wrong. */
export function parseCron(expr: string): CronSchedule {
  const e = expr.trim().replace(/\s+/g, ' ');
  if (e === '@reboot') return { reboot: true, fields: Object.fromEntries(CRON_FIELDS.map((k) => [k, { any: true, values: new Set<number>() }])) as CronSchedule['fields'] };
  const parts = (CRON_MACROS[e] ?? e).split(' ');
  if (parts.length !== 5) throw new Error('A schedule has 5 fields: minute hour day month weekday');
  const fields = {} as CronSchedule['fields'];
  CRON_FIELDS.forEach((k, i) => (fields[k] = field(k, parts[i]!)));
  return { reboot: false, fields };
}

export function isValidCron(expr: string): boolean {
  try {
    parseCron(expr);
    return true;
  } catch {
    return false;
  }
}

/** Day-of-month and weekday both restricted → either may match (Vixie cron). */
function dayMatches(s: CronSchedule, day: number, weekday: number): boolean {
  const d = s.fields.day;
  const w = s.fields.weekday;
  if (d.any && w.any) return true;
  if (d.any) return w.values.has(weekday);
  if (w.any) return d.values.has(day);
  return d.values.has(day) || w.values.has(weekday);
}

export interface Wall {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
}

/**
 * Next wall-clock minute strictly after `after` that the schedule fires
 * (searches up to ~4 years; null for @reboot or impossible dates like Feb 30).
 */
export function nextCronWall(s: CronSchedule, after: Wall): Wall | null {
  if (s.reboot) return null;
  const f = s.fields;
  // Walk in UTC arithmetic over the wall clock; the caller owns the zone.
  let t = Date.UTC(after.year, after.month - 1, after.day, after.hour, after.minute) + 60_000;
  const end = t + 4 * 366 * 86_400_000;
  while (t < end) {
    const d = new Date(t);
    const [mo, day, wd, h, mi] = [d.getUTCMonth() + 1, d.getUTCDate(), d.getUTCDay(), d.getUTCHours(), d.getUTCMinutes()];
    if (!f.month.values.has(mo)) {
      t = Date.UTC(d.getUTCFullYear(), mo, 1);
      continue;
    }
    if (!dayMatches(s, day, wd)) {
      t = Date.UTC(d.getUTCFullYear(), mo - 1, day + 1);
      continue;
    }
    if (!f.hour.values.has(h)) {
      t = Date.UTC(d.getUTCFullYear(), mo - 1, day, h + 1);
      continue;
    }
    if (!f.minute.values.has(mi)) {
      t += 60_000;
      continue;
    }
    return { year: d.getUTCFullYear(), month: mo, day, hour: h, minute: mi };
  }
  return null;
}

const pad = (n: number) => String(n).padStart(2, '0');
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** Caption under one field of the schedule editor: "At minute 0", "Every day", "Every 15 minutes". */
export function describeCronField(key: CronFieldKey, raw: string): string {
  const r = raw.trim();
  const unit = { minute: 'minute', hour: 'hour', day: 'day', month: 'month', weekday: 'day' }[key];
  if (r === '*') return `Every ${unit}`;
  const step = /^\*\/(\d+)$/.exec(r);
  if (step) return `Every ${step[1]} ${unit}s`;
  try {
    const { values } = field(key, r);
    const list = [...values].sort((a, b) => a - b);
    const name = (v: number) => (key === 'weekday' ? WEEKDAYS[v]!.slice(0, 3) : key === 'month' ? MONTHS[v - 1]!.slice(0, 3) : String(v));
    const shown = list.length > 4 ? `${list.slice(0, 3).map(name).join(', ')}…` : list.map(name).join(', ');
    return key === 'weekday' ? `On ${shown}` : key === 'month' ? `In ${shown}` : `At ${key === 'day' ? 'day' : key} ${shown}`;
  } catch (e) {
    return e instanceof Error ? e.message : 'Invalid';
  }
}

/** One-line summary: "At 02:00 every day", "Every 15 minutes", "At 03:00 on Sunday". */
export function describeCron(expr: string): string {
  let s: CronSchedule;
  try {
    s = parseCron(expr);
  } catch (e) {
    return e instanceof Error ? e.message : 'Invalid schedule';
  }
  if (s.reboot) return 'At every system start';
  const [mi, h, d, mo, w] = (CRON_MACROS[expr.trim()] ?? expr.trim()).split(/\s+/) as [string, string, string, string, string];
  const single = (x: string) => /^\d+$/.test(x);
  let when: string;
  if (single(mi) && single(h)) when = `At ${pad(+h)}:${pad(+mi)}`;
  else if (/^\*\/\d+$/.test(mi) && h === '*') when = `Every ${mi.slice(2)} minutes`;
  else if (mi === '*' && h === '*') when = 'Every minute';
  else if (single(mi) && h === '*') when = `At minute ${mi} of every hour`;
  else if (single(mi) && /^\*\/\d+$/.test(h)) when = `At minute ${mi} every ${h.slice(2)} hours`;
  else when = `${describeCronField('minute', mi)}, ${describeCronField('hour', h).toLowerCase()}`;
  const days = d === '*' && w === '*' ? (mo === '*' && /^At \d/.test(when) ? ' every day' : '') : d !== '*' && w === '*' ? ` on day ${d} of the month` : d === '*' ? ` ${describeCronField('weekday', w).replace(/^On/, 'on')}` : ` on day ${d} or ${describeCronField('weekday', w).replace(/^On /, '')}`;
  const months = mo === '*' ? '' : ` ${describeCronField('month', mo).replace(/^In/, 'in')}`;
  return `${when}${days}${months}`;
}

export const CRON_PRESETS: { label: string; expr: string }[] = [
  { label: 'Every 5 minutes', expr: '*/5 * * * *' },
  { label: 'Every 15 minutes', expr: '*/15 * * * *' },
  { label: 'Hourly', expr: '0 * * * *' },
  { label: 'Every 6 hours', expr: '0 */6 * * *' },
  { label: 'Daily at midnight', expr: '0 0 * * *' },
  { label: 'Daily at 02:00', expr: '0 2 * * *' },
  { label: 'Weekly (Sunday 03:00)', expr: '0 3 * * 0' },
  { label: 'Monthly (1st, 04:00)', expr: '0 4 1 * *' },
  { label: 'At system start', expr: '@reboot' },
];
