// Author: RAUSHAN KUMAR CHAUDHARY
import type { HostTask } from '@servix/types';
import { hostCmd } from '../../host-cmd.js';
import { hostPackageManager } from '../install-package.js';
import { pendingUpdates } from '../packages/updates.js';
import { startHostTask } from '../tasks.js';

/** When the package database last changed (any distro): the last install/update. */
export async function lastPackageChange(): Promise<string | null> {
  const r = await hostCmd(['sh', '-c', 'for f in /var/lib/dpkg/status /var/lib/rpm/rpmdb.sqlite /var/lib/rpm/Packages /usr/lib/sysimage/rpm/rpmdb.sqlite /var/lib/pacman/local /lib/apk/db/installed /var/log/packages /var/db/xbps; do [ -e "$f" ] && stat -c %Y "$f"; done | sort -n | tail -1']);
  const t = Number(r.out.trim());
  return t ? new Date(t * 1000).toISOString() : null;
}

export async function securityUpdates() {
  const u = await pendingUpdates();
  return { count: u.security ?? (u.available === 0 ? 0 : null), lastUpdate: await lastPackageChange(), packageManager: u.packageManager };
}

/** Install security fixes only where the package manager can tell them apart; everything otherwise. */
export async function installSecurityUpdates(): Promise<HostTask> {
  const pm = await hostPackageManager();
  const script: Record<string, string> = {
    apt: 'export DEBIAN_FRONTEND=noninteractive; apt-get update -q; if command -v unattended-upgrade >/dev/null; then unattended-upgrade -v; else pk=$(apt-get -s upgrade | awk "/^Inst .*[Ss]ecurity/ {print \\$2}"); [ -n "$pk" ] && apt-get install -y -q --only-upgrade $pk || echo "No security updates"; fi',
    dnf: 'dnf -y upgrade --security',
    microdnf: 'microdnf -y upgrade',
    yum: 'yum -y update --security',
    zypper: 'zypper --non-interactive patch --category security',
    pacman: 'pacman -Syu --noconfirm',
    apk: 'apk update && apk upgrade',
    xbps: 'xbps-install -Syu',
  };
  const s = pm ? script[pm] : null;
  return startHostTask('Install security updates', s ?? 'echo "No supported package manager"; exit 1', 60 * 60_000);
}
