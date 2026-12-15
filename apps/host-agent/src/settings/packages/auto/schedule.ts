// Author: RAUSHAN KUMAR CHAUDHARY
import { hostCmd, hostCmdOk } from '../../../host-cmd.js';
import { hostHasSystemd, hostRead, hostStat, hostWrite } from '../../../host-fs.js';

export const MARK = '# Managed by Servix (My Server › Settings › Packages & Updates)';

/** "03:00" + daily/weekly → systemd OnCalendar / cron fields. Pure (tested). */
export function onCalendar(time: string, weekly: boolean): string {
  return `${weekly ? 'Mon ' : ''}*-*-* ${time}:00`;
}
export function cronFields(time: string, weekly: boolean): string {
  const [h, m] = time.split(':').map(Number);
  return `${m} ${h} * * ${weekly ? '1' : '*'}`;
}

/** Time of day from a timer's OnCalendar ("*-*-* 6,18:00", "Mon *-*-* 03:30:00"). Pure (tested). */
export function timeFromCalendar(cal: string): string | null {
  const m = /(\d{1,2})(?:,\d+)*:(\d{2})/.exec(cal);
  return m ? `${m[1]!.padStart(2, '0')}:${m[2]}` : null;
}

/** When a systemd timer fires: our drop-in, else the unit's own OnCalendar. */
export async function timerTime(timer: string): Promise<string | null> {
  const r = await hostCmd(['systemctl', 'cat', timer]);
  const cals = [...r.out.matchAll(/^OnCalendar=(.+)$/gm)].map((m) => m[1]!.trim()).filter(Boolean);
  return cals.length ? timeFromCalendar(cals[cals.length - 1]!) : null;
}

/** Point a systemd timer at a time of day (drop-in; no random delay) and switch it on. */
export async function setTimer(timer: string, time: string, weekly: boolean, on: boolean) {
  const dir = `/etc/systemd/system/${timer}.d`;
  await hostCmdOk(['mkdir', '-p', dir]);
  await hostWrite(`${dir}/servix.conf`, `${MARK}\n[Timer]\nOnCalendar=\nOnCalendar=${onCalendar(time, weekly)}\nRandomizedDelaySec=0\nPersistent=true\n`);
  await hostCmd(['systemctl', 'daemon-reload']);
  await hostCmd(['systemctl', on ? 'enable' : 'disable', '--now', timer], 60_000);
}

/** Where a cron line for root can live: /etc/cron.d, else BusyBox's /etc/crontabs/root. */
export async function cronTarget(): Promise<{ file: string; user: boolean } | null> {
  if (await hostStat('/etc/cron.d')) return { file: '/etc/cron.d/servix-auto-update', user: true };
  if (await hostStat('/etc/crontabs')) return { file: '/etc/crontabs/root', user: false };
  return null;
}

/** Replace (or remove, when `line` is null) our marked line in a cron file. */
export async function writeCron(t: { file: string; user: boolean }, line: string | null) {
  const before = (await hostRead(t.file)) ?? '';
  const kept = before.split('\n').filter((l) => !l.includes('servix-auto-update') && l !== MARK);
  const body = [...kept.filter((l, i) => l || i < kept.length - 1), ...(line ? [MARK, line] : [])].join('\n').replace(/^\n+/, '');
  if (t.user && !line) await hostCmd(['rm', '-f', t.file]);
  else await hostWrite(t.file, `${body}\n`, t.user ? '644' : '600');
  if (!t.user) await hostCmd(['sh', '-c', 'pkill -HUP crond 2>/dev/null; true']);
}

export const systemd = hostHasSystemd;
