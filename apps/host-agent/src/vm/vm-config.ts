// Author: RAUSHAN KUMAR CHAUDHARY
import type { VmConfig, VmCreateOptions, VmDiskBus, VmDiskCache } from '@servix/types';
import type { DomainSpec, KeptXml } from './domain-xml.js';
import { unxml } from './virsh.js';
import { child, elements, text, type XmlEl } from './xml-tree.js';
import { aliasPort } from './usb-ports.js';

const BUSES: VmDiskBus[] = ['virtio', 'sata', 'scsi', 'ide', 'usb'];
const CACHES: VmDiskCache[] = ['default', 'none', 'writeback', 'writethrough', 'directsync', 'unsafe'];
const USB_MODELS: Record<string, NonNullable<VmConfig['usbController']>> = { 'qemu-xhci': 'xhci-qemu', 'nec-xhci': 'xhci-nec', 'ich9-ehci1': 'ehci' };
const SOUNDS = ['ich9', 'ich6', 'ac97'] as const;
/** Servix's own element of the domain's metadata, by both its names. */
const OWN_METADATA = ['servix:vm', 'techshan:vm'];
const VIDEOS = ['qxl', 'virtio', 'vga', 'cirrus', 'vmvga'] as const;

/** A disk or CD drive of a definition, as the form (or Edit VM) knows it. */
export interface ParsedDrive {
  device: 'disk' | 'cdrom';
  target: string;
  bus: VmDiskBus;
  path: string | null;
  kind: 'file' | 'device';
  format: 'qcow2' | 'raw';
  cache: VmDiskCache;
}

/** <domain>, its direct children and its devices. */
export function domainParts(xml: string) {
  const root = elements(xml).find((e) => e.name === 'domain');
  if (!root) throw new Error('Not a domain definition');
  const top = elements(root.inner);
  const devices = elements(top.find((e) => e.name === 'devices')?.inner ?? '');
  return { root, top, devices, get: (name: string) => top.find((e) => e.name === name) };
}

const mib = (el: XmlEl | undefined): number | null => {
  const n = Number(text(el));
  if (!el || !Number.isFinite(n)) return null;
  const unit = (el.attrs.unit ?? 'KiB').toLowerCase();
  const bytes = { b: 1, bytes: 1, k: 1024, kib: 1024, kb: 1000, m: 1024 ** 2, mib: 1024 ** 2, mb: 1000 ** 2, g: 1024 ** 3, gib: 1024 ** 3, gb: 1000 ** 3 }[unit] ?? 1024;
  return Math.round((n * bytes) / 1024 ** 2);
};

/** "0x0000" "0x01" "0x00" "0x0" → 0000:01:00.0 */
const pciOf = (a: Record<string, string> | undefined) =>
  a?.bus ? `${(a.domain ?? '0x0000').slice(2).padStart(4, '0')}:${a.bus.slice(2).padStart(2, '0')}:${(a.slot ?? '0x0').slice(2).padStart(2, '0')}.${(a.function ?? '0x0').slice(2)}` : null;

/** Disks and CD drives that are a file or a drive of the server (others — network disks, floppies — are not the form's). Pure. */
export function parseDrives(devices: XmlEl[]): ParsedDrive[] {
  return devices.flatMap((d) => {
    if (d.name !== 'disk' || !['disk', 'cdrom'].includes(d.attrs.device ?? 'disk') || !['file', 'block'].includes(d.attrs.type ?? '')) return [];
    const target = child(d.inner, 'target');
    if (!target?.attrs.dev) return [];
    const source = child(d.inner, 'source');
    const driver = child(d.inner, 'driver');
    const bus = (target.attrs.bus ?? 'virtio') as VmDiskBus;
    return [
      {
        device: (d.attrs.device ?? 'disk') as ParsedDrive['device'],
        target: target.attrs.dev,
        bus: BUSES.includes(bus) ? bus : 'sata',
        path: source ? unxml(source.attrs.file ?? source.attrs.dev ?? '') || null : null,
        kind: d.attrs.type === 'block' ? 'device' : 'file',
        format: driver?.attrs.type === 'qcow2' ? 'qcow2' : 'raw',
        cache: CACHES.includes(driver?.attrs.cache as VmDiskCache) ? (driver!.attrs.cache as VmDiskCache) : 'default',
      },
    ];
  });
}

/** PCI devices of the server in the definition, with where each sits inside the VM. */
function pciHostdevs(devices: XmlEl[]) {
  return devices.flatMap((d) => {
    if (d.name !== 'hostdev' || d.attrs.type !== 'pci') return [];
    const address = pciOf(child(child(d.inner, 'source')?.inner ?? '', 'address')?.attrs);
    if (!address) return [];
    // The source's own <address> sits inside <source>: one directly in <hostdev> is where the card sits inside the VM.
    const guest = child(d.inner, 'address');
    return [{ address, rom: child(d.inner, 'rom')?.attrs.file ?? null, guest: guest?.raw ?? null, slot: guest?.attrs.bus ? `${guest.attrs.bus}/${guest.attrs.slot}` : null }];
  });
}

/** Cards that are given to the VM as one card with several functions (sharing a slot inside the VM). */
function multifunctionSet(hostdevs: ReturnType<typeof pciHostdevs>): Set<string> {
  const bySlot = new Map<string, string[]>();
  for (const h of hostdevs) if (h.slot) bySlot.set(h.slot, [...(bySlot.get(h.slot) ?? []), h.address]);
  return new Set([...bySlot.values()].filter((a) => a.length > 1).flat());
}

/** Servix's own metadata (servix:vm; techshan:vm on VMs made before 1.0.314): icon, web address and the sign-in of a system Servix installed. */
export function ownMetadata(metadata: XmlEl | undefined) {
  const own = elements(metadata?.inner ?? '').find((e) => OWN_METADATA.includes(e.name))?.attrs ?? {};
  return {
    icon: own.icon ? unxml(own.icon) : null,
    webUi: own.webui ? unxml(own.webui) : null,
    login: own.users && own.password != null ? { users: unxml(own.users).split(','), password: unxml(own.password) } : null,
  };
}

/**
 * The saved definition (dumpxml --inactive --security-info) in the shape of the Create VM form.
 * Pure (tested); `extra` is what is not in the definition itself.
 */
/**
 * USB devices of the server a VM is given: vendor:product; one of two of the same model as vendor:product@port
 * (the port it is given by) or, set by hand, @bus.device — with the bus and device number it has in the definition.
 */
export function usbGiven(devices: XmlEl[]) {
  return devices.flatMap((d) => {
    if (d.name !== 'hostdev' || d.attrs.type !== 'usb') return [];
    const source = child(d.inner, 'source');
    const vendor = child(source?.inner ?? '', 'vendor')?.attrs.id;
    const product = child(source?.inner ?? '', 'product')?.attrs.id;
    if (!vendor || !product) return [];
    const order = child(d.inner, 'boot')?.attrs.order;
    const at = child(source?.inner ?? '', 'address')?.attrs;
    const pinned = at?.bus && at.device ? { bus: Number(at.bus), device: Number(at.device) } : null;
    const port = aliasPort(child(d.inner, 'alias')?.attrs.name);
    const place = port ? `@${port}` : pinned ? `@${pinned.bus}.${pinned.device}` : '';
    return [{ id: `${vendor.replace(/^0x/, '')}:${product.replace(/^0x/, '')}`.toLowerCase() + place, optional: source?.attrs.startupPolicy === 'optional', bootOrder: order ? Number(order) : null, pinned }];
  });
}

export function parseConfig(
  xml: string,
  host: Pick<VmCreateOptions, 'gpus' | 'audio'>,
  extra: { autostart: boolean; running: boolean; capacities: Record<string, number | null> },
): VmConfig {
  const { devices, get } = domainParts(xml);
  const os = get('os');
  const osParts = elements(os?.inner ?? '');
  const cpu = get('cpu');
  const cpuParts = elements(cpu?.inner ?? '');
  const features = elements(get('features')?.inner ?? '');
  const vcpu = get('vcpu');
  const vcpus = Number(vcpu?.attrs.current ?? text(vcpu)) || 1;
  const pins = elements(get('cputune')?.inner ?? '').filter((e) => e.name === 'vcpupin');
  const pinnedCpus = pins.length === vcpus && pins.every((p) => /^\d+$/.test(p.attrs.cpuset ?? ''))
    ? pins.sort((a, b) => Number(a.attrs.vcpu) - Number(b.attrs.vcpu)).map((p) => Number(p.attrs.cpuset))
    : [];
  const topo = cpuParts.find((e) => e.name === 'topology')?.attrs;
  const uefi = os?.attrs.firmware === 'efi' || osParts.some((e) => e.name === 'loader' && e.attrs.type === 'pflash');
  const tpm = devices.some((d) => d.name === 'tpm');
  const drives = parseDrives(devices);
  const nics = devices.flatMap((d) => {
    if (d.name !== 'interface' || !['network', 'bridge'].includes(d.attrs.type ?? '')) return [];
    const mac = child(d.inner, 'mac')?.attrs.address?.toLowerCase();
    const source = child(d.inner, 'source')?.attrs[d.attrs.type!];
    return mac && source ? [{ kind: d.attrs.type as 'network' | 'bridge', source, model: child(d.inner, 'model')?.attrs.type ?? 'rtl8139', mac }] : [];
  });
  const usbHostdevs = usbGiven(devices).map(({ id, optional, bootOrder }) => ({ id, optional, bootOrder }));

  // The start order: in <os>, or numbers on the devices themselves (USB devices keep theirs).
  const bootOrder: VmConfig['bootOrder'] = {};
  const listed = osParts.filter((e) => e.name === 'boot').map((e) => e.attrs.dev);
  if (listed.length) listed.forEach((dev, i) => dev && ['hd', 'cdrom', 'network'].includes(dev) && (bootOrder[dev as 'hd'] ??= i + 1));
  else {
    const numbered = devices.flatMap((d) => {
      const n = Number(child(d.inner, 'boot')?.attrs.order);
      if (!n || (d.name !== 'disk' && d.name !== 'interface')) return [];
      return [{ n, dev: d.name === 'interface' ? ('network' as const) : d.attrs.device === 'cdrom' ? ('cdrom' as const) : ('hd' as const) }];
    });
    numbered.sort((a, b) => a.n - b.n).forEach((x, i) => (bootOrder[x.dev] ??= i + 1));
  }

  const graphics = devices.filter((d) => d.name === 'graphics');
  const vnc = graphics.find((g) => g.attrs.type === 'vnc');
  const spice = graphics.find((g) => g.attrs.type === 'spice');
  const screen = spice ?? vnc;
  const fixedPort = screen && screen.attrs.autoport === 'no' && Number(screen.attrs.port) > 0 ? Number(screen.attrs.port) : null;
  const videoModel = child(devices.find((d) => d.name === 'video')?.inner ?? '', 'model')?.attrs;
  const video = (VIDEOS as readonly string[]).includes(videoModel?.type ?? '') ? (videoModel!.type as VmConfig['video']) : 'virtio';
  const hostdevs = pciHostdevs(devices);
  const mf = multifunctionSet(hostdevs);
  const gpus: VmConfig['gpus'] = [];
  const sounds: string[] = [];
  const pciDevices: string[] = [];
  for (const h of hostdevs) {
    const gpu = host.gpus.find((g) => g.address === h.address);
    if (gpu) gpus.push({ address: h.address, rom: h.rom ? unxml(h.rom) : null, multifunction: mf.has(h.address) && gpu.functions.some((f) => mf.has(f)) });
  }
  // A function that came along with its graphics card is part of that card.
  const along = new Set(gpus.filter((g) => g.multifunction).flatMap((g) => host.gpus.find((x) => x.address === g.address)!.functions));
  for (const h of hostdevs) {
    if (gpus.some((g) => g.address === h.address) || along.has(h.address)) continue;
    if (host.audio.some((a) => a.address === h.address)) sounds.push(h.address);
    else pciDevices.push(h.address);
  }
  const sound = devices.find((d) => d.name === 'sound')?.attrs.model;
  const own = ownMetadata(get('metadata'));
  const memoryMb = mib(get('memory')) ?? 1024;
  return {
    name: text(get('name')) ?? '',
    running: extra.running,
    description: unxml(text(get('description')) ?? text(get('title')) ?? ''),
    vcpus,
    memoryMb: mib(get('currentMemory')) ?? memoryMb,
    maxMemoryMb: memoryMb,
    cpuMode: cpu?.attrs.mode === 'custom' ? 'emulated' : 'host-passthrough',
    migratable: cpu?.attrs.migratable === 'on' ? true : cpu?.attrs.migratable === 'off' ? false : null,
    pinnedCpus,
    topology: topo ? { sockets: Number(topo.sockets) || 1, cores: Number(topo.cores) || 1, threads: Number(topo.threads) || 1 } : null,
    machine: /q35/.test(child(os?.inner ?? '', 'type')?.attrs.machine ?? 'q35') ? 'q35' : 'i440fx',
    firmware: uefi ? (tpm ? 'uefi-tpm' : 'uefi') : 'bios',
    usbController: USB_MODELS[devices.find((d) => d.name === 'controller' && d.attrs.type === 'usb')?.attrs.model ?? ''] ?? null,
    bootOrder,
    hyperv: features.some((f) => f.name === 'hyperv'),
    clock: get('clock')?.attrs.offset === 'localtime' ? 'localtime' : 'utc',
    balloon: devices.find((d) => d.name === 'memballoon')?.attrs.model !== 'none',
    icon: own.icon,
    webUi: own.webUi,
    consoleProtocol: spice ? 'spice' : 'vnc',
    copyPaste:
      (spice ? child(spice.inner, 'clipboard')?.attrs.copypaste === 'yes' : false) ||
      devices.some((d) => d.name === 'channel' && d.attrs.type === 'qemu-vdagent'),
    video,
    displays: videoModel?.heads && Number(videoModel.heads) > 1 ? Number(videoModel.heads) : null,
    videoMemoryMb: video === 'qxl' && videoModel?.vgamem ? Math.round(Number(videoModel.vgamem) / 1024) : null,
    vncPort: fixedPort,
    vncPassword: screen?.attrs.passwd ? unxml(screen.attrs.passwd) : null,
    keymap: screen?.attrs.keymap ?? null,
    gpus,
    sounds,
    soundModel: (SOUNDS as readonly string[]).includes(sound ?? '') ? (sound as VmConfig['soundModel']) : null,
    pciDevices,
    disks: drives.flatMap((d) => (d.device === 'disk' && d.path ? [{ target: d.target, path: d.path, kind: d.kind, bus: d.bus, cache: d.cache, capacity: extra.capacities[d.target] ?? null }] : [])),
    cdroms: drives.filter((d) => d.device === 'cdrom').map((d) => d.path),
    nics,
    shares: devices.flatMap((d) => {
      if (d.name !== 'filesystem' || (d.attrs.type ?? 'mount') !== 'mount') return [];
      const dir = child(d.inner, 'source')?.attrs.dir;
      const tag = child(d.inner, 'target')?.attrs.dir;
      return dir && tag ? [{ mode: child(d.inner, 'driver')?.attrs.type === 'virtiofs' ? ('virtiofs' as const) : ('9p' as const), path: unxml(dir), tag: unxml(tag) }] : [];
    }),
    usbDevices: usbHostdevs,
    inputs: devices.flatMap((d) => (d.name === 'input' && d.attrs.type === 'evdev' && child(d.inner, 'source')?.attrs.dev ? [unxml(child(d.inner, 'source')!.attrs.dev!)] : [])),
    autostart: extra.autostart,
  };
}

/** Top-level elements the definition is made of anew; any other is kept. */
const MADE_TOP = new Set(['name', 'uuid', 'description', 'metadata', 'memory', 'currentMemory', 'vcpu', 'cputune', 'os', 'features', 'cpu', 'clock', 'on_poweroff', 'on_reboot', 'on_crash', 'devices']);

/** Is this device one the form makes (so the old one goes)? */
function madeDevice(d: XmlEl, tpmSame: boolean): boolean {
  switch (d.name) {
    case 'disk':
      return ['disk', 'cdrom'].includes(d.attrs.device ?? 'disk') && ['file', 'block'].includes(d.attrs.type ?? '') && !!child(d.inner, 'target');
    case 'controller':
    case 'graphics':
    case 'video':
    case 'input':
    case 'memballoon':
    case 'audio':
    case 'emulator':
      return true;
    case 'interface':
      return ['network', 'bridge'].includes(d.attrs.type ?? '') && !!child(d.inner, 'mac');
    case 'sound':
      return (SOUNDS as readonly string[]).includes(d.attrs.model ?? '');
    case 'hostdev':
      return d.attrs.type === 'pci' || (d.attrs.type === 'usb' && !!child(child(d.inner, 'source')?.inner ?? '', 'vendor'));
    case 'filesystem':
      return (d.attrs.type ?? 'mount') === 'mount' && !!child(d.inner, 'source')?.attrs.dir;
    case 'channel': {
      const name = child(d.inner, 'target')?.attrs.name;
      return name === 'org.qemu.guest_agent.0' || name === 'com.redhat.spice.0';
    }
    case 'rng':
      return child(d.inner, 'backend')?.attrs.model === 'random';
    case 'tpm':
      return !tpmSame;
    default:
      return false;
  }
}

/**
 * Edit VM: what of the old definition stays beside what the form makes anew — the parts the form has no field
 * for, the firmware while it stays the same, and where each device that stays sat inside the machine. Pure (tested).
 */
export function keptFrom(xml: string, old: VmConfig, next: Pick<DomainSpec, 'machine' | 'firmware' | 'cpuMode' | 'clock' | 'hyperv' | 'shares' | 'multifunction'>): KeptXml {
  const { root, top, devices, get } = domainParts(xml);
  const machineSame = old.machine === next.machine;
  const firmwareSame = old.firmware === next.firmware || (old.firmware !== 'bios' && next.firmware !== 'bios');
  const os = get('os');
  const virtiofs = next.shares.some((s) => s.mode === 'virtiofs');
  const keptTop = top.filter((e) => !MADE_TOP.has(e.name) && !(virtiofs && e.name === 'memoryBacking'));
  const cpu = get('cpu');
  const cpuSame = (cpu?.attrs.mode === 'custom' ? 'emulated' : 'host-passthrough') === next.cpuMode;
  const featureEls = elements(get('features')?.inner ?? '');
  const addresses: Record<string, string> = {};
  if (machineSame) {
    const addr = (d: XmlEl) => child(d.inner, 'address')?.raw;
    const drives = parseDrives(devices);
    for (const d of devices) {
      const a = addr(d);
      if (!a) continue;
      if (d.name === 'disk') {
        const p = drives.find((x) => x.target === child(d.inner, 'target')?.attrs.dev);
        if (p?.device === 'disk' && p.path) addresses[`disk:${p.bus}:${p.path}`] = a;
        if (p?.device === 'cdrom') addresses[`cdrom:${p.bus}:${p.target}`] = a;
      } else if (d.name === 'interface') {
        const mac = child(d.inner, 'mac')?.attrs.address?.toLowerCase();
        if (mac) addresses[`nic:${mac}`] = a;
      } else if (d.name === 'video' && !addresses.video) addresses.video = a;
      else if (d.name === 'memballoon') addresses.balloon = a;
      // A USB 3 controller is one device; USB 2 (EHCI) is four, made anew.
      else if (d.name === 'controller' && d.attrs.type === 'usb' && USB_MODELS[d.attrs.model ?? '']?.startsWith('xhci')) {
        addresses[`usb:${USB_MODELS[d.attrs.model!]}`] = a;
        // Its number of ports, as it was ('' = none named, libvirt's own choice).
        addresses[`usb-ports:${USB_MODELS[d.attrs.model!]}`] = d.attrs.ports ?? '';
      }
      else if (d.name === 'rng') addresses.rng = a;
      else if (d.name === 'filesystem') {
        const tag = child(d.inner, 'target')?.attrs.dir;
        if (tag) addresses[`fs:${unxml(tag)}`] = a;
      }
    }
    // A card keeps its place while it stays a card of one function, or of the same several functions.
    const hostdevs = pciHostdevs(devices);
    const mf = multifunctionSet(hostdevs);
    const nextMf = new Set(next.multifunction);
    const sameCards = next.multifunction.every((a) => mf.has(a)) && [...mf].every((a) => nextMf.has(a) || !hostdevs.some((h) => h.address === a));
    for (const h of hostdevs) {
      const a = h.guest;
      if (a && (mf.has(h.address) === nextMf.has(h.address)) && (!nextMf.has(h.address) || sameCards)) addresses[`pci:${h.address}`] = a;
    }
  }
  return {
    domainAttrs: Object.entries(root.attrs)
      .filter(([k]) => k !== 'type' && k !== 'id')
      .map(([k, v]) => ` ${k}="${v}"`)
      .join(''),
    top: keptTop.map((e) => e.raw).join(''),
    metadata: elements(get('metadata')?.inner ?? '')
      .filter((e) => e.name !== 'libosinfo:libosinfo' && !OWN_METADATA.includes(e.name))
      .map((e) => e.raw)
      .join(''),
    machineType: machineSame ? (child(os?.inner ?? '', 'type')?.attrs.machine ?? null) : null,
    os: firmwareSame && os
      ? {
          attrs: Object.entries(os.attrs).map(([k, v]) => ` ${k}="${v}"`).join(''),
          inner: elements(os.inner).filter((e) => e.name !== 'type' && e.name !== 'boot').map((e) => e.raw).join(''),
        }
      : null,
    features: featureEls
      .filter((f) => !['acpi', 'apic', 'hyperv'].includes(f.name) && !(f.name === 'smm' && next.machine !== 'q35'))
      .map((f) => f.raw)
      .join(''),
    hyperv: next.hyperv ? (featureEls.find((f) => f.name === 'hyperv')?.raw ?? null) : null,
    cpu: cpuSame
      ? elements(cpu?.inner ?? '')
          .filter((e) => e.name !== 'topology' && e.name !== 'model' && !(e.name === 'feature' && e.attrs.name === 'svm' && next.cpuMode === 'emulated'))
          .map((e) => e.raw)
          .join('')
      : '',
    cputune: elements(get('cputune')?.inner ?? '')
      .filter((e) => e.name !== 'vcpupin')
      .map((e) => e.raw)
      .join(''),
    clock: get('clock')?.attrs.offset === next.clock ? (get('clock')?.raw ?? null) : null,
    controllers: machineSame ? devices.filter((d) => d.name === 'controller' && d.attrs.type !== 'usb').map((d) => d.raw).join('') : '',
    devices: devices.filter((d) => !madeDevice(d, old.firmware === next.firmware)).map((d) => d.raw).join(''),
    addresses,
  };
}
