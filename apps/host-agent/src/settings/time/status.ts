// Author: RAUSHAN KUMAR CHAUDHARY
import type { TimeSettings } from '@servix/types';
import { read } from '../../fs-util.js';
import { hostTimeZone } from '../../host-time.js';
import { ntpDriver } from './ntp.js';
import { utcOffset } from './timezone.js';

/** Hardware clock from the RTC driver (kept in UTC by Linux). */
async function rtcTime(): Promise<string | null> {
  const [d, t] = await Promise.all([read('/sys/class/rtc/rtc0/date'), read('/sys/class/rtc/rtc0/time')]);
  if (!d || !t) return null;
  const at = new Date(`${d}T${t}Z`);
  return Number.isNaN(at.getTime()) ? null : at.toISOString();
}

export async function timeSettings(): Promise<TimeSettings> {
  const [zone, d, rtc] = await Promise.all([hostTimeZone(), ntpDriver(), rtcTime()]);
  const [servers, status, configPath] = d ? await Promise.all([d.servers(), d.status(), d.configPath()]) : [{ servers: [], defaults: [] }, null, null];
  return {
    now: new Date().toISOString(),
    timeZone: zone,
    utcOffset: utcOffset(zone),
    ntpService: d?.service ?? null,
    ntpEnabled: status?.enabled ?? null,
    synchronized: status?.synchronized ?? null,
    servers: servers.servers,
    defaultServers: servers.defaults,
    lastSync: status?.lastSync ?? null,
    lastDelayMs: status?.delayMs ?? null,
    offsetMs: status?.offsetMs ?? null,
    rtc,
    configPath,
  };
}
