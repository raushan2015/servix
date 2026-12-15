// Author: RAUSHAN KUMAR CHAUDHARY
/**
 * Calendar math in an IANA timezone. "Today" and "this month" in reports are
 * the organization's local day/month, not UTC.
 */

/**
 * One formatter per time zone, kept: building one costs far more than using
 * it, and reports ask for the local day of every row (a formatter per row
 * took the Analytics page 15 s and gigabytes of memory).
 */
const dayFormats = new Map<string, Intl.DateTimeFormat>();
const partFormats = new Map<string, Intl.DateTimeFormat>();
function kept(cache: Map<string, Intl.DateTimeFormat>, tz: string, make: () => Intl.DateTimeFormat): Intl.DateTimeFormat {
  let f = cache.get(tz);
  // An unknown zone throws here, as before; callers fall back to UTC.
  if (!f) cache.set(tz, (f = make()));
  return f;
}

/** YYYY-MM-DD of `date` in `tz`. */
export function localDate(tz: string, date = new Date()): string {
  try {
    return kept(dayFormats, tz, () => new Intl.DateTimeFormat('en-CA', { timeZone: tz })).format(date);
  } catch {
    return date.toISOString().slice(0, 10);
  }
}

/** Offset of `tz` from UTC at `date`, in ms (e.g. +9h for Asia/Tokyo). */
function offsetMs(tz: string, date: Date): number {
  const parts = Object.fromEntries(
    kept(
      partFormats,
      tz,
      () =>
        new Intl.DateTimeFormat('en-US', {
          timeZone: tz,
          hourCycle: 'h23',
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
    )
      .formatToParts(date)
      .map((p) => [p.type, p.value]),
  );
  const asUtc = Date.UTC(+parts.year!, +parts.month! - 1, +parts.day!, +parts.hour!, +parts.minute!, +parts.second!);
  return asUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/** The UTC instant of local midnight for YYYY-MM-DD in `tz`. */
export function midnightUtc(tz: string, ymd: string): Date {
  const guess = new Date(`${ymd}T00:00:00Z`);
  try {
    return new Date(guess.getTime() - offsetMs(tz, guess));
  } catch {
    return guess;
  }
}

/** Start of today and of this month in `tz`, as UTC instants. */
export function localBounds(tz: string, now = new Date()) {
  const today = localDate(tz, now);
  const monthFirst = `${today.slice(0, 7)}-01`;
  const [y, m] = today.split('-').map(Number) as [number, number];
  const prevMonthFirst = new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 10);
  return {
    today,
    dayStart: midnightUtc(tz, today),
    monthStart: midnightUtc(tz, monthFirst),
    prevMonthStart: midnightUtc(tz, prevMonthFirst),
  };
}

/** Date-only columns are stored as UTC midnight. */
export const dateOnly = (ymd: string) => new Date(`${ymd}T00:00:00Z`);
