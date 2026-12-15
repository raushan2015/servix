// Author: RAUSHAN KUMAR CHAUDHARY
/**
 * One time zone for every date the app prints: the signed-in user's profile
 * time zone. The server renders pages in its own zone (UTC in a container) and
 * the browser in the visitor's, so the same timestamp came out as two
 * different texts and React reported a hydration mismatch on every page that
 * shows a time. With the zone fixed on both sides the texts are identical.
 *
 * Works by giving `toLocaleString`, `toLocaleDateString` and
 * `toLocaleTimeString` a default `timeZone` (an explicit one still wins).
 * Import this module once on the server and once in the browser.
 */
type G = typeof globalThis & { __APP_TZ__?: string; __APP_TZ_PATCHED__?: boolean };
const g = globalThis as G;

const valid = (tz: string | null | undefined): tz is string => {
  if (!tz) return false;
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
};

/** Server: call while rendering the request. Browser: components/shell/app-time-zone sets the same value before the page renders. */
export function setAppTimeZone(tz: string | null | undefined) {
  g.__APP_TZ__ = valid(tz) ? tz : undefined;
}

export const appTimeZone = () => g.__APP_TZ__;


if (!g.__APP_TZ_PATCHED__) {
  g.__APP_TZ_PATCHED__ = true;
  for (const name of ['toLocaleString', 'toLocaleDateString', 'toLocaleTimeString'] as const) {
    const original = Date.prototype[name] as (this: Date, locales?: Intl.LocalesArgument, options?: Intl.DateTimeFormatOptions) => string;
    Date.prototype[name] = function (this: Date, locales?: Intl.LocalesArgument, options?: Intl.DateTimeFormatOptions) {
      const tz = g.__APP_TZ__;
      return original.call(this, locales, tz && !options?.timeZone ? { ...options, timeZone: tz } : options);
    };
  }
}
