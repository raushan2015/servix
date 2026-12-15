// Author: RAUSHAN KUMAR CHAUDHARY
import { readlink } from 'node:fs/promises';
import { host, read } from './fs-util.js';

let cached: { at: number; zone: string } | null = null;

/** After the zone changes on the host. */
export const forgetTimeZone = () => {
  cached = null;
};

const valid = (z: string) => {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: z });
    return true;
  } catch {
    return false;
  }
};

/**
 * The host's IANA time zone (the agent container usually runs in UTC, but
 * syslog timestamps and cron schedules follow the host's local time).
 */
export async function hostTimeZone(): Promise<string> {
  if (cached && Date.now() - cached.at < 300_000) return cached.zone;
  // /etc/localtime is what the C library uses; /etc/timezone (Debian, Alpine) can lag behind it.
  const link = await readlink(host('/etc/localtime')).catch(() => '');
  let zone = /zoneinfo\/(.+)$/.exec(link)?.[1] ?? '';
  if (!zone || !valid(zone)) zone = (await read(host('/etc/timezone')))?.split('\n')[0]?.trim() ?? '';
  if (!zone || !valid(zone)) zone = (/^TZ=?"?([^"\n]+)/m.exec((await read(host('/etc/TZ'))) ?? '')?.[1] ?? 'UTC').trim();
  if (!valid(zone)) zone = 'UTC';
  cached = { at: Date.now(), zone };
  return zone;
}

export interface WallTime {
  year: number;
  month: number; // 1–12
  day: number;
  hour: number;
  minute: number;
  second: number;
  weekday: number; // 0 = Sunday
}

/** Wall-clock parts of an instant in a zone. */
export function wallParts(zone: string, d: Date): WallTime {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric', weekday: 'short' }).formatToParts(d);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '0';
  return { year: +get('year'), month: +get('month'), day: +get('day'), hour: +get('hour'), minute: +get('minute'), second: +get('second'), weekday: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(get('weekday')) };
}

/** The instant a zone's clock shows this wall time (DST gaps resolve forward). */
export function fromWall(zone: string, y: number, mo: number, d: number, h = 0, mi = 0, s = 0): Date {
  const guess = Date.UTC(y, mo - 1, d, h, mi, s);
  let t = guess;
  for (let i = 0; i < 3; i++) {
    const w = wallParts(zone, new Date(t));
    const diff = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second) - guess;
    if (diff === 0) break;
    t -= diff;
  }
  return new Date(t);
}
