// Author: RAUSHAN KUMAR CHAUDHARY
import type { SshServiceStatus } from '@servix/types';
import { hostCmd } from '../../host-cmd.js';
import { hostHasSystemd, hostStat } from '../../host-fs.js';
import { hostPackageManager } from '../install-package.js';
import { processRunning } from '../service-ctl.js';

export const SSHD_CONFIG = '/etc/ssh/sshd_config';
/** Copy taken before Servix first changes sshd_config ("Reset to Default"). */
export const SSHD_ORIGINAL = '/etc/ssh/sshd_config.servix-orig';
/** Debian/Ubuntu ship the pristine file here. */
export const SSHD_DISTRO_DEFAULT = '/usr/share/openssh/sshd_config';

/** Service names distros use for OpenSSH (Debian: ssh, others: sshd; Unraid/Slackware: rc.sshd). */
export const SSH_UNITS = ['ssh', 'sshd', 'openssh'];

/** "OpenSSH_9.6p1 Ubuntu-3ubuntu13.19, OpenSSL …" → "OpenSSH 9.6p1 (Ubuntu)". Pure (tested). */
export function prettyVersion(raw: string): string | null {
  const m = /OpenSSH_([\w.]+)(?:\s+([A-Za-z]+)[-\w.]*)?/.exec(raw);
  return m ? `OpenSSH ${m[1]}${m[2] && !/^OpenSSL$/.test(m[2]) ? ` (${m[2]})` : ''}` : null;
}

export async function sshdBinary(): Promise<string | null> {
  const r = await hostCmd(['sh', '-c', 'command -v sshd && exit 0; for p in /usr/sbin/sshd /usr/local/sbin/sshd /sbin/sshd; do [ -x "$p" ] && { echo "$p"; exit 0; }; done; exit 1']);
  return r.code === 0 ? r.out.trim().split('\n')[0] || null : null;
}

/**
 * `sshd -t` / `sshd -T`. Both refuse to run without the privilege separation
 * folder, which systemd removes whenever ssh.service is stopped (a socket-
 * activated server between two connections), so it is made first.
 */
export async function sshdRun(bin: string, flag: '-t' | '-T') {
  await hostCmd(['sh', '-c', '[ -d /run/sshd ] || mkdir -m 0755 -p /run/sshd']);
  const r = await hostCmd([bin, flag], 15_000);
  // OpenSSH 10.5 prints -T keywords as written in the manual ("Port 22", "UsePAM yes"); older ones in lower case.
  return flag === '-T' ? { ...r, out: r.out.replace(/^\S+/gm, (k) => k.toLowerCase()) } : r;
}

async function unitName(): Promise<string | null> {
  if (await hostHasSystemd()) {
    for (const u of SSH_UNITS) if ((await hostCmd(['systemctl', 'cat', `${u}.service`], 10_000)).code === 0) return u;
    return null;
  }
  for (const u of SSH_UNITS) if (await hostStat(`/etc/init.d/${u}`)) return u;
  if (await hostStat('/etc/rc.d/rc.sshd')) return 'sshd';
  return null;
}

async function enabledAtBoot(unit: string | null): Promise<boolean | null> {
  if (!unit) return null;
  if (await hostHasSystemd()) {
    const svc = (await hostCmd(['systemctl', 'is-enabled', `${unit}.service`])).out.trim();
    const sock = (await hostCmd(['systemctl', 'is-enabled', `${unit}.socket`])).out.trim();
    return svc === 'enabled' || sock === 'enabled' || svc === 'static' || svc === 'alias';
  }
  if (await hostStat('/sbin/openrc')) return (await hostCmd(['sh', '-c', `rc-update show default 2>/dev/null | grep -qw ${unit}`])).code === 0;
  if (await hostStat('/etc/rc.d/rc.sshd')) return (await hostCmd(['test', '-x', '/etc/rc.d/rc.sshd'])).code === 0;
  const r = await hostCmd(['sh', '-c', `ls /etc/rc2.d/S*${unit} /etc/rc3.d/S*${unit} 2>/dev/null | head -1`]);
  return !!r.out.trim();
}

export async function sshStatus(): Promise<SshServiceStatus> {
  const bin = await sshdBinary();
  const unit = bin ? await unitName() : null;
  const [v, running, enabled, socket, orig, distro] = await Promise.all([
    bin ? hostCmd([bin, '-V']) : Promise.resolve({ out: '', err: '', code: 1 }),
    processRunning('sshd', 'sshd-session'),
    enabledAtBoot(unit),
    unit && (await hostHasSystemd()) ? hostCmd(['systemctl', 'is-active', '--quiet', `${unit}.socket`]).then((r) => r.code === 0) : Promise.resolve(false),
    hostStat(SSHD_ORIGINAL),
    hostStat(SSHD_DISTRO_DEFAULT),
  ]);
  return {
    installed: !!bin,
    running: running || socket,
    enabled,
    version: prettyVersion(`${v.err}${v.out}`),
    unit,
    socketActivated: socket,
    packageManager: bin ? null : await hostPackageManager(),
    configPath: SSHD_CONFIG,
    hasDefault: !!orig || !!distro,
  };
}
