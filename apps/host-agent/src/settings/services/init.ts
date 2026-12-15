// Author: RAUSHAN KUMAR CHAUDHARY
import type { InitSystem } from '@servix/types';
import { hostCmd } from '../../host-cmd.js';
import { hostHasSystemd, hostStat } from '../../host-fs.js';

let cached: InitSystem | null | undefined;

/** Which init system runs the host's services. */
export async function initSystem(): Promise<InitSystem | null> {
  if (cached !== undefined) return cached;
  if (await hostHasSystemd()) cached = 'systemd';
  else if ((await hostStat('/run/openrc')) || (await hostCmd(['sh', '-c', 'command -v openrc-run && [ -d /etc/runlevels ]'])).code === 0) cached = 'openrc';
  else if ((await hostStat('/etc/rc.d/rc.M')) || (await hostStat('/etc/unraid-version'))) cached = 'slackware';
  else if (await hostStat('/etc/init.d')) cached = 'sysvinit';
  else cached = null;
  return cached;
}

/**
 * Stopping, disabling or masking these takes the server or Servix down
 * (the app itself runs in Docker), so it is refused here.
 */
const PROTECTED = new Set(['dbus', 'dbus-broker', 'systemd-journald', 'systemd-logind', 'systemd-udevd', 'docker', 'containerd', 'networking', 'NetworkManager', 'systemd-networkd', 'systemd-resolved', 'network', 'wicked', 'rc.inet1', 'rc.docker', 'getty', 'udev', 'udevd', 'rsyslog', 'syslog-ng', 'emhttpd']);
export const isProtected = (name: string) => PROTECTED.has(name) || /^(systemd-(journald|udevd|logind)|getty@|serial-getty@|user@)/.test(name);

export const CUSTOM_MARK = '# Managed by Servix (My Server › Settings › Services)';
