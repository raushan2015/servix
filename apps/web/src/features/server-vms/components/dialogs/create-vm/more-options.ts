// Author: RAUSHAN KUMAR CHAUDHARY
import type { z } from 'zod';
import type { VmConfig, VmDiskBus, VmDiskCache } from '@servix/types';
import type { createVmSchema } from '@servix/validation';

type Input = z.input<typeof createVmSchema>;

/** A disk beside the first. Edit VM: `target` is a disk the VM has already (its file is `path`). */
export interface ExtraDiskForm {
  target?: string;
  source: 'new' | 'file' | 'device';
  sizeGb: string;
  pool: string;
  path: string;
  bus: VmDiskBus;
  cache: VmDiskCache;
  /** Edit VM: the size of a disk the VM has. */
  capacity?: number | null;
}

/** A network card beside the first; source is "network:default" or "bridge:br0". */
export interface ExtraNicForm {
  source: string;
  model: NonNullable<Input['nicModel']>;
  mac: string;
}

/**
 * The sections under the main fields of Create VM and Edit VM. '' means "automatic": the
 * option is not sent and the server picks what fits the system being installed.
 */
export interface MoreOptions {
  cpuMode: '' | NonNullable<Input['cpuMode']>;
  migratable: '' | 'on' | 'off';
  pinnedCpus: number[];
  /** Sockets × cores × threads, when the system inside should see them so ('' each = libvirt's own). */
  topology: boolean;
  sockets: string;
  cores: string;
  threads: string;
  maxMemoryMb: string;
  machine: '' | NonNullable<Input['machine']>;
  firmware: '' | NonNullable<Input['firmware']>;
  usbController: '' | NonNullable<Input['usbController']>;
  /** Place of each device in the start order ('' = never started from). */
  bootHd: string;
  bootCdrom: string;
  bootNetwork: string;
  /** Show a start-order place for USB devices too. */
  usbBoot: boolean;
  hyperv: '' | 'on' | 'off';
  clock: '' | 'utc' | 'localtime';
  balloon: '' | 'on' | 'off';
  icon: string;
  webUi: string;
  consoleProtocol: 'vnc' | 'spice';
  copyPaste: boolean;
  displays: string;
  videoMemoryMb: string;
  shares: { mode: '9p' | 'virtiofs'; path: string; tag: string }[];
  /** Graphics cards of the server; rom = its firmware file (vBIOS); multifunction = its sound output comes along. */
  gpus: { address: string; rom: string; multifunction: boolean }[];
  sounds: string[];
  soundModel: '' | NonNullable<Input['soundModel']>;
  pciDevices: string[];
  video: '' | NonNullable<Input['video']>;
  vncPort: string;
  vncPassword: string;
  keymap: string;
  nicModel: '' | NonNullable<Input['nicModel']>;
  mac: string;
  extraNics: ExtraNicForm[];
  diskBus: '' | VmDiskBus;
  diskCache: VmDiskCache;
  extraDisks: ExtraDiskForm[];
  driversIsoPath: string;
  /** USB devices given to the VM, by vendor:product. optional: the VM also starts without it; boot: its place in the start order. */
  usb: Record<string, { optional: boolean; boot: string }>;
  inputs: string[];
}

export const NO_MORE: MoreOptions = {
  cpuMode: '',
  migratable: '',
  pinnedCpus: [],
  topology: false,
  sockets: '1',
  cores: '',
  threads: '1',
  maxMemoryMb: '',
  machine: '',
  firmware: '',
  usbController: '',
  bootHd: '1',
  bootCdrom: '2',
  bootNetwork: '',
  usbBoot: false,
  hyperv: '',
  clock: '',
  balloon: '',
  icon: '',
  webUi: '',
  consoleProtocol: 'vnc',
  copyPaste: false,
  displays: '',
  videoMemoryMb: '',
  shares: [],
  gpus: [],
  sounds: [],
  soundModel: '',
  pciDevices: [],
  video: '',
  vncPort: '',
  vncPassword: '',
  keymap: '',
  nicModel: '',
  mac: '',
  extraNics: [],
  diskBus: '',
  diskCache: 'default',
  extraDisks: [],
  driversIsoPath: '',
  usb: {},
  inputs: [],
};

/** A fresh network card address in the range kept for QEMU/KVM machines (52:54:00). */
export function randomMac(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(3));
  return ['52', '54', '00', ...[...bytes].map((b) => b.toString(16).padStart(2, '0'))].join(':');
}

const GiB = 1024 ** 3;
const yes = (v: boolean) => (v ? 'on' : 'off');

/** Edit VM: the sections filled with what the VM has. */
export function moreFromConfig(c: VmConfig): MoreOptions {
  const usbBoot = c.usbDevices.some((u) => u.bootOrder != null);
  const place = (v: number | undefined) => (v == null ? '' : String(v));
  return {
    ...NO_MORE,
    cpuMode: c.cpuMode,
    migratable: c.migratable == null ? '' : yes(c.migratable),
    pinnedCpus: c.pinnedCpus,
    topology: !!c.topology,
    sockets: String(c.topology?.sockets ?? 1),
    cores: String(c.topology?.cores ?? ''),
    threads: String(c.topology?.threads ?? 1),
    maxMemoryMb: c.maxMemoryMb !== c.memoryMb ? String(c.maxMemoryMb) : '',
    machine: c.machine,
    firmware: c.firmware,
    usbController: c.usbController ?? '',
    bootHd: place(c.bootOrder.hd),
    bootCdrom: place(c.bootOrder.cdrom),
    bootNetwork: place(c.bootOrder.network),
    usbBoot,
    hyperv: yes(c.hyperv),
    clock: c.clock,
    balloon: yes(c.balloon),
    icon: c.icon ?? '',
    webUi: c.webUi ?? '',
    consoleProtocol: c.consoleProtocol,
    copyPaste: c.copyPaste,
    displays: c.displays ? String(c.displays) : '',
    videoMemoryMb: c.videoMemoryMb ? String(c.videoMemoryMb) : '',
    shares: c.shares,
    gpus: c.gpus.map((g) => ({ address: g.address, rom: g.rom ?? '', multifunction: g.multifunction })),
    sounds: c.sounds,
    soundModel: c.soundModel ?? '',
    pciDevices: c.pciDevices,
    video: c.video,
    vncPort: c.vncPort ? String(c.vncPort) : '',
    vncPassword: c.vncPassword ?? '',
    keymap: c.keymap ?? '',
    nicModel: c.nics[0]?.model ?? '',
    mac: c.nics[0]?.mac ?? '',
    extraNics: c.nics.slice(1).map((n) => ({ source: `${n.kind}:${n.source}`, model: n.model, mac: n.mac })),
    diskBus: c.disks[0]?.bus ?? '',
    diskCache: c.disks[0]?.cache ?? 'default',
    extraDisks: c.disks.slice(1).map((d) => ({ target: d.target, source: d.kind === 'device' ? 'device' : 'file', sizeGb: d.capacity ? String(Math.ceil(d.capacity / GiB)) : '', pool: '', path: d.path, bus: d.bus, cache: d.cache, capacity: d.capacity })),
    driversIsoPath: c.cdroms[1] ?? '',
    usb: Object.fromEntries(c.usbDevices.map((u) => [u.id, { optional: u.optional, boot: u.bootOrder == null ? '' : String(u.bootOrder) }])),
    inputs: c.inputs,
  };
}

/** The part of the create (or edit) request these options fill in; what is left on automatic is left out. */
export function moreInput(m: MoreOptions) {
  const place = (v: string) => (v ? Number(v) : undefined);
  const asUsual = m.bootHd === '1' && m.bootCdrom === '2' && !m.bootNetwork;
  const qxl = m.video === 'qxl';
  const onOff = (v: '' | 'on' | 'off') => (v ? v === 'on' : undefined);
  const shares = m.shares.filter((s) => s.path.trim() || s.tag.trim()).map((s) => ({ ...s, path: s.path.trim(), tag: s.tag.trim() }));
  return {
    cpuMode: m.cpuMode || undefined,
    migratable: m.cpuMode === 'emulated' || !m.migratable ? undefined : m.migratable === 'on',
    pinnedCpus: m.pinnedCpus.length ? m.pinnedCpus : undefined,
    topology: m.topology ? { sockets: Number(m.sockets) || 0, cores: Number(m.cores) || 0, threads: Number(m.threads) || 0 } : undefined,
    maxMemoryMb: m.maxMemoryMb ? Number(m.maxMemoryMb) : undefined,
    machine: m.machine || undefined,
    firmware: m.firmware || undefined,
    usbController: m.usbController || undefined,
    bootOrder: asUsual
      ? undefined
      : { hd: place(m.bootHd), cdrom: place(m.bootCdrom), network: place(m.bootNetwork) },
    hyperv: onOff(m.hyperv),
    clock: m.clock || undefined,
    balloon: onOff(m.balloon),
    icon: m.icon || undefined,
    webUi: m.webUi.trim() || undefined,
    consoleProtocol: m.consoleProtocol === 'spice' ? ('spice' as const) : undefined,
    copyPaste: m.copyPaste || undefined,
    displays: m.displays && (qxl || m.video === 'virtio') ? Number(m.displays) : undefined,
    videoMemoryMb: m.videoMemoryMb && qxl ? Number(m.videoMemoryMb) : undefined,
    shares: shares.length ? shares : undefined,
    gpus: m.gpus.filter((g) => g.address).length
      ? m.gpus.filter((g) => g.address).map((g) => ({ address: g.address, rom: g.rom.trim() || undefined, multifunction: g.multifunction }))
      : undefined,
    sounds: m.sounds.length ? m.sounds : undefined,
    soundModel: m.soundModel || undefined,
    pciDevices: m.pciDevices.length ? m.pciDevices : undefined,
    video: m.video || undefined,
    vncPort: m.vncPort ? Number(m.vncPort) : undefined,
    vncPassword: m.vncPassword || undefined,
    keymap: (m.keymap || undefined) as Input['keymap'],
    nicModel: m.nicModel || undefined,
    mac: m.mac.trim() || undefined,
    extraNics: m.extraNics.length
      ? m.extraNics.map((n) => {
          const [kind, ...name] = n.source.split(':');
          return { kind: kind as 'network' | 'bridge', source: name.join(':'), model: n.model, mac: n.mac.trim() || undefined };
        })
      : undefined,
    diskBus: m.diskBus || undefined,
    diskCache: m.diskCache === 'default' ? undefined : m.diskCache,
    extraDisks: m.extraDisks.length
      ? m.extraDisks.map((d) =>
          d.target
            ? { target: d.target, source: d.source, bus: d.bus, cache: d.cache }
            : d.source === 'new'
              ? { source: 'new' as const, sizeGb: Number(d.sizeGb) || 0, pool: d.pool, bus: d.bus, cache: d.cache }
              : { source: d.source, path: d.path || undefined, bus: d.bus, cache: d.cache },
        )
      : undefined,
    driversIsoPath: m.driversIsoPath || undefined,
    usbDevices: Object.keys(m.usb).length
      ? Object.entries(m.usb).map(([id, u]) => ({
          id,
          optional: u.optional,
          bootOrder: m.usbBoot ? place(u.boot) : undefined,
        }))
      : undefined,
    inputs: m.inputs.length ? m.inputs : undefined,
  } satisfies Partial<Input>;
}

/** Which section a field error belongs to (that section opens to show it). */
export const SECTION_FIELDS = {
  cpu: ['cpuMode', 'migratable', 'pinnedCpus', 'maxMemoryMb', 'topology'],
  look: ['icon', 'webUi'],
  machine: ['machine', 'firmware', 'usbController', 'bootOrder', 'hyperv', 'clock', 'balloon'],
  disks: ['diskBus', 'diskCache', 'extraDisks', 'driversIsoPath'],
  display: ['gpus', 'sounds', 'soundModel', 'video', 'vncPort', 'vncPassword', 'keymap', 'consoleProtocol', 'displays', 'videoMemoryMb'],
  network: ['nicModel', 'mac', 'extraNics'],
  share: ['shares'],
  pci: ['pciDevices'],
  usb: ['usbDevices', 'inputs'],
} as const;
