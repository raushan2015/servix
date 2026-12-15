// Author: RAUSHAN KUMAR CHAUDHARY
import type { AutoUpdates, PackageManagerKey } from '@servix/types';
import { hostCmd } from '../../../host-cmd.js';
import { bad } from '../../../http.js';
import { aptAuto, setAptAuto } from './apt.js';
import { cronAuto, setCronAuto } from './cron.js';
import { dnfAuto, setDnfAuto } from './dnf.js';

/** Automatic updates with the host's own tool. */
export async function autoUpdates(pm: PackageManagerKey | null): Promise<AutoUpdates | null> {
  if (pm === 'apt') return aptAuto();
  if (pm === 'dnf' || (pm === 'yum' && (await hostCmd(['systemctl', 'cat', 'dnf-automatic.timer'])).code === 0)) return dnfAuto();
  if (pm === 'yum' || pm === 'zypper' || pm === 'pacman' || pm === 'apk') return cronAuto(pm);
  return null;
}

const bool = (v: unknown, d: boolean) => (typeof v === 'boolean' ? v : d);

/** Save the Automatic Updates card. */
export async function setAutoUpdates(pm: PackageManagerKey | null, b: Record<string, unknown>): Promise<AutoUpdates> {
  const cur = await autoUpdates(pm);
  if (!cur) throw bad('UNSUPPORTED', 'Automatic updates are not supported for this package manager');
  if (!cur.installed) throw bad('NOT_INSTALLED', `Install ${cur.package ?? 'the updater'} first`);
  const time = typeof b.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(b.time) ? b.time : cur.time;
  const next: AutoUpdates = {
    ...cur,
    enabled: bool(b.enabled, cur.enabled),
    security: cur.supports.security ? bool(b.security, cur.security) : cur.security,
    regular: cur.supports.regular ? bool(b.regular, cur.regular) : cur.regular,
    kernel: cur.supports.kernel ? bool(b.kernel, cur.kernel) : cur.kernel,
    removeUnused: cur.supports.removeUnused ? bool(b.removeUnused, cur.removeUnused) : cur.removeUnused,
    download: cur.supports.download ? bool(b.download, cur.download) : cur.download,
    schedule: b.schedule === 'weekly' ? 'weekly' : b.schedule === 'daily' ? 'daily' : cur.schedule,
    time,
    onBattery: cur.supports.onBattery && (b.onBattery === 'skip' || b.onBattery === 'run') ? b.onBattery : cur.onBattery,
    notify: cur.supports.notify ? bool(b.notify, cur.notify) : cur.notify,
  };
  if (next.enabled && !next.security && !next.regular) throw bad('INVALID_INPUT', 'Choose security updates, regular updates, or both');
  if (cur.tool === 'unattended-upgrades') await setAptAuto(next);
  else if (cur.tool === 'dnf-automatic') await setDnfAuto(next);
  else await setCronAuto(pm!, next);
  return (await autoUpdates(pm))!;
}
