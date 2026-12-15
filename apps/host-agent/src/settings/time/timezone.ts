// Author: RAUSHAN KUMAR CHAUDHARY
import { hostCmd, hostCmdOk } from '../../host-cmd.js';
import { hostHasSystemd, hostRead, hostStat, hostWrite } from '../../host-fs.js';
import { forgetTimeZone, hostTimeZone } from '../../host-time.js';
import { bad } from '../../http.js';
import { setIdent } from '../unraid.js';

const ZONE = /^[A-Za-z][A-Za-z0-9_+-]*(\/[A-Za-z0-9_+-]+){0,2}$/;

let zones: { at: number; list: string[] } | null = null;

/** Time zones this host has zone files for (Alpine without tzdata has only UTC). */
export async function listTimeZones(): Promise<string[]> {
  if (zones && Date.now() - zones.at < 3_600_000) return zones.list;
  // The host's own zone table has today's names (Asia/Kolkata, Europe/Kyiv); Node's list still says Asia/Calcutta, Europe/Kiev.
  const tab = ((await hostRead('/usr/share/zoneinfo/zone.tab')) ?? (await hostRead('/usr/share/zoneinfo/tzdata/zone.tab')) ?? '').split('\n').filter((l) => l && !l.startsWith('#')).map((l) => l.split('\t')[2] ?? '').filter((z) => ZONE.test(z));
  const all = [...new Set(['UTC', ...(tab.length ? tab.sort() : Intl.supportedValuesOf('timeZone'))])];
  const present = await Promise.all(all.map(async (z) => ((await hostStat(`/usr/share/zoneinfo/${z}`)) ? z : null)));
  let list = present.filter((z): z is string => !!z);
  if (!list.length) list = ['UTC'];
  zones = { at: Date.now(), list };
  return list;
}

/** "+09:00" for a zone at this moment. */
export function utcOffset(zone: string, at = new Date()): string {
  const name = new Intl.DateTimeFormat('en-US', { timeZone: zone, timeZoneName: 'longOffset' }).formatToParts(at).find((p) => p.type === 'timeZoneName')?.value ?? 'GMT';
  return name === 'GMT' ? '+00:00' : name.replace('GMT', '');
}

export async function setTimeZone(v: unknown): Promise<{ ok: true }> {
  const zone = typeof v === 'string' ? v : '';
  // Older names (Asia/Calcutta) are not listed but still have a zone file.
  if (!(await listTimeZones()).includes(zone) && !(ZONE.test(zone) && (await hostStat(`/usr/share/zoneinfo/${zone}`))?.dir === false)) throw bad('INVALID_TIMEZONE', 'Unknown time zone');
  const viaSystemd = (await hostHasSystemd()) && (await hostCmd(['timedatectl', 'set-timezone', zone], 30_000)).code === 0;
  if (!viaSystemd) {
    await hostCmdOk(['ln', '-sf', `/usr/share/zoneinfo/${zone}`, '/etc/localtime']);
    // Debian/Ubuntu and Alpine also keep the name in /etc/timezone.
    if (await hostStat('/etc/timezone')) await hostWrite('/etc/timezone', `${zone}\n`);
  }
  await setIdent({ timeZone: zone });
  forgetTimeZone();
  await hostTimeZone();
  return { ok: true };
}
