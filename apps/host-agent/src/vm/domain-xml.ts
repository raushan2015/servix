// Author: RAUSHAN KUMAR CHAUDHARY
import type { VmBootDevice, VmDiskBus, VmDiskCache } from '@servix/types';
import { portAlias } from './usb-ports.js';

/** A disk of the VM: a disk file, or a whole drive of the server. */
export interface DiskSpec {
  path: string;
  kind: 'file' | 'device';
  format: 'qcow2' | 'raw';
  bus: VmDiskBus;
  cache: VmDiskCache;
  /** The drive name it keeps (Edit VM: snapshots know a disk by it); left out = the first free one. */
  target?: string;
}

/**
 * Edit VM: the parts of the VM's old definition the form has no field for, kept as they were
 * (all of it raw XML), and where the devices that stay sat inside the machine.
 */
export interface KeptXml {
  /** Attributes of <domain> besides type (xmlns:qemu…). */
  domainAttrs: string;
  /** Elements of <domain> the form does not make (<title>, <sysinfo>, <qemu:commandline>…). */
  top: string;
  /** Metadata of other programs. */
  metadata: string;
  /** The exact machine type (pc-q35-10.2) while the kind of machine stays. */
  machineType: string | null;
  /** While the firmware stays: the attributes of <os> and what it holds besides the type and the start order (loader, nvram, boot menu). */
  os: { attrs: string; inner: string } | null;
  /** Features besides ACPI, APIC and Hyper-V; and the old Hyper-V settings, while Hyper-V stays on. */
  features: string;
  hyperv: string | null;
  /** Processor features and cache settings, while the CPU mode stays. */
  cpu: string;
  /** Processor tuning besides the vCPU pinning (emulator and I/O thread pinning, shares…). */
  cputune: string;
  /** The old clock with its timers, while the offset stays. */
  clock: string | null;
  /** While the kind of machine stays: its PCI, SATA, SCSI and serial controllers. */
  controllers: string;
  /** Devices the form has no field for (a watchdog, a serial port, a smart card…). */
  devices: string;
  /** Where a device that stays sat: <address …/> by device ("disk:virtio:/pool/a.qcow2", "nic:52:54:…", "pci:0000:01:00.0", "usb:xhci-qemu", "video"). */
  addresses: Record<string, string>;
}

/** Everything a VM's definition is built from, already checked. */
export interface DomainSpec {
  name: string;
  description: string;
  /** libosinfo id written into the metadata (the page reads the system's name from it). */
  osinfo: string;
  /** The mark shown for the VM, when one was chosen (else it is read from the system's name). */
  icon: string | null;
  /** Address of the web page the VM serves. */
  webUi: string | null;
  kvm: boolean;
  windows: boolean;
  vcpus: number;
  /** Processor threads of the server, one per vCPU; empty = not tied to any. */
  pinnedCpus: number[];
  cpuMode: 'host-passthrough' | 'emulated';
  /** null leaves it to libvirt. */
  migratable: boolean | null;
  /** null = one socket with a core for each vCPU (libvirt's own choice). */
  topology: { sockets: number; cores: number; threads: number } | null;
  memoryMb: number;
  maxMemoryMb: number;
  machine: 'q35' | 'i440fx';
  firmware: 'bios' | 'uefi' | 'uefi-tpm';
  /** null = the machine type's own USB controller. */
  usbController: 'ehci' | 'xhci-nec' | 'xhci-qemu' | null;
  /** The place of each device in the start order; null = the VM never starts from it. */
  boot: Record<VmBootDevice, number | null>;
  hyperv: boolean;
  clock: 'utc' | 'localtime';
  balloon: boolean;
  /** The first is the disk the VM starts from. */
  disks: DiskSpec[];
  /** CD drives with their ISO (null = empty); the first is the one started from. */
  cdroms: { path: string | null; target?: string }[];
  shares: { mode: '9p' | 'virtiofs'; path: string; tag: string }[];
  /** Devices of the server handed to the VM whole, by PCI address (0000:01:00.0). */
  pci: string[];
  /** Addresses in `pci` that are one card: the VM sees them as one card with several functions too. */
  multifunction: string[];
  /** The firmware file a card in `pci` is started with (a graphics card's vBIOS), by its address. */
  roms: Record<string, string>;
  /** A sound card QEMU makes; null = none. */
  sound: 'ich9' | 'ich6' | 'ac97' | null;
  video: 'qxl' | 'virtio' | 'vga' | 'cirrus' | 'vmvga';
  /** Screens of the video card (QXL, virtio) and its memory in MB (QXL); null = the card's own. */
  displays: number | null;
  videoMemoryMb: number | null;
  /**
   * The screen. VNC is always there (the panel's console speaks it); with SPICE the VM serves both,
   * and the port given is SPICE's.
   */
  console: {
    protocol: 'vnc' | 'spice';
    port: number | null;
    password: string | null;
    keymap: string | null;
    copyPaste: boolean;
  };
  /** Network cards; the first is the one the VM can start from. */
  nics: { kind: 'network' | 'bridge'; source: string; model: string; mac: string | null }[];
  /** bootOrder: the VM tries this device first, before disk, CD drive and network. */
  usb: { id: string; optional: boolean; bootOrder: number | null; /** One of two of the same model: its bus and device number now, and the port it is plugged into. */ at?: { bus: number; device: number; port: string | null } }[];
  /** Keyboards and mice of the server the VM takes over (/dev/input/by-id/…-event-kbd / -event-mouse). */
  inputs: string[];
  /**
   * Who signs in to the system Servix installed in it, and with which password: kept in the VM's own definition
   * (which only root and libvirt read) so that the panel can show it again.
   */
  login?: { users: string[]; password: string } | null;
  /** The identity of the VM this is one run of (a VM that is already defined); left out, libvirt gives a new one. */
  uuid?: string;
  /**
   * One run that installs the system by itself (unattended-media.ts): started from the installer's own kernel
   * — or from the ISO when there is none —, with the small disk that holds the answers, and ended where the
   * installer would start the VM again. Never part of what is defined: the VM as defined starts from its disk.
   */
  install?: { kernel: string | null; initrd: string | null; cmdline: string | null; seed: string | null } | null;
  kept?: KeptXml;
}

/**
 * PCIe slots a new Q35 VM is given. Each virtio device takes one; the ones left
 * over are what lets a disk or network card be added while the VM runs.
 */
const SLOTS = 14;

export const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The USB controller; one the VM had already keeps its number of ports (or none named). */
function usbController(s: DomainSpec, model: NonNullable<DomainSpec['usbController']>): string {
  const ports = s.kept?.addresses[`usb-ports:${model}`];
  return ports == null ? USB_CONTROLLER[model] : USB_CONTROLLER[model].replace(' ports="15"', ports ? ` ports="${ports}"` : '');
}

const USB_CONTROLLER: Record<NonNullable<DomainSpec['usbController']>, string> = {
  // USB 2.0 with its three USB 1.1 companions, so slow devices (keyboard, tablet) work on it too.
  ehci: `<controller type="usb" index="0" model="ich9-ehci1"/><controller type="usb" index="0" model="ich9-uhci1"><master startport="0"/></controller><controller type="usb" index="0" model="ich9-uhci2"><master startport="2"/></controller><controller type="usb" index="0" model="ich9-uhci3"><master startport="4"/></controller>`,
  'xhci-nec': '<controller type="usb" index="0" model="nec-xhci" ports="15"/>',
  'xhci-qemu': '<controller type="usb" index="0" model="qemu-xhci" ports="15"/>',
};

function cpu(s: DomainSpec): string {
  const t = s.topology;
  const topology = t ? `<topology sockets="${t.sockets}" dies="1" cores="${t.cores}" threads="${t.threads}"/>` : '';
  const kept = s.kept?.cpu ?? '';
  if (s.cpuMode === 'emulated')
    // QEMU's own model lists AMD's virtualization flag, which an Intel server cannot give.
    return `<cpu mode="custom" match="exact" check="none"><model fallback="allow">qemu64</model>${topology}<feature policy="disable" name="svm"/>${kept}</cpu>`;
  // Without KVM there is no processor of the server to pass through.
  const mode = s.kvm ? 'host-passthrough' : 'host-model';
  const migratable = s.kvm && s.migratable != null ? ` migratable="${s.migratable ? 'on' : 'off'}"` : '';
  return topology || kept ? `<cpu mode="${mode}"${migratable}>${topology}${kept}</cpu>` : `<cpu mode="${mode}"${migratable}/>`;
}

/** Start order as numbers on the devices themselves: the only form that can name a USB device. */
const numbered = (s: DomainSpec) => s.usb.some((u) => u.bootOrder != null);

/** One place in the start order for each device that has one, USB devices first. Pure. */
function places(s: DomainSpec): { usb: Map<string, number>; base: Partial<Record<VmBootDevice, number>> } {
  const usb = s.usb
    .filter((u) => u.bootOrder != null)
    .sort((a, b) => a.bootOrder! - b.bootOrder!)
    .map((u) => u.id);
  const base = (Object.entries(s.boot) as [VmBootDevice, number | null][])
    .filter(([, n]) => n != null)
    .sort((a, b) => a[1]! - b[1]!)
    .map(([d]) => d);
  return {
    usb: new Map(usb.map((id, i) => [id, i + 1])),
    base: Object.fromEntries(base.map((d, i) => [d, usb.length + i + 1])),
  };
}

function os(s: DomainSpec): string {
  const uefi = s.firmware !== 'bios';
  const order = (Object.entries(s.boot) as [VmBootDevice, number | null][])
    .filter(([, n]) => n != null)
    .sort((a, b) => a[1]! - b[1]!)
    .map(([d]) => d);
  // An install run starts from the installer's kernel, or from the ISO first.
  const direct = s.install?.kernel ? `<kernel>${esc(s.install.kernel)}</kernel><initrd>${esc(s.install.initrd ?? '')}</initrd><cmdline>${esc(s.install.cmdline ?? '')}</cmdline>` : '';
  const boot = direct || (s.install ? '<boot dev="cdrom"/><boot dev="hd"/>' : numbered(s) ? '' : (order.length ? order : ['hd']).map((d) => `<boot dev="${d}"/>`).join(''));
  const machine = s.kept?.machineType ?? (s.machine === 'q35' ? 'q35' : 'pc');
  const type = `<type arch="x86_64" machine="${esc(machine)}">hvm</type>`;
  // The firmware the VM has (its loader, its saved settings) stays as it is.
  if (s.kept?.os) return `<os${s.kept.os.attrs}>${type}${s.kept.os.inner}${boot}</os>`;
  // Windows 11 asks for Secure Boot; every other system starts from plain UEFI, signed or not.
  // Naming the flash kind keeps libvirt off the firmware builds for confidential VMs (AMD SEV, Intel TDX).
  const plain =
    uefi && !s.windows
      ? '<firmware><feature enabled="no" name="secure-boot"/></firmware><loader readonly="yes" type="pflash"/>'
      : '';
  return `<os${uefi ? ' firmware="efi"' : ''}>${type}${plain}${boot}</os>`;
}

function features(s: DomainSpec): string {
  const kept = s.kept?.features ?? '';
  const smm = s.windows && s.firmware !== 'bios' && s.machine === 'q35' && !kept.includes('<smm') ? '<smm state="on"/>' : '';
  return `<features><acpi/><apic/>${s.hyperv ? (s.kept?.hyperv ?? '<hyperv mode="passthrough"/>') : ''}${smm}${kept}</features>`;
}

/** Where a device that stays sat inside the machine (Edit VM), as an <address/> element. */
const at = (s: DomainSpec, key: string) => s.kept?.addresses[key] ?? '';

/** The PCI bus one card with several functions sits on: the last PCIe slot of a Q35 machine (a new one when the old controllers are kept), a high slot of an i440fx one. */
function guestSlot(s: DomainSpec): { bus: string; extra: string } {
  if (s.machine !== 'q35') return { bus: 'bus="0x00" slot="0x10"', extra: '' };
  if (!s.kept?.controllers) return { bus: `bus="0x${SLOTS.toString(16).padStart(2, '0')}" slot="0x00"`, extra: '' };
  const index = Math.max(0, ...[...s.kept.controllers.matchAll(/<controller type="pci" index="(\d+)"/g)].map((m) => Number(m[1]))) + 1;
  return { bus: `bus="0x${index.toString(16).padStart(2, '0')}" slot="0x00"`, extra: `<controller type="pci" index="${index}" model="pcie-root-port"/>` };
}

function pciHost(s: DomainSpec, address: string, slot: { bus: string }): string {
  const [domain, bus, rest] = address.split(':') as [string, string, string];
  const [dev, fn] = rest.split('.') as [string, string];
  const guest =
    at(s, `pci:${address}`) ||
    (s.multifunction.includes(address)
      ? `<address type="pci" domain="0x0000" ${slot.bus} function="0x${fn}"${fn === '0' ? ' multifunction="on"' : ''}/>`
      : '');
  const rom = s.roms[address] ? `<rom file="${esc(s.roms[address])}"/>` : '';
  return `<hostdev mode="subsystem" type="pci" managed="yes"><source><address domain="0x${domain}" bus="0x${bus}" slot="0x${dev}" function="0x${fn}"/></source>${rom}${guest}</hostdev>`;
}

function usbHost(d: DomainSpec['usb'][number], place: number | undefined): string {
  const [vendor, product] = d.id.split('@')[0]!.split(':') as [string, string];
  const address = d.at ? `<address bus="${d.at.bus}" device="${d.at.device}"/>` : '';
  const alias = d.at?.port ? `<alias name="${portAlias(d.at.port)}"/>` : '';
  return `<hostdev mode="subsystem" type="usb" managed="yes"><source${d.optional ? ' startupPolicy="optional"' : ''}><vendor id="0x${vendor}"/><product id="0x${product}"/>${address}</source>${place ? `<boot order="${place}"/>` : ''}${alias}</hostdev>`;
}

function share(s: DomainSpec, f: DomainSpec['shares'][number]): string {
  return `<filesystem type="mount" accessmode="passthrough">${f.mode === 'virtiofs' ? '<driver type="virtiofs"/>' : ''}<source dir="${esc(f.path)}"/><target dir="${esc(f.tag)}"/>${at(s, `fs:${f.tag}`)}</filesystem>`;
}

/** A keyboard or mouse of the server: the keyboard takes everything, both Ctrl keys together hand it back. */
const evdev = (path: string) =>
  `<input type="evdev"><source dev="${esc(path)}"${path.endsWith('-event-kbd') ? ' grab="all" repeat="on" grabToggle="ctrl-ctrl"' : ''}/></input>`;

function screens(s: DomainSpec): string {
  const c = s.console;
  const spice = c.protocol === 'spice';
  const secret = `${c.keymap ? ` keymap="${esc(c.keymap)}"` : ''}${c.password ? ` passwd="${esc(c.password)}"` : ''}`;
  const port = (fixed: boolean) => (fixed && c.port ? `port="${c.port}" autoport="no"` : 'port="-1" autoport="yes"');
  const vnc = `<graphics type="vnc" ${port(!spice)} listen="127.0.0.1"${secret}/>`;
  if (!spice)
    // The guest's clipboard tool (spice-vdagent) also serves VNC through this channel.
    return `${vnc}${c.copyPaste ? '<channel type="qemu-vdagent"><source><clipboard copypaste="yes"/></source><target type="virtio" name="com.redhat.spice.0"/></channel>' : ''}`;
  return `${vnc}<graphics type="spice" ${port(true)} listen="127.0.0.1"${secret}><clipboard copypaste="${c.copyPaste ? 'yes' : 'no'}"/></graphics><channel type="spicevmc"><target type="virtio" name="com.redhat.spice.0"/></channel>`;
}

function video(s: DomainSpec): string {
  const heads = s.displays && (s.video === 'qxl' || s.video === 'virtio') ? ` heads="${s.displays}"` : '';
  const kib = (s.videoMemoryMb ?? 0) * 1024;
  // QXL keeps its screens in "vgamem"; ram and vram have to hold it.
  const memory = kib && s.video === 'qxl' ? ` ram="${Math.max(65536, kib * 4)}" vram="${Math.max(65536, kib)}" vgamem="${kib}"` : '';
  return `<video><model type="${s.video}"${heads}${memory}/>${at(s, 'video')}</video>`;
}

const PREFIX: Record<VmDiskBus, string> = { virtio: 'vd', sata: 'sd', scsi: 'sd', usb: 'sd', ide: 'hd' };

/** A drive name for every disk, CD drive and the install answers disk: the one each keeps, else the first free one. Pure. */
function driveNames(s: DomainSpec, cdBus: VmDiskBus): { disks: string[]; cdroms: string[]; seed: string } {
  const used = new Set([...s.disks.map((d) => d.target), ...s.cdroms.map((c) => c.target)].filter((t): t is string => !!t));
  const free = (prefix: string, from = 0) => {
    // IDE has two channels of two drives: hda to hdd.
    const letters = prefix === 'hd' ? 'abcd' : 'abcdefghijklmnopqrstuvwxyz';
    for (const l of letters.slice(from)) if (!used.has(prefix + l)) return used.add(prefix + l), prefix + l;
    for (const l of letters.slice(0, from)) if (!used.has(prefix + l)) return used.add(prefix + l), prefix + l;
    throw new Error(`No free drive name left on the ${prefix === 'hd' ? 'IDE' : prefix === 'vd' ? 'virtio' : 'SATA/SCSI/USB'} bus`);
  };
  const disks = s.disks.map((d) => d.target ?? free(PREFIX[d.bus]));
  // A CD drive on IDE is the second channel's first drive, as on a real PC.
  const cdroms = s.cdroms.map((c) => c.target ?? free(PREFIX[cdBus], cdBus === 'ide' ? 2 : 0));
  const seedBus = s.disks[0]?.bus === 'virtio' ? 'virtio' : cdBus;
  return { disks, cdroms, seed: s.install?.seed ? free(PREFIX[seedBus]) : '' };
}

function disk(s: DomainSpec, d: DiskSpec, target: string, boot: string): string {
  const block = d.kind === 'device';
  const cache = d.cache !== 'default' ? ` cache="${d.cache}"` : '';
  return `<disk type="${block ? 'block' : 'file'}" device="disk"><driver name="qemu" type="${d.format}" discard="unmap"${cache}/><source ${block ? 'dev' : 'file'}="${esc(d.path)}"/><target dev="${target}" bus="${d.bus}"/>${boot}${at(s, `disk:${d.bus}:${d.path}`)}</disk>`;
}

/** The libvirt definition of a VM. Pure (tested). */
export function domainXml(s: DomainSpec): string {
  const q35 = s.machine === 'q35';
  // An i440fx machine has IDE built in (and old systems know nothing else); Q35 has SATA.
  const cdBus: VmDiskBus = q35 ? 'sata' : 'ide';
  const names = driveNames(s, cdBus);
  const place = numbered(s) && !s.install ? places(s) : null;
  const order = (d: VmBootDevice) => (place?.base[d] ? `<boot order="${place.base[d]}"/>` : '');
  const kept = s.kept;
  const own = s.icon || s.webUi || s.login
    ? `<servix:vm xmlns:servix="https://techshan.app/xmlns/vm/1.0"${s.icon ? ` icon="${esc(s.icon)}"` : ''}${s.webUi ? ` webui="${esc(s.webUi)}"` : ''}${s.login ? ` users="${esc(s.login.users.join(','))}" password="${esc(s.login.password)}"` : ''}/>`
    : '';
  const slot = guestSlot(s);
  const needsScsi = [...s.disks.map((d) => d.bus)].includes('scsi') && !kept?.controllers.includes('type="scsi"');
  const keptDevices = kept?.devices ?? '';
  return `<domain type="${s.kvm ? 'kvm' : 'qemu'}"${kept?.domainAttrs ?? ''}>
  <name>${s.name}</name>
  ${s.uuid ? `<uuid>${esc(s.uuid)}</uuid>` : ''}
  <description>${esc(s.description)}</description>
  <metadata><libosinfo:libosinfo xmlns:libosinfo="http://libosinfo.org/xmlns/libvirt/domain/1.0"><libosinfo:os id="${esc(s.osinfo)}"/></libosinfo:libosinfo>${own}${kept?.metadata ?? ''}</metadata>
  <memory unit="MiB">${s.maxMemoryMb}</memory>
  <currentMemory unit="MiB">${s.memoryMb}</currentMemory>
  ${s.shares.some((f) => f.mode === 'virtiofs') ? '<memoryBacking><source type="memfd"/><access mode="shared"/></memoryBacking>' : ''}
  <vcpu placement="static">${s.vcpus}</vcpu>
  ${s.pinnedCpus.length || kept?.cputune ? `<cputune>${s.pinnedCpus.map((c, i) => `<vcpupin vcpu="${i}" cpuset="${c}"/>`).join('')}${kept?.cputune ?? ''}</cputune>` : ''}
  ${os(s)}
  ${features(s)}
  ${cpu(s)}
  ${kept?.clock ?? `<clock offset="${s.clock}"/>`}
  <on_poweroff>destroy</on_poweroff><on_reboot>${s.install ? 'destroy' : 'restart'}</on_reboot><on_crash>destroy</on_crash>
  ${kept?.top ?? ''}
  <devices>
    ${s.disks.map((d, i) => disk(s, d, names.disks[i]!, i === 0 ? order('hd') : '')).join('')}
    ${s.cdroms.map((c, i) => `<disk type="file" device="cdrom"><driver name="qemu" type="raw"/>${c.path ? `<source file="${esc(c.path)}"/>` : ''}<target dev="${names.cdroms[i]}" bus="${cdBus}"/><readonly/>${i === 0 ? order('cdrom') : ''}${at(s, `cdrom:${cdBus}:${names.cdroms[i]}`)}</disk>`).join('')}
    ${s.install?.seed ? `<disk type="file" device="disk"><driver name="qemu" type="raw"/><source file="${esc(s.install.seed)}"/><target dev="${names.seed}" bus="${s.disks[0]?.bus === 'virtio' ? 'virtio' : cdBus}"/><readonly/></disk>` : ''}
    ${kept?.controllers ? kept.controllers : q35 ? `<controller type="pci" index="0" model="pcie-root"/>${Array.from({ length: SLOTS }, (_, i) => `<controller type="pci" index="${i + 1}" model="pcie-root-port"/>`).join('')}` : ''}
    ${s.multifunction.length && !s.multifunction.every((a) => at(s, `pci:${a}`)) ? slot.extra : ''}
    ${needsScsi ? '<controller type="scsi" index="0" model="virtio-scsi"/>' : ''}
    ${s.usbController ? usbController(s, s.usbController).replace(/\/>$/, (end) => (at(s, `usb:${s.usbController}`) ? `>${at(s, `usb:${s.usbController}`)}</controller>` : end)) : ''}
    ${s.nics.map((n, i) => `<interface type="${n.kind}">${n.mac ? `<mac address="${n.mac}"/>` : ''}<source ${n.kind}="${esc(n.source)}"/><model type="${n.model}"/>${i === 0 ? order('network') : ''}${n.mac ? at(s, `nic:${n.mac}`) : ''}</interface>`).join('')}
    ${screens(s)}
    ${video(s)}
    ${s.sound ? `<sound model="${s.sound}"/>` : ''}
    <input type="tablet" bus="usb"/>
    ${s.inputs.map(evdev).join('')}
    ${/<(serial|console)\b/.test(keptDevices) ? '' : '<console type="pty"/>'}
    <channel type="unix"><target type="virtio" name="org.qemu.guest_agent.0"/></channel>
    ${s.balloon ? `<memballoon model="virtio"><stats period="10"/>${at(s, 'balloon')}</memballoon>` : '<memballoon model="none"/>'}
    <rng model="virtio"><backend model="random">/dev/urandom</backend>${at(s, 'rng')}</rng>
    ${s.firmware === 'uefi-tpm' && !keptDevices.includes('<tpm') ? '<tpm model="tpm-crb"><backend type="emulator" version="2.0"/></tpm>' : ''}
    ${s.shares.map((f) => share(s, f)).join('')}
    ${s.pci.map((a) => pciHost(s, a, slot)).join('')}
    ${s.usb.map((u) => usbHost(u, place?.usb.get(u.id))).join('')}
    ${keptDevices}
  </devices>
</domain>`;
}
