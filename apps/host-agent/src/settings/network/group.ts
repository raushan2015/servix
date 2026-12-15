// Author: RAUSHAN KUMAR CHAUDHARY
import type { NetPending } from '@servix/types';
import { AgentError, bad } from '../../http.js';
import { driverFor, presentDrivers } from './backends/detect.js';
import { BOND_MODES, type BondMode } from './backends/types.js';
import { checkSettings, findInterface, withIpv6Switch } from './config.js';
import { IFNAME, listInterfaces } from './links.js';
import { applyWithRollback } from './pending.js';

/**
 * Build a bridge (a software switch: VMs and containers share the ports'
 * network) or a bond (several ports acting as one link) from ports that are
 * there, saved in the host's network configuration. The ports give up their
 * own addresses, which is why the change is rolled back unless confirmed.
 */
export async function addGroup(body: Record<string, unknown>): Promise<NetPending> {
  const kind = body.kind === 'bridge' || body.kind === 'bond' ? body.kind : null;
  if (!kind) throw bad('INVALID_INPUT', 'kind: bridge or bond');
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!IFNAME.test(name) || !/^[a-z]/i.test(name)) throw bad('INVALID_INPUT', 'name: up to 15 letters, digits, "-", "_" and ".", starting with a letter (e.g. br0, bond0)');
  const all = await listInterfaces();
  if (all.some((i) => i.name === name)) throw new AgentError(409, 'EXISTS', `An interface named ${name} already exists`);

  const names = Array.isArray(body.ports) ? [...new Set(body.ports.filter((p): p is string => typeof p === 'string'))] : [];
  if (kind === 'bond' && names.length < 1) throw bad('INVALID_INPUT', 'A bond needs at least one port (two to be of use)');
  const allowed = kind === 'bridge' ? ['ethernet', 'bond', 'vlan', 'virtual'] : ['ethernet', 'virtual'];
  const ports = await Promise.all(names.map((n) => findInterface(n)));
  for (const p of ports) {
    if (p.managedBy) throw bad('INVALID_INPUT', `${p.name} is created by ${p.managedBy} and cannot be a port`);
    if (!allowed.includes(p.kind)) throw bad('INVALID_INPUT', `${p.name} (${p.typeLabel}) cannot be a port of a ${kind}`);
    if (p.master) throw new AgentError(409, 'IN_USE', `${p.name} is already a port of ${p.master}`);
    const child = all.find((i) => i.kind === 'vlan' && i.parent === p.name);
    if (child) throw new AgentError(409, 'IN_USE', `${p.name} carries the VLAN ${child.name} — remove that first`);
  }
  const mode = BOND_MODES.find((m) => m === body.mode) ?? ('active-backup' as BondMode);
  const settings = checkSettings(body);

  // The tool that configures the first port builds the group (so both end up in the same place); else the server's own.
  const { driver } = ports[0] ? await driverFor(ports[0]) : { driver: (await presentDrivers())[0] ?? null };
  if (!driver?.addGroup) throw new AgentError(422, 'UNSUPPORTED', driver?.name === 'unraid' ? 'On Unraid, bridges and bonds are set in Settings › Network Settings' : `${kind === 'bridge' ? 'Bridges' : 'Bonds'} can’t be added with this server’s network tool here`);
  const plan = await withIpv6Switch(name, settings, await driver.addGroup({ kind, name, ports: ports.map((p) => p.name), stp: body.stp === true, mode, settings }));
  const what = kind === 'bridge' ? `Add bridge ${name}` : `Add bond ${name} (${mode})`;
  return applyWithRollback(`${what}${ports.length ? ` with ${ports.map((p) => p.name).join(', ')}` : ''}`, plan);
}
