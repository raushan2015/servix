// Author: RAUSHAN KUMAR CHAUDHARY
import { hostCmd } from '../host-cmd.js';
import { hostHasSystemd, hostStat } from '../host-fs.js';

/**
 * Start/stop/restart/enable a daemon on any init system: systemd, OpenRC,
 * sysvinit scripts, Slackware/Unraid rc.d. `names` are the unit names distros
 * use for the same daemon (chrony vs chronyd…); the first one present wins.
 */
export async function serviceCtl(names: string[], action: 'start' | 'stop' | 'restart' | 'enable' | 'disable'): Promise<boolean> {
  if (await hostHasSystemd()) {
    for (const n of names) {
      if ((await hostCmd(['systemctl', 'cat', `${n}.service`], 10_000)).code !== 0) continue;
      const args = action === 'enable' ? ['enable', '--now'] : action === 'disable' ? ['disable', '--now'] : [action];
      return (await hostCmd(['systemctl', ...args, `${n}.service`], 60_000)).code === 0;
    }
    return false;
  }
  const act = action === 'enable' ? 'start' : action === 'disable' ? 'stop' : action;
  for (const n of names) {
    if (await hostStat(`/etc/init.d/${n}`)) {
      if (await hostStat('/sbin/openrc')) {
        if (action === 'enable') await hostCmd(['rc-update', 'add', n, 'default']);
        if (action === 'disable') await hostCmd(['rc-update', 'del', n, 'default']);
        return (await hostCmd(['rc-service', n, act], 60_000)).code === 0;
      }
      return (await hostCmd([`/etc/init.d/${n}`, act], 60_000)).code === 0;
    }
    if (await hostStat(`/etc/rc.d/rc.${n}`)) return (await hostCmd([`/etc/rc.d/rc.${n}`, act], 60_000)).code === 0;
  }
  return false;
}

/**
 * A process with this exact name runs. `pgrep -x` alone misses two cases: the
 * kernel keeps 15 characters of a name ("systemd-timesyncd" is 17), and
 * BusyBox compares with the whole path the program was started as. The second
 * look matches the program name at the start of the command line.
 */
export const processRunning = async (...names: string[]) => {
  for (const n of names) {
    if ((await hostCmd(['pgrep', '-x', n])).code === 0) return true;
    if ((await hostCmd(['pgrep', '-f', `^(\\S*/)?${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}( |$)`])).code === 0) return true;
  }
  return false;
};
