// Author: RAUSHAN KUMAR CHAUDHARY
import type { NetPending } from '@servix/types';
import { AgentError, bad } from '../../http.js';
import { driverFor } from './backends/detect.js';
import { checkSettings, findInterface, readOnlyReason, withIpv6Switch } from './config.js';
import { listInterfaces } from './links.js';
import { applyWithRollback } from './pending.js';

/** Kernel names are at most 15 characters: "eth0.10", else "vlan10". Pure (tested). */
export const vlanName = (parent: string, id: number) => (`${parent}.${id}`.length <= 15 ? `${parent}.${id}` : `vlan${id}`);

/** Add a VLAN on a physical port or bond, saved in the host's network configuration. */
export async function addVlan(body: Record<string, unknown>): Promise<NetPending> {
  const parent = await findInterface(body.parent);
  if (!['ethernet', 'bond', 'bridge'].includes(parent.kind) || parent.managedBy) throw bad('INVALID_INPUT', 'VLANs go on an Ethernet port, bond or bridge');
  const id = Number(body.vlanId);
  if (!Number.isInteger(id) || id < 1 || id > 4094) throw bad('INVALID_INPUT', 'VLAN ID must be 1–4094');
  const name = vlanName(parent.name, id);
  if ((await listInterfaces()).some((i) => i.name === name || (i.kind === 'vlan' && i.parent === parent.name && i.vlanId === id))) throw new AgentError(409, 'EXISTS', `VLAN ${id} on ${parent.name} already exists`);
  const settings = checkSettings(body);
  const { driver } = await driverFor(parent);
  if (!driver?.addVlan) throw new AgentError(422, 'UNSUPPORTED', driver?.name === 'unraid' ? 'On Unraid, VLANs are added in Settings › Network Settings' : 'VLANs can’t be added with this server’s network tool here');
  // "IPv6 disabled" is a kernel switch per interface, not something the network tools write: without this the new VLAN came up with IPv6 on.
  const plan = await withIpv6Switch(name, settings, await driver.addVlan({ name, parent: parent.name, id, settings }));
  return applyWithRollback(`Add VLAN ${id} on ${parent.name} (${name})`, plan);
}

/** Remove a VLAN, bridge or bond from the saved configuration. */
export async function removeInterface(name: unknown): Promise<NetPending> {
  const iface = await findInterface(name);
  if (!['vlan', 'bridge', 'bond'].includes(iface.kind)) throw bad('INVALID_INPUT', 'Only VLANs, bridges and bonds can be removed');
  const ro = readOnlyReason(iface);
  if (ro) throw bad('READ_ONLY', ro);
  const { driver } = await driverFor(iface);
  if (!driver?.remove) throw new AgentError(422, 'UNSUPPORTED', `${iface.name} can’t be removed with this server’s network tool here`);
  return applyWithRollback(`Remove ${iface.typeLabel} ${iface.name}`, await driver.remove(iface));
}
