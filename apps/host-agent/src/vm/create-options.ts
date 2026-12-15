// Author: RAUSHAN KUMAR CHAUDHARY
import { access, readlink, realpath, stat } from 'node:fs/promises';
import type { VmCreateOptions, VmHostPci } from '@servix/types';
import { host, list, read } from '../fs-util.js';
import { hostCmd } from '../host-cmd.js';
import { isSystemMount, lsblk } from '../storage/inventory.js';
import { usbPorts, type UsbAtPort } from './usb-ports.js';
import { virsh } from './virsh.js';

/** "0,8" / "0-1" / "0-3,8" (sysfs CPU lists) → numbers. Pure (tested). */
export function cpuList(text: string): number[] {
  return text
    .trim()
    .split(',')
    .filter(Boolean)
    .flatMap((part) => {
      const [a, b] = part.split('-').map(Number) as [number, number | undefined];
      return Array.from({ length: (b ?? a) - a + 1 }, (_, i) => a + i);
    });
}

/** Processor threads that are switched on, one list per core. */
async function cores(): Promise<number[][]> {
  const online = cpuList((await read(host('/sys/devices/system/cpu/online'))) ?? '');
  const seen = new Map<string, number[]>();
  for (const n of online) {
    const siblings =
      (await read(host(`/sys/devices/system/cpu/cpu${n}/topology/thread_siblings_list`)))?.trim() ||
      String(n);
    if (!seen.has(siblings)) seen.set(siblings, cpuList(siblings).filter((c) => online.includes(c)));
  }
  return [...seen.values()].sort((a, b) => a[0]! - b[0]!);
}

/** What a PCI class code says a device is. */
export function pciKind(cls: string): VmHostPci['kind'] {
  if (cls.startsWith('03')) return 'gpu';
  if (cls.startsWith('0403')) return 'audio';
  if (cls.startsWith('0c03')) return 'usb';
  if (cls.startsWith('02')) return 'network';
  if (cls.startsWith('01')) return 'storage';
  return 'other';
}

/** `lspci -Dmmnn` lines of one device class (03 = display, 0403 = audio). Pure (tested). */
export function pciOfClass(lspci: string, cls: RegExp): VmHostPci[] {
  return lspci.split('\n').flatMap((line) => {
    const m = /^(\S+) "[^"]*\[([0-9a-f]{4})\]" "([^"]*) \[[0-9a-f]{4}\]" "([^"]*) \[[0-9a-f]{4}\]"/.exec(line);
    if (!m || !cls.test(m[2]!)) return [];
    // Same card = same address up to the dot.
    const card = m[1]!.slice(0, m[1]!.lastIndexOf('.') + 1);
    const functions = lspci
      .split('\n')
      .map((l) => l.split(' ')[0]!)
      .filter((a) => a.startsWith(card) && a !== m[1]);
    return [{ address: m[1]!, name: `${m[3]} ${m[4]}`, functions, kind: pciKind(m[2]!), group: null, inUse: false }];
  });
}

/**
 * Devices nobody hands to a VM: bridges (06), the memory controller (05), SMBus (0c05), processors (0b)
 * and the chipset's own housekeeping (signal processing 11, communication 07 — the management engine).
 * Graphics and sound cards are offered in fields of their own.
 */
const OFFERED = /^(?!06|05|0b|0c05|11|07|03|0403)/;

/** The PCI device a sysfs path hangs off (the last PCI address in it). Pure (tested). */
export const pciOfPath = (path: string) => [...path.matchAll(/\/([0-9a-f]{4}:[0-9a-f]{2}:[0-9a-f]{2}\.[0-7])(?=\/)/g)].pop()?.[1] ?? null;

type Blk = Awaited<ReturnType<typeof lsblk>>[number];
const mounted = (b: Blk): boolean => b.mountpoints.some((m) => !!m) || isSystemMount(b.mountpoints[0]) || (b.children ?? []).some(mounted);

/** PCI devices the server itself runs on: its network cards that are up, and the controllers of drives with something mounted. */
async function heldByServer(disks: Blk[]): Promise<Set<string>> {
  const held = new Set<string>();
  const add = async (path: string) => {
    const address = pciOfPath(await realpath(host(path)).catch(() => ''));
    if (address) held.add(address);
  };
  for (const n of await list(host('/sys/class/net')))
    if ((await read(host(`/sys/class/net/${n}/operstate`)))?.trim() === 'up') await add(`/sys/class/net/${n}`);
  for (const d of disks) if (mounted(d)) await add(`/sys/block/${d.name}`);
  return held;
}

/** The IOMMU group of each device (every device of a group goes to a VM together), and whether the server runs on it. */
async function withGroups(devices: VmHostPci[], held: Set<string>): Promise<VmHostPci[]> {
  return Promise.all(
    devices.map(async (d) => {
      const link = await readlink(host(`/sys/bus/pci/devices/${d.address}/iommu_group`)).catch(() => '');
      const group = /(\d+)$/.exec(link)?.[1];
      return { ...d, group: group == null ? null : Number(group), inUse: held.has(d.address) };
    }),
  );
}

/** A device of an IOMMU group as sysfs tells it: its class (0x060400) and the driver it is bound to (null: none). */
export interface GroupMember {
  address: string;
  cls: string;
  driver: string | null;
}

/**
 * The devices of the chosen ones' IOMMU groups that keep a group from going to a VM: VFIO takes a group only
 * when each device in it goes too, is bound to no driver or to vfio-pci / pci-stub, or is a PCI bridge. Pure (tested).
 */
export function groupBlockers(members: GroupMember[], chosen: string[]): GroupMember[] {
  return members.filter(
    (m) => !chosen.includes(m.address) && !m.cls.replace(/^0x/, '').startsWith('0604') && m.driver != null && !['vfio-pci', 'pci-stub'].includes(m.driver),
  );
}

/** The IOMMU group of a PCI device and every device in it (null: the server has no IOMMU group for it). */
export async function iommuGroup(address: string): Promise<{ group: number; members: GroupMember[] } | null> {
  const link = await readlink(host(`/sys/bus/pci/devices/${address}/iommu_group`)).catch(() => '');
  const group = /(\d+)$/.exec(link)?.[1];
  if (group == null) return null;
  const members = await Promise.all(
    (await list(host(`/sys/kernel/iommu_groups/${group}/devices`))).map(async (a) => ({
      address: a,
      cls: (await read(host(`/sys/bus/pci/devices/${a}/class`)))?.trim() ?? '',
      driver: (await readlink(host(`/sys/bus/pci/devices/${a}/driver`)).catch(() => '')).split('/').pop() || null,
    })),
  );
  return { group: Number(group), members };
}

/** Whole drives of the server, named by their stable /dev/disk/by-id path (by-path for a drive without one, such as a virtio disk with no serial). */
async function drives(all: Blk[]): Promise<VmCreateOptions['drives']> {
  const byName = new Map<string, string>();
  for (const kind of ['by-id', 'by-path']) {
    const dir = host(`/dev/disk/${kind}`);
    // The maker's name (ata-, nvme-, scsi-, usb-) reads better than a wwn- number; the first found wins.
    for (const id of (await list(dir)).sort((a, b) => Number(a.startsWith('wwn-')) - Number(b.startsWith('wwn-')) || a.localeCompare(b))) {
      if (/-part\d+$/.test(id) || /^(dm-|lvm-|md-)/.test(id)) continue;
      const dev = (await readlink(`${dir}/${id}`).catch(() => '')).split('/').pop();
      if (dev && !byName.has(dev)) byName.set(dev, `/dev/disk/${kind}/${id}`);
    }
  }
  return all.flatMap((b) =>
    b.type === 'disk' && byName.has(b.name) && !/^(loop|zram|ram|sr|nbd)/.test(b.name)
      ? [{ path: byName.get(b.name)!, name: [b.model?.trim(), b.serial?.trim()].filter(Boolean).join(' ') || b.name, size: b.size, inUse: mounted(b) }]
      : [],
  );
}

/** Keyboards and mice plugged into the server, as evdev devices. */
async function inputs(): Promise<VmCreateOptions['inputs']> {
  return (await list(host('/dev/input/by-id'))).flatMap((id) => {
    const kind = id.endsWith('-event-kbd') ? 'keyboard' : id.endsWith('-event-mouse') ? 'mouse' : null;
    if (!kind) return [];
    const name = id.replace(/^usb-/, '').replace(/-event-(kbd|mouse)$/, '').replace(/-if\d+$/, '').replace(/_/g, ' ');
    return [{ path: `/dev/input/by-id/${id}`, name, kind }];
  });
}

/**
 * USB devices as a VM is given them: vendor:product, and for two of the same model plugged in at once, also the
 * port each is plugged into (vendor:product@1-3) — libvirt cannot tell them apart otherwise. Pure (tested).
 */
export function usbChoices(ports: Record<string, UsbAtPort>): VmCreateOptions['usb'] {
  const key = (u: UsbAtPort) => `${u.vendor}:${u.product}`;
  const all = Object.entries(ports);
  return all.map(([port, u]) =>
    all.filter(([, o]) => key(o) === key(u)).length > 1 ? { id: `${key(u)}@${port}`, name: `${u.name} (USB port ${port})` } : { id: key(u), name: u.name },
  );
}

const exists = (paths: string[]) =>
  Promise.all(paths.map((p) => access(host(p)).then(() => true, () => false))).then((r) =>
    r.includes(true),
  );

/** Is this folder of the server there? (a share can only point at one that is) */
export const isHostDir = (path: string) =>
  stat(host(path)).then(
    (s) => s.isDirectory(),
    () => false,
  );

/** What this server offers a new VM. */
export async function createOptions(): Promise<VmCreateOptions> {
  const lspci = (await hostCmd(['lspci', '-Dmmnn'], 10_000)).out;
  const disks = await lsblk().catch(() => [] as Blk[]);
  const held = await heldByServer(disks);
  return {
    cores: await cores(),
    uefi:
      (await list(host('/usr/share/qemu/firmware'))).some((f) => /edk2.*x86_64|ovmf/i.test(f)) ||
      (await exists(['/usr/share/OVMF/OVMF_CODE.fd', '/usr/share/OVMF/OVMF_CODE_4M.fd', '/usr/share/edk2/ovmf/OVMF_CODE.fd'])),
    tpm: await exists(['/usr/bin/swtpm', '/usr/local/bin/swtpm']),
    virtiofs: await exists(['/usr/libexec/virtiofsd', '/usr/lib/qemu/virtiofsd', '/usr/bin/virtiofsd', '/usr/lib/virtiofsd']),
    spice: /<graphics[\s\S]*?<value>spice<\/value>[\s\S]*?<\/graphics>/.test(
      await virsh(['domcapabilities'], 10_000).catch(() => ''),
    ),
    passthrough: (await list(host('/sys/kernel/iommu_groups'))).length > 0,
    gpus: await withGroups(pciOfClass(lspci, /^03/), held),
    audio: await withGroups(pciOfClass(lspci, /^0403/), held),
    pci: await withGroups(pciOfClass(lspci, OFFERED), held),
    usb: usbChoices(await usbPorts()),
    drives: await drives(disks),
    inputs: await inputs(),
  };
}
