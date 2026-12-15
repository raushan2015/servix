// Author: RAUSHAN KUMAR CHAUDHARY
import type { AutoUpdates, PackageManagerKey } from '@servix/types';
import { hostRead } from '../../../host-fs.js';
import { cronFields, cronTarget, writeCron } from './schedule.js';

const KERNELS = 'linux,linux-lts,linux-zen,linux-hardened';

/** The upgrade command Servix's cron job runs for this package manager. Pure (tested). */
export function cronCommand(pm: PackageManagerKey, a: Pick<AutoUpdates, 'security' | 'regular' | 'kernel'>): string | null {
  if (pm === 'zypper') return a.regular ? 'zypper -n refresh && zypper -n update' : 'zypper -n refresh && zypper -n patch --category security';
  if (pm === 'yum') return a.regular ? 'yum -y update' : 'yum -y update --security';
  if (pm === 'pacman') return `pacman -Syu --noconfirm${a.kernel ? '' : ` --ignore ${KERNELS}`}`;
  if (pm === 'apk') return 'apk update && apk upgrade --available';
  return null;
}

/** zypper, yum, pacman and apk: a cron job (they ship no standard updater). */
export async function cronAuto(pm: PackageManagerKey): Promise<AutoUpdates> {
  const t = await cronTarget();
  const text = t ? ((await hostRead(t.file)) ?? '') : '';
  const line = /^(\d+) (\d+) \* \* (\S+) .*# servix-auto-update (\{.*\})$/m.exec(text);
  const saved = line ? (JSON.parse(line[4]!) as Partial<AutoUpdates>) : {};
  const security = pm === 'zypper' || pm === 'yum';
  return {
    tool: 'cron',
    installed: !!t,
    package: t ? null : pm === 'apk' ? 'busybox-openrc' : 'cronie',
    enabled: !!line,
    security: security,
    regular: saved.regular ?? !security,
    kernel: saved.kernel ?? true,
    removeUnused: false,
    download: false,
    schedule: line?.[3] === '1' ? 'weekly' : 'daily',
    time: line ? `${line[2]!.padStart(2, '0')}:${line[1]!.padStart(2, '0')}` : '03:00',
    onBattery: 'run',
    notify: false,
    supports: { security: false, regular: security, kernel: pm === 'pacman', removeUnused: false, download: false, time: true, onBattery: false, notify: false },
  };
}

export async function setCronAuto(pm: PackageManagerKey, a: AutoUpdates) {
  const t = await cronTarget();
  if (!t) return;
  const cmd = cronCommand(pm, a);
  const flags = JSON.stringify({ regular: a.regular, kernel: a.kernel });
  await writeCron(t, a.enabled && cmd ? `${cronFields(a.time, a.schedule === 'weekly')}${t.user ? ' root' : ''} ${cmd} >/var/log/servix-auto-update.log 2>&1 # servix-auto-update ${flags}` : null);
}
