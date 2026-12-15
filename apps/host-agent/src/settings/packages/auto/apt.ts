// Author: RAUSHAN KUMAR CHAUDHARY
import type { AutoUpdates } from '@servix/types';
import { hostCmd } from '../../../host-cmd.js';
import { hostRead, hostWhich, hostWrite } from '../../../host-fs.js';
import { cronFields, cronTarget, MARK, setTimer, systemd, timerTime, writeCron } from './schedule.js';

const FILE = '/etc/apt/apt.conf.d/99servix-auto-upgrades';
const SECURITY = ['origin=${distro_id},archive=${distro_codename}-security', 'origin=${distro_id}ESMApps,archive=${distro_codename}-apps-security', 'origin=${distro_id}ESM,archive=${distro_codename}-infra-security', 'origin=Debian,codename=${distro_codename},label=Debian-Security', 'origin=Debian,codename=${distro_codename}-security,label=Debian-Security'];
const REGULAR = ['origin=${distro_id},archive=${distro_codename}', 'origin=${distro_id},archive=${distro_codename}-updates', 'origin=Debian,codename=${distro_codename},label=Debian', 'origin=Debian,codename=${distro_codename}-updates'];
const KERNEL = '^linux-(image|headers|modules|generic|virtual|signed|lowlatency|oem|hwe|kvm|aws|azure|gcp)';

/** `apt-config dump` → the merged settings unattended-upgrades will use. Pure (tested). */
export function readAptAuto(dump: string, installed: boolean): Omit<AutoUpdates, 'time' | 'supports' | 'tool' | 'package' | 'installed'> {
  const v = (k: string) => new RegExp(`^${k.replace(/:/g, '\\:')} "([^"]*)";`, 'm').exec(dump)?.[1];
  const list = (k: string) => [...dump.matchAll(new RegExp(`^${k.replace(/:/g, '\\:')}:: "([^"]*)";`, 'gm'))].map((m) => m[1]!);
  const origins = [...list('Unattended-Upgrade::Origins-Pattern'), ...list('Unattended-Upgrade::Allowed-Origins')];
  const interval = Number(v('APT::Periodic::Unattended-Upgrade') ?? 0);
  const on = (x: string | undefined) => /^(1|true|yes|on)$/i.test(x ?? '');
  return {
    enabled: installed && v('APT::Periodic::Enable') !== '0' && interval > 0,
    security: origins.some((o) => /security/i.test(o)),
    // -updates pockets, or Debian point releases (label=Debian); Ubuntu's bare release pocket never changes after release.
    regular: origins.some((o) => !/security/i.test(o) && (/-updates\b/.test(o) || /label=Debian$/.test(o))),
    kernel: !list('Unattended-Upgrade::Package-Blacklist').some((p) => /linux-(image|generic)|\^linux-|^linux-/.test(p)),
    removeUnused: on(v('Unattended-Upgrade::Remove-Unused-Dependencies')),
    download: v('APT::Periodic::Download-Upgradeable-Packages') !== undefined ? Number(v('APT::Periodic::Download-Upgradeable-Packages')) > 0 : true,
    schedule: interval >= 7 ? 'weekly' : 'daily',
    onBattery: on(v('Unattended-Upgrade::OnlyOnACPower')) ? 'skip' : 'run',
    notify: !!v('Unattended-Upgrade::Mail'),
  };
}

/** Our apt.conf.d file (loaded last, so it wins; origin lists are cleared first). Pure (tested). */
export function aptAutoConf(a: AutoUpdates): string {
  const q = (s: string) => `"${s}";`;
  const origins = [...(a.security ? SECURITY : []), ...(a.regular ? REGULAR : [])];
  return [
    MARK.replace('#', '//'),
    `APT::Periodic::Enable "1";`,
    `APT::Periodic::Update-Package-Lists "1";`,
    `APT::Periodic::Download-Upgradeable-Packages "${a.download ? 1 : 0}";`,
    `APT::Periodic::Unattended-Upgrade "${a.enabled ? (a.schedule === 'weekly' ? 7 : 1) : 0}";`,
    `APT::Periodic::AutocleanInterval "7";`,
    '#clear Unattended-Upgrade::Origins-Pattern;',
    '#clear Unattended-Upgrade::Allowed-Origins;',
    `Unattended-Upgrade::Origins-Pattern { ${origins.map(q).join(' ')} };`,
    ...(a.kernel ? [] : [`Unattended-Upgrade::Package-Blacklist { ${q(KERNEL)} };`]),
    `Unattended-Upgrade::Remove-Unused-Dependencies "${a.removeUnused}";`,
    `Unattended-Upgrade::Remove-Unused-Kernel-Packages "${a.removeUnused}";`,
    `Unattended-Upgrade::OnlyOnACPower "${a.onBattery === 'skip'}";`,
    ...(a.notify ? ['Unattended-Upgrade::Mail "root";', 'Unattended-Upgrade::MailReport "on-change";'] : ['#clear Unattended-Upgrade::Mail;']),
    '',
  ].join('\n');
}

async function installed() {
  return /install ok installed/.test((await hostCmd(['dpkg-query', '-W', '-f', '${Status}', 'unattended-upgrades'])).out);
}

async function cronTime(): Promise<string | null> {
  const t = await cronTarget();
  const own = t ? /^(\d+) (\d+) \* \* \S+ .*servix-auto-update/m.exec((await hostRead(t.file)) ?? '') : null;
  if (own) return `${own[2]!.padStart(2, '0')}:${own[1]!.padStart(2, '0')}`;
  const daily = /^(\d+)\s+(\d+)\s.*cron\.daily/m.exec((await hostRead('/etc/crontab')) ?? '');
  return daily ? `${daily[2]!.padStart(2, '0')}:${daily[1]!.padStart(2, '0')}` : null;
}

/** Debian/Ubuntu: unattended-upgrades. */
export async function aptAuto(): Promise<AutoUpdates> {
  const inst = await installed();
  const sd = await systemd();
  const dump = (await hostCmd(['apt-config', 'dump'])).out;
  return {
    tool: 'unattended-upgrades',
    installed: inst,
    package: 'unattended-upgrades',
    ...readAptAuto(dump, inst),
    time: (sd ? await timerTime('apt-daily-upgrade.timer') : await cronTime()) ?? '06:00',
    supports: { security: true, regular: true, kernel: true, removeUnused: true, download: true, time: sd || !!(await cronTarget()), onBattery: true, notify: !!(await hostWhich('sendmail')) },
  };
}

export async function setAptAuto(a: AutoUpdates) {
  await hostWrite(FILE, aptAutoConf(a));
  if (await systemd()) {
    await setTimer('apt-daily-upgrade.timer', a.time, a.schedule === 'weekly', a.enabled);
    if (a.enabled) await hostCmd(['systemctl', 'enable', '--now', 'apt-daily.timer'], 60_000);
  } else {
    const t = await cronTarget();
    if (t) await writeCron(t, a.enabled ? `${cronFields(a.time, a.schedule === 'weekly')}${t.user ? ' root' : ''} [ -x /usr/lib/apt/apt.systemd.daily ] && /usr/lib/apt/apt.systemd.daily # servix-auto-update` : null);
  }
}
