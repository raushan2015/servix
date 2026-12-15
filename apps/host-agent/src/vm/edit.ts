// Author: RAUSHAN KUMAR CHAUDHARY
import type { VmConfig } from '@servix/types';
import { AgentError } from '../http.js';
import { makeDisks, removeVolumes } from './create.js';
import { createOptions } from './create-options.js';
import { domainXml, type DiskSpec, type DomainSpec } from './domain-xml.js';
import { forgetXml, xmlInfo } from './domains.js';
import { resizeDisk } from './hardware.js';
import { listVolumes } from './resources.js';
import { defineXml, dumpxml, virsh, vmName } from './virsh.js';
import { bad, hardware, int, isoOf, type HardwareInput } from './vm-spec.js';
import { setAutostart, startsByAgent } from './autostart.js';
import { domainParts, ownMetadata, parseConfig, parseDrives, keptFrom, usbGiven } from './vm-config.js';
import { text } from './xml-tree.js';

export interface EditVmInput extends HardwareInput {
  name: unknown;
  newName?: unknown;
  description?: unknown;
  diskGb?: unknown;
  isoPath?: unknown;
  autostart?: unknown;
}

const GiB = 1024 ** 3;
const isLive = async (name: string) => ['running', 'paused'].includes((await virsh(['domstate', name])).trim());

/** The saved definition with what is not written in it (the definition hides the console password without --security-info). */
async function saved(name: string) {
  const xml = await dumpxml(['dumpxml', '--inactive', '--security-info', name]);
  const running = await isLive(name);
  const autostart = startsByAgent(xml) || (await virsh(['list', '--all', '--name', '--autostart']).catch(() => '')).split('\n').some((l) => l.trim() === name);
  const capacities: Record<string, number | null> = {};
  for (const d of parseDrives(domainParts(xml).devices)) {
    if (d.device !== 'disk' || !d.path) continue;
    const info = await virsh(['domblkinfo', name, d.target, ...(running ? [] : ['--config'])]).catch(() => virsh(['vol-info', '--bytes', d.path!]).catch(() => ''));
    const cap = /Capacity:\s*(\d+)/.exec(info)?.[1];
    capacities[d.target] = cap ? Number(cap) : null;
  }
  return { xml, running, autostart, capacities };
}

/** Edit VM: the VM's saved definition in the shape of the Create VM form. */
export async function vmConfig(nameRaw: unknown): Promise<VmConfig> {
  const name = vmName(nameRaw);
  const s = await saved(name);
  return parseConfig(s.xml, await createOptions(), s);
}

/**
 * Write the VM's definition anew from the whole form. What the form has no field for stays as it was, and
 * so do the VM's identity, its firmware settings, its disks' files and where each device sits inside it.
 * A running VM takes the change at its next full shutdown and start.
 */
export async function editVm(input: EditVmInput): Promise<{ live: boolean }> {
  const name = vmName(input.name);
  const newName = input.newName == null || input.newName === '' ? name : vmName(input.newName);
  const s = await saved(name);
  const running = s.running;
  if (newName !== name) {
    if (running) throw new AgentError(409, 'VM_RUNNING', 'Shut the VM down first to give it another name');
    const existing = (await virsh(['list', '--all', '--name'])).split('\n').map((l) => l.trim());
    if (existing.includes(newName)) throw new AgentError(409, 'EXISTS', `A VM called ${newName} already exists`);
  }
  const host = await createOptions();
  const volumes = await listVolumes();
  const old = parseConfig(s.xml, host, s);
  const parts = domainParts(s.xml);
  const drives = parseDrives(parts.devices);
  const oldDisks = drives.filter((d) => d.device === 'disk' && d.path);
  const oldCds = drives.filter((d) => d.device === 'cdrom');
  const first = oldDisks[0];
  const hw = await hardware(input, {
    host,
    template: undefined,
    windows: (await xmlInfo(name)).family === 'windows',
    kvm: parts.root.attrs.type === 'kvm',
    fixMac: false,
    edit: true,
    volumes,
    keptTargets: oldDisks.slice(1).map((d) => d.target),
    keptNicModels: old.nics.map((n) => n.model),
    keptUsb: Object.fromEntries(usbGiven(parts.devices).map((u) => [u.id, u.pinned])),
  });
  const { diskBus, diskCache, extraDisks, ...rest } = hw;

  // The disk the VM starts from grows, never shrinks.
  let grow: number | null = null;
  if (first && input.diskGb != null && input.diskGb !== '') {
    const size = int(input.diskGb, 1, 64 * 1024, 1, 'Disk (GB)');
    const now = Math.ceil((s.capacities[first.target] ?? 0) / GiB);
    if (now && size < now) throw bad(`The disk is ${now} GB already; disks cannot be made smaller`);
    if (size > now) grow = size;
  }
  const iso = isoOf(input.isoPath, volumes, 'The ISO');
  const drivers = isoOf(input.driversIsoPath, volumes, 'The drivers ISO');
  const keep = (d: (typeof drives)[number], bus: string) => (d.bus === bus ? d.target : undefined);
  const cdBus = hw.machine === 'q35' ? 'sata' : 'ide';
  // The VM keeps its CD drive when it is emptied; a second drive is there while it holds an ISO.
  const cds: DomainSpec['cdroms'] = [];
  if (iso || oldCds.length || drivers) cds.push({ path: iso, target: oldCds[0] ? keep(oldCds[0], cdBus) : undefined });
  if (drivers) cds.push({ path: drivers, target: oldCds[1] ? keep(oldCds[1], cdBus) : undefined });

  const disks: DiskSpec[] = first ? [{ path: first.path!, kind: first.kind, format: first.format, bus: diskBus, cache: diskCache, target: keep(first, diskBus) }] : [];
  for (const x of extraDisks) {
    if (x.source !== 'kept') continue;
    const d = oldDisks.find((o) => o.target === x.target)!;
    disks.push({ path: d.path!, kind: d.kind, format: d.format, bus: x.bus, cache: x.cache, target: keep(d, x.bus) });
  }
  // Two disks the form keeps cannot claim one drive name (one moved to the bus another one is on).
  const names = disks.flatMap((d) => (d.target ? [d.target] : []));
  for (const d of disks) if (d.target && names.filter((n) => n === d.target).length > 1) d.target = undefined;

  const taken = new Set(volumes.map((v) => `${v.pool}/${v.name}`));
  const added = await makeDisks(newName, extraDisks, taken);
  const own = ownMetadata(parts.get('metadata'));
  const spec = (kept: DomainSpec['kept']): DomainSpec => ({
    ...rest,
    name: newName,
    uuid: text(parts.get('uuid')) ?? undefined,
    description: typeof input.description === 'string' ? input.description.trim().slice(0, 200) : old.description,
    osinfo: /<libosinfo:os id="([^"]+)"/.exec(s.xml)?.[1] ?? 'http://libosinfo.org/linux/2022',
    login: own.login,
    disks: [...disks, ...added.disks],
    cdroms: cds,
    kept,
  });
  let renamed = false;
  try {
    if (grow) await resizeDisk(name, first!.target, grow);
    let xml = s.xml;
    if (newName !== name) {
      await virsh(['domrename', name, newName]);
      renamed = true;
      // The firmware settings file is renamed with the VM: the definition now names the new one.
      xml = await dumpxml(['dumpxml', '--inactive', '--security-info', newName]);
    }
    await defineXml(domainXml(spec(keptFrom(xml, old, rest))));
  } catch (e) {
    if (renamed) await virsh(['domrename', newName, name]).catch(() => undefined);
    await removeVolumes(added.made);
    throw e;
  } finally {
    forgetXml(name);
    forgetXml(newName);
  }
  // Set again even when unchanged: a USB device given by its port now (or no more) moves the start with the server to the agent (or back to libvirt).
  const autostart = typeof input.autostart === 'boolean' ? input.autostart : s.autostart;
  if (autostart || s.autostart) await setAutostart(newName, autostart).finally(() => forgetXml(newName));
  return { live: !running };
}
