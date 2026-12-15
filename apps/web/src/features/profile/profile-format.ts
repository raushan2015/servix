// Author: RAUSHAN KUMAR CHAUDHARY
import type { MePreferences } from '@servix/types';

export { LANGUAGES } from '@/lib/i18n/languages';

export const TIMEZONES = ['Asia/Tokyo', 'Asia/Kathmandu', 'Asia/Kolkata', 'Asia/Singapore', 'Europe/London', 'Europe/Berlin', 'America/New_York', 'America/Los_Angeles', 'UTC'];

/** "Asia/Tokyo" → "(UTC+09:00) Tokyo" */
export function timezoneLabel(tz: string | null | undefined): string {
  if (!tz) return '—';
  const offset =
    new Intl.DateTimeFormat('en-US', { timeZone: tz, timeZoneName: 'longOffset' }).formatToParts(new Date()).find((p) => p.type === 'timeZoneName')?.value ?? 'GMT';
  const city = tz.split('/').pop()!.replace(/_/g, ' ');
  return `(${offset === 'GMT' ? 'UTC+00:00' : offset.replace('GMT', 'UTC')}) ${city}`;
}

/** "Ichihara, Chiba, Japan" → "Ichihara, Japan" (hero line). */
export function shortLocation(location: string | null | undefined): string {
  const parts = (location ?? '').split(',').map((p) => p.trim()).filter(Boolean);
  return parts.length > 2 ? `${parts[0]}, ${parts.at(-1)}` : parts.join(', ');
}

type Fmt = NonNullable<MePreferences['dateFormat']>;

/** Date in the user's preferred format and timezone. */
export function formatDate(iso: string, fmt: Fmt = 'MMM d, yyyy', timeZone?: string | null): string {
  const tz = timeZone ?? undefined;
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', { timeZone: tz, year: 'numeric', month: fmt === 'MMM d, yyyy' ? 'short' : '2-digit', day: fmt === 'MMM d, yyyy' ? 'numeric' : '2-digit' })
      .formatToParts(new Date(iso))
      .map((p) => [p.type, p.value]),
  );
  if (fmt === 'yyyy-MM-dd') return `${parts.year}-${parts.month}-${parts.day}`;
  if (fmt === 'dd/MM/yyyy') return `${parts.day}/${parts.month}/${parts.year}`;
  return `${parts.month} ${parts.day}, ${parts.year}`;
}

export function formatDateTime(iso: string, fmt?: Fmt, timeZone?: string | null): string {
  const time = new Intl.DateTimeFormat('en-GB', { timeZone: timeZone ?? undefined, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(iso));
  return `${formatDate(iso, fmt, timeZone)} ${time}`;
}

/** "2 hours ago", "45 days ago" */
export function longAgo(iso: string, now = Date.now()): string {
  const s = Math.max(0, (now - new Date(iso).getTime()) / 1000);
  const unit = (n: number, u: string) => `${n} ${u}${n === 1 ? '' : 's'} ago`;
  if (s < 60) return 'just now';
  if (s < 3600) return unit(Math.round(s / 60), 'minute');
  if (s < 86_400) return unit(Math.round(s / 3600), 'hour');
  return unit(Math.round(s / 86_400), 'day');
}
