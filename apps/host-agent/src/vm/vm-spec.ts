// Author: RAUSHAN KUMAR CHAUDHARY
import { access } from 'node:fs/promises';
import { randomBytes } from 'node:crypto';
import type { VmCreateOptions, VmDiskBus, VmDiskCache } from '@servix/types';
import { host as hostPath } from '../fs-util.js';
import { AgentError } from '../http.js';
import { groupBlockers, iommuGroup, isHostDir } from './create-options.js';
import type { DomainSpec } from './domain-xml.js';
import { nicSource } from './network-cards.js';
import { usbPorts } from './usb-ports.js';
import { OS_FAMILIES } from './os-families.js';
import type { TemplateSource } from './templates.js';

/**
 * What Create VM and Edit VM have in common (validation: vmHardware in createVmSchema / editVmSchema):
 * the processor, memory and every device. Left out = what fits the system by itself.
 */
export interface HardwareInput {
  vcpus?: unknown;
  memoryMb?: unknown;
  network?: unknown;
  cpuMode?: unknown;
  migratable?: unknown;
  pinnedCpus?: unknown;
  topology?: unknown;
  maxMemoryMb?: unknown;
  machine?: unknown;
  firmware?: unknown;
  usbController?: unknown;
  bootOrder?: unknown;
  hyperv?: unknown;
  clock?: unknown;
  balloon?: unknown;
  icon?: unknown;
  webUi?: unknown;
  consoleProtocol?: unknown;
  copyPaste?: unknown;
  displays?: unknown;
  videoMemoryMb?: unknown;
  shares?: unknown;
  gpus?: unknown;
  sounds?: unknown;
  soundModel?: unknown;
  pciDevices?: unknown;
  video?: unknown;
  vncPort?: unknown;
  vncPassword?: unknown;
  keymap?: unknown;
  networkKind?: unknown;
  nicModel?: unknown;
  mac?: unknown;
  extraNics?: unknown;
  diskBus?: unknown;
  diskCache?: unknown;
  extraDisks?: unknown;
  driversIsoPath?: unknown;
  usbDevices?: unknown;
  inputs?: unknown;
}

/** A disk beside the first, checked; a `new` one is made when the VM is. */
export type ExtraDisk =
  | { source: 'new'; sizeGb: number; pool: string; bus: VmDiskBus; cache: VmDiskCache }
  | { source: 'file' | 'device'; path: string; bus: VmDiskBus; cache: VmDiskCache }
  | { source: 'kept'; target: string; bus: VmDiskBus; cache: VmDiskCache };

export type Hardware = Omit<DomainSpec, 'name' | 'description' | 'osinfo' | 'disks' | 'cdroms' | 'login' | 'uuid' | 'install' | 'kept'> & {
  diskBus: VmDiskBus;
  diskCache: VmDiskCache;
  extraDisks: ExtraDisk[];
};

export const bad = (message: string) => new AgentError(400, 'INVALID_INPUT', message);
export const int = (v: unknown, min: number, max: number, fallback: number, what: string) => {
  const n = v == null || v === '' ? fallback : Number(v);
  if (!Number.isInteger(n) || n < min || n > max) throw bad(`${what} must be between ${min} and ${max}`);
  return n;
};
/** One of a fixed set of words, or the fallback when nothing was sent. */
export const oneOf = <T extends string>(v: unknown, all: readonly T[], fallback: T, what: string): T => {
  if (v == null || v === '') return fallback;
  if (!all.includes(v as T)) throw bad(`${what} must be one of ${all.join(', ')}`);
  return v as T;
};
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const BUSES = ['virtio', 'sata', 'scsi', 'ide', 'usb'] as const;
const CACHES = ['default', 'none', 'writeback', 'writethrough', 'directsync', 'unsafe'] as const;
const NIC_MODELS = ['virtio', 'e1000e', 'e1000', 'rtl8139'] as const;
const MAC = /^([0-9a-f]{2}:){5}[0-9a-f]{2}$/;
/** vendor:product; one of two of the same model with the port it is plugged into (@1-3, @3-1.4) or, set by hand, @bus.device. */
const USB_ID = /^[0-9a-f]{4}:[0-9a-f]{4}(@(\d{1,3}-\d{1,3}(\.\d{1,3}){0,6}|\d{1,3}\.\d{1,3}))?$/;
export const newMac = () => `52:54:00:${[...randomBytes(3)].map((b) => b.toString(16).padStart(2, '0')).join(':')}`;

/**
 * Check the processor, memory and device options against this server and turn them into
 * definition parts. `volumes`: disk files of the storage locations (an extra disk file must be one).
 */
export async function hardware(
  input: HardwareInput,
  o: {
    host: VmCreateOptions;
    template: TemplateSource | undefined;
    windows: boolean;
    kvm: boolean;
    /** The first network card gets an address of its own now (an install by itself runs the VM twice). */
    fixMac: boolean;
    /** Edit VM: the first network card is optional (a VM may have none). */
    edit: boolean;
    volumes: { path: string }[];
    /** Edit VM: drive names of the disks the VM has. */
    keptTargets?: string[];
    /** Edit VM: card types the VM's network cards have, which stay allowed though the form offers others. */
    keptNicModels?: string[];
    /** Edit VM: the bus and device number each USB device the VM is given has in its definition. */
    keptUsb?: Record<string, { bus: number; device: number } | null>;
  },
): Promise<Hardware> {
  const { host, windows } = o;
  const d = o.template?.defaults ?? {};
  const memoryMb = int(input.memoryMb, 256, 1024 * 1024, o.template?.memoryMb ?? 2048, 'Memory (MB)');
  const maxMemoryMb = int(input.maxMemoryMb, memoryMb, 1024 * 1024, memoryMb, 'Max memory (MB)');
  const pinnedCpus = list(input.pinnedCpus).map(Number);
  const threads = host.cores.flat();
  if (new Set(pinnedCpus).size !== pinnedCpus.length || pinnedCpus.some((c) => !threads.includes(c)))
    throw bad('Pinned cores: pick processors this server has, each at most once');
  // A VM tied to processors of the server gets one vCPU for each of them.
  const vcpus = pinnedCpus.length || int(input.vcpus, 1, 128, o.template?.vcpus ?? 2, 'vCPUs');
  let topology: Hardware['topology'] = null;
  if (input.topology && typeof input.topology === 'object') {
    const t = input.topology as Record<string, unknown>;
    topology = { sockets: int(t.sockets, 1, 8, 1, 'Sockets'), cores: int(t.cores, 1, 128, 1, 'Cores'), threads: int(t.threads, 1, 2, 1, 'Threads') };
    if (topology.sockets * topology.cores * topology.threads !== vcpus) throw bad(`Sockets × cores × threads must be ${vcpus}, the number of vCPUs`);
  }
  // What the template's system needs (Windows XP: no UEFI, an IDE disk) unless something else is asked for.
  const machine = oneOf(input.machine, ['q35', 'i440fx'] as const, d.machine ?? 'q35', 'Machine');
  const firmware = oneOf(input.firmware, ['bios', 'uefi', 'uefi-tpm'] as const, d.firmware ?? (windows ? 'uefi-tpm' : 'bios'), 'Firmware');
  // Asked for by name, missing parts are an error; picked by the system (Windows), the start itself reports them as before.
  if (input.firmware && firmware !== 'bios' && !host.uefi) throw bad('UEFI firmware (the ovmf package) is not installed on this server');
  if (input.firmware && firmware === 'uefi-tpm' && !host.tpm) throw bad('A software TPM (the swtpm package) is not installed on this server');
  // IDE exists on an i440fx machine only.
  const busOf = (v: unknown, fallback: VmDiskBus, what: string) => {
    const bus = oneOf(v, BUSES, fallback, what);
    if (bus === 'ide' && machine !== 'i440fx') throw bad(`${what}: IDE exists on an i440fx machine only — choose SATA on Q35`);
    return bus;
  };
  const diskBus = busOf(input.diskBus, d.diskBus === 'ide' && machine !== 'i440fx' ? 'sata' : (d.diskBus ?? (windows ? 'sata' : 'virtio')), 'Disk bus');
  const diskCache = oneOf(input.diskCache, CACHES, 'default', 'Disk cache');

  const order = (input.bootOrder && typeof input.bootOrder === 'object' ? input.bootOrder : { hd: 1, cdrom: 2 }) as Record<string, unknown>;
  const boot = {
    hd: order.hd == null ? null : int(order.hd, 1, 20, 1, 'Boot order'),
    cdrom: order.cdrom == null ? null : int(order.cdrom, 1, 20, 2, 'Boot order'),
    network: order.network == null ? null : int(order.network, 1, 20, 3, 'Boot order'),
  };

  const shares: Hardware['shares'] = [];
  for (const raw of list(input.shares)) {
    const s = (raw ?? {}) as { mode?: unknown; path?: unknown; tag?: unknown };
    const mode = oneOf(s.mode, ['9p', 'virtiofs'] as const, '9p', 'Share mode');
    if (typeof s.path !== 'string' || !/^\/[^\0<>"&\n]*$/.test(s.path) || !(await isHostDir(s.path)))
      throw bad(`Share ${String(s.path ?? '')}: the source path must be a folder that exists on this server`);
    if (typeof s.tag !== 'string' || !/^[A-Za-z0-9_.-]{1,31}$/.test(s.tag)) throw bad('Share: the mount tag takes letters, digits, . _ - (max 31)');
    if (shares.some((x) => x.tag === s.tag)) throw bad(`Share: the mount tag ${s.tag} is used twice`);
    if (mode === 'virtiofs' && !host.virtiofs) throw bad('virtiofs mode needs virtiofsd, which is not installed on this server. Use 9p mode.');
    shares.push({ mode, path: s.path, tag: s.tag });
  }

  // Devices of the server handed over whole.
  const pci: string[] = [];
  const multifunction: string[] = [];
  const roms: Record<string, string> = {};
  const takePci = (address: unknown, offered: { address: string; inUse: boolean; name: string }[], what: string) => {
    const device = offered.find((x) => x.address === address);
    if (!device) throw bad(`This server has no such ${what} (${String(address)})`);
    if (device.inUse) throw bad(`${device.name} (${device.address}) is what this server itself runs on — its network or the disk it starts from — and cannot be given to a VM`);
    if (!host.passthrough) throw bad(`Giving a ${what} of the server to a VM needs IOMMU (VT-d / AMD-Vi), which is off on this server`);
    if (pci.includes(address as string)) throw bad(`${String(address)} is given to the VM twice`);
    pci.push(address as string);
  };
  for (const raw of list(input.gpus)) {
    const g = (raw ?? {}) as { address?: unknown; rom?: unknown; multifunction?: unknown };
    takePci(g.address, host.gpus, 'graphics card');
    const address = g.address as string;
    if (g.rom != null && g.rom !== '') {
      if (typeof g.rom !== 'string' || !/^\/[^\0<>"&\n]*$/.test(g.rom)) throw bad('Graphics ROM: a file of this server, such as /mnt/user/vbios/card.rom');
      if (!(await access(hostPath(g.rom)).then(() => true, () => false))) throw bad(`Graphics ROM: there is no file ${g.rom} on this server`);
      roms[address] = g.rom;
    }
    if (g.multifunction === true) {
      // The card's other functions (its sound output) come along and stay one card inside the VM.
      const card = host.gpus.find((x) => x.address === address)!;
      multifunction.push(card.address, ...card.functions);
      for (const a of card.functions) if (!pci.includes(a)) pci.push(a);
    }
  }
  for (const a of list(input.sounds)) if (!pci.includes(a as string)) takePci(a, host.audio, 'sound card');
  for (const a of list(input.pciDevices)) takePci(a, host.pci, 'PCI device');
  // VFIO takes an IOMMU group whole: a device the server keeps in the same group stops the VM from starting.
  const named = (a: string) => [...host.gpus, ...host.audio, ...host.pci].find((x) => x.address === a)?.name;
  for (const a of pci) {
    const g = await iommuGroup(a);
    const others = g ? groupBlockers(g.members, pci) : [];
    if (!g || !others.length) continue;
    const list = others.map((o) => (named(o.address) ? `${named(o.address)} (${o.address})` : o.address)).join(', ');
    // The chipset's own devices (bridges, SMBus…) are not offered: such a group cannot go to a VM at all.
    if (others.every((o) => named(o.address)))
      throw bad(`${named(a) ?? a} (${a}) shares IOMMU group ${g.group} with ${list}: give ${others.length > 1 ? 'those' : 'that'} to the VM as well, or the VM cannot start`);
    throw bad(`${named(a) ?? a} (${a}) shares IOMMU group ${g.group} with ${list}, which this server needs for itself, so it cannot be given to a VM (in another slot the card may get a group of its own)`);
  }
  const sound = input.soundModel == null || input.soundModel === '' ? null : oneOf(input.soundModel, ['ich9', 'ich6', 'ac97'] as const, 'ich9', 'Sound card');

  // Network cards: the first from the main fields, then the others.
  const nics: Hardware['nics'] = [];
  const macOf = (v: unknown) => {
    if (v == null || v === '') return null;
    const mac = String(v).toLowerCase();
    if (!MAC.test(mac) || parseInt(mac.slice(0, 2), 16) & 1) throw bad('Network MAC: six pairs such as 52:54:00:12:34:56, the first pair an even number');
    return mac;
  };
  const nicModels: readonly string[] = [...NIC_MODELS, ...(o.keptNicModels ?? [])];
  const model = (v: unknown, fallback: string) => oneOf(v, nicModels, fallback, 'Network model');
  const autoModel = (d.nicModel as string | undefined) ?? (windows ? 'e1000e' : 'virtio');
  if (!o.edit || (input.network != null && input.network !== '')) {
    const net = await nicSource(input.networkKind, input.network ?? 'default');
    nics.push({ kind: net.kind, source: net.name, model: model(input.nicModel, autoModel), mac: macOf(input.mac) ?? (o.fixMac ? newMac() : null) });
  }
  for (const raw of list(input.extraNics)) {
    const n = (raw ?? {}) as { kind?: unknown; source?: unknown; model?: unknown; mac?: unknown };
    const net = await nicSource(n.kind, n.source);
    nics.push({ kind: net.kind, source: net.name, model: model(n.model, 'virtio'), mac: macOf(n.mac) });
  }
  const macs = nics.flatMap((n) => (n.mac ? [n.mac] : []));
  if (new Set(macs).size !== macs.length) throw bad('Two network cards have the same MAC address');

  const extraDisks: ExtraDisk[] = [];
  for (const raw of list(input.extraDisks)) {
    const x = (raw ?? {}) as { target?: unknown; source?: unknown; sizeGb?: unknown; pool?: unknown; path?: unknown; bus?: unknown; cache?: unknown };
    const bus = busOf(x.bus, 'virtio', 'Disk bus');
    const cache = oneOf(x.cache, CACHES, 'default', 'Disk cache');
    if (x.target != null) {
      if (!o.keptTargets?.includes(String(x.target))) throw bad(`The VM has no disk ${String(x.target)}`);
      extraDisks.push({ source: 'kept', target: String(x.target), bus, cache });
    } else if (x.source === 'new') {
      if (typeof x.pool !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_.-]{0,62}$/.test(x.pool)) throw bad('A new disk needs a storage location');
      extraDisks.push({ source: 'new', sizeGb: int(x.sizeGb, 1, 64 * 1024, 20, 'Disk size (GB)'), pool: x.pool, bus, cache });
    } else if (x.source === 'file') {
      if (!o.volumes.some((v) => v.path === x.path)) throw bad('An existing disk must be a file in a storage location');
      extraDisks.push({ source: 'file', path: x.path as string, bus, cache });
    } else if (x.source === 'device') {
      const drive = host.drives.find((v) => v.path === x.path);
      if (!drive) throw bad('A drive of the server is chosen from the list (by its /dev/disk/by-id or by-path name)');
      if (drive.inUse) throw bad(`${drive.name} holds this server's system or is mounted: it cannot be given to a VM`);
      extraDisks.push({ source: 'device', path: drive.path, bus, cache });
    } else throw bad('A disk is new, an existing file or a drive of the server');
  }
  const paths = extraDisks.flatMap((x) => ('path' in x ? [x.path] : []));
  if (new Set(paths).size !== paths.length) throw bad('The same disk is given twice');

  const plugged = list(input.usbDevices).length ? await usbPorts() : {};
  const usb = list(input.usbDevices).map((raw) => {
    const u = (raw ?? {}) as { id?: unknown; optional?: unknown; bootOrder?: unknown };
    if (typeof u.id !== 'string' || !USB_ID.test(u.id)) throw bad('USB devices are given as vendor:product, such as 13fe:6700');
    const [model, place] = u.id.split('@') as [string, string | undefined];
    let at: DomainSpec['usb'][number]['at'];
    if (place?.includes('-')) {
      // By its port: the device number it has there now, or (not plugged in) the one it had.
      const now = plugged[place];
      const had = o.keptUsb?.[u.id];
      if (now && `${now.vendor}:${now.product}` === model) at = { bus: now.bus, device: now.device, port: place };
      else if (had) at = { ...had, port: place };
      else throw bad(`No USB device ${model} is plugged into USB port ${place}`);
    } else if (place) {
      const [bus, device] = place.split('.').map(Number) as [number, number];
      at = { bus, device, port: null };
    }
    return { id: u.id, optional: u.optional === true, bootOrder: u.bootOrder == null ? null : int(u.bootOrder, 1, 20, 1, 'Boot order'), at };
  });
  const inputs = list(input.inputs).map((p) => {
    if (!host.inputs.some((i) => i.path === p)) throw bad(`This server has no keyboard or mouse ${String(p)}`);
    return p as string;
  });

  const icon = input.icon == null || input.icon === '' ? null : String(input.icon);
  if (icon && !(OS_FAMILIES as readonly string[]).includes(icon)) throw bad('Unknown icon');
  const webUi = input.webUi == null || input.webUi === '' ? null : String(input.webUi);
  if (webUi && !/^https?:\/\/[^\s<>"']{1,300}$/.test(webUi)) throw bad('WebUI: an address that starts with http:// or https://');
  const protocol = oneOf(input.consoleProtocol, ['vnc', 'spice'] as const, 'vnc', 'Console protocol');
  if (protocol === 'spice' && !host.spice) throw bad('QEMU on this server has no SPICE support. Use VNC.');
  if (input.vncPassword != null && !/^[\x21-\x7e]{1,8}$/.test(String(input.vncPassword))) throw bad('VNC password: 1 to 8 letters, digits or signs, no spaces');
  if (input.keymap != null && !/^[a-z]{2,4}(-[a-z]{2})?$/.test(String(input.keymap))) throw bad('Unknown keyboard layout');

  return {
    icon,
    webUi,
    kvm: o.kvm,
    windows,
    vcpus,
    pinnedCpus,
    cpuMode: oneOf(input.cpuMode, ['host-passthrough', 'emulated'] as const, 'host-passthrough', 'CPU mode'),
    migratable: typeof input.migratable === 'boolean' ? input.migratable : null,
    topology,
    memoryMb,
    maxMemoryMb,
    machine,
    firmware,
    usbController: input.usbController ? oneOf(input.usbController, ['ehci', 'xhci-nec', 'xhci-qemu'] as const, 'ehci', 'USB controller') : null,
    boot,
    // Windows runs faster with Hyper-V's helpers and keeps local time; a VM with a graphics card of the server keeps all its memory.
    hyperv: typeof input.hyperv === 'boolean' ? input.hyperv : windows,
    clock: oneOf(input.clock, ['utc', 'localtime'] as const, windows ? 'localtime' : 'utc', 'Clock'),
    balloon: typeof input.balloon === 'boolean' ? input.balloon : !list(input.gpus).length,
    shares,
    pci,
    multifunction,
    roms,
    sound,
    video: oneOf(input.video, ['qxl', 'virtio', 'vga', 'cirrus', 'vmvga'] as const, d.video ?? (windows ? 'vga' : 'virtio'), 'Video driver'),
    displays: input.displays == null ? null : int(input.displays, 1, 4, 1, 'Displays'),
    videoMemoryMb: input.videoMemoryMb == null ? null : int(input.videoMemoryMb, 16, 256, 16, 'Video memory (MB)'),
    console: {
      protocol,
      port: input.vncPort == null ? null : int(input.vncPort, 5900, 65535, 5900, 'Console port'),
      password: input.vncPassword == null ? null : String(input.vncPassword),
      keymap: input.keymap == null ? null : String(input.keymap),
      copyPaste: input.copyPaste === true,
    },
    nics,
    usb,
    inputs,
    diskBus,
    diskCache,
    extraDisks,
  };
}

/** The ISO for a CD drive: a file in a storage location (null = none given). */
export function isoOf(v: unknown, volumes: { path: string }[], what: string): string | null {
  if (v == null || v === '') return null;
  if (!volumes.some((x) => x.path === v)) throw bad(`${what} must be a file in a storage location`);
  return v as string;
}
