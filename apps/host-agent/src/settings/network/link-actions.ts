// Author: RAUSHAN KUMAR CHAUDHARY
import type { NetPending } from '@servix/types';
import { hostCmd } from '../../host-cmd.js';
import { bad } from '../../http.js';
import { driverFor } from './backends/detect.js';
import { findInterface } from './config.js';
import { applyWithRollback } from './pending.js';

/** Activate the saved profile; the link needs a moment to report carrier, so it is tried a few times. */
const NM_UP = (n: string) => `for i in 1 2 3; do nmcli -w 15 connection up ifname ${n} >/dev/null 2>&1 && break; sleep 2; done`;

/**
 * Enable / disable an interface until the next restart. Taking a link down
 * can cut the browser off, so disabling goes through the rollback timer.
 */
export async function setLinkState(name: unknown, up: unknown): Promise<NetPending | { ok: true }> {
  const iface = await findInterface(name);
  if (iface.kind === 'loopback') throw bad('READ_ONLY', 'The loopback interface stays up');
  const n = iface.name;
  const { driver } = iface.managedBy ? { driver: null } : await driverFor(iface);
  const nm = driver?.name === 'NetworkManager';
  // NetworkManager: "connection up ifname" uses the interface's saved profile and fails when it has none.
  // ("device connect" would invent a profile for it and save it — on Ubuntu as a new file in /etc/netplan.)
  const upCmd = nm ? `ip link set dev ${n} up && { ${NM_UP(n)}; true; }` : `ip link set dev ${n} up`;
  const downCmd = nm ? `nmcli device disconnect ${n} 2>/dev/null; ip link set dev ${n} down` : `ip link set dev ${n} down`;
  if (up === true) {
    const r = await hostCmd(['sh', '-c', upCmd], 60_000);
    if (r.code !== 0) throw bad('COMMAND_FAILED', `Could not enable ${n}: ${(r.err || r.out).trim()}`);
    // ifupdown / Unraid bring addresses back with ifup, not with the link alone.
    if (driver?.name === 'ifupdown') await hostCmd(['sh', '-c', `ifup ${n} 2>/dev/null || true`], 60_000);
    return { ok: true };
  }
  return applyWithRollback(`Disable ${n}`, { files: [], run: async () => undefined, apply: downCmd, revert: upCmd });
}

/** Take the interface down and up again and renew its addresses. */
export async function restartInterface(name: unknown): Promise<{ ok: true }> {
  const iface = await findInterface(name);
  if (iface.kind === 'loopback' || iface.managedBy) throw bad('READ_ONLY', `${iface.name} can't be restarted here`);
  const n = iface.name;
  // An interface no tool has a configuration for is only taken down and up: the tools' own
  // commands (netplan apply above all) re-apply the whole server's network, not this interface.
  const { driver, configured } = await driverFor(iface);
  const cmd: Record<string, string> = {
    NetworkManager: `nmcli device disconnect ${n} 2>/dev/null; ip link set dev ${n} down; sleep 1; ip link set dev ${n} up; ${NM_UP(n)}; true`,
    'systemd-networkd': `networkctl down ${n} 2>/dev/null || ip link set dev ${n} down; networkctl up ${n} 2>/dev/null || ip link set dev ${n} up; networkctl reconfigure ${n} 2>/dev/null || networkctl reload`,
    netplan: `ip link set dev ${n} down; ip link set dev ${n} up; netplan apply`,
    ifupdown: `ifdown -f ${n}; ifup -f ${n}`,
    wicked: `wicked ifdown ${n}; wicked ifup ${n}`,
    unraid: `ip link set dev ${n} down; ip link set dev ${n} up; /etc/rc.d/rc.inet1 restart`,
  };
  // Whatever happens, the link is up again within a minute.
  await hostCmd(['sh', '-c', `(sleep 60; ip link set dev ${n} up) </dev/null >/dev/null 2>&1 &`]);
  const r = await hostCmd(['sh', '-c', (configured ? cmd[driver?.name ?? ''] : undefined) ?? `ip link set dev ${n} down; sleep 1; ip link set dev ${n} up`], 120_000);
  if (r.code !== 0) throw bad('COMMAND_FAILED', `Restarting ${n} reported: ${(r.err || r.out).trim().split('\n').slice(-2).join(' ')}`);
  return { ok: true };
}
