// Author: RAUSHAN KUMAR CHAUDHARY
import { appTimeZone } from '@/lib/app-time-zone';

/** '1.8 GB', '600 MB' — sizes in the RAID, ZFS and Btrfs panels. */
export const poolSize = (b: number) => (b >= 1024 ** 4 ? `${(b / 1024 ** 4).toFixed(2)} TB` : b >= 1024 ** 3 ? `${(b / 1024 ** 3).toFixed(1)} GB` : b >= 1024 ** 2 ? `${Math.round(b / 1024 ** 2)} MB` : `${Math.round(b / 1024)} KB`);

/** '5 Oct 2026, 14:02' in the profile's time zone. */
export const poolDate = (iso: string) => new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: appTimeZone() }).format(new Date(iso));

/** Errors the user dismissed themselves (the password prompt) are not reported. */
export const reportTo = (setError: (m: string) => void, fallback: string) => (e: Error) => {
  if (e.message !== 'Cancelled') setError(e.message || fallback);
};

export const SELECT = 'h-[1.85rem] rounded-[0.35rem] border border-line bg-panel-2 px-[0.5rem] text-[0.74rem] text-white';
export const INPUT = 'h-[1.85rem] rounded-[0.35rem] border border-line bg-panel-2 px-[0.55rem] text-[0.74rem] text-white placeholder:text-subtle';
