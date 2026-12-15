// Author: RAUSHAN KUMAR CHAUDHARY
import { z } from 'zod';

/** My Server write actions (validated in the API, re-checked by the host agent). */
const ref = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.-]{0,127}$/, 'Invalid reference').meta({ example: 'nginx' });
const label = z.string().max(200).optional();

export const containerActionSchema = z.object({ id: ref, action: z.enum(['start', 'stop', 'restart', 'pause', 'unpause', 'kill']), name: label });
export const removeContainerSchema = z.object({ id: ref, force: z.boolean().default(false), volumes: z.boolean().default(false), name: label });
export const createContainerSchema = z.object({
  name: z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,62}$/, 'Letters, digits, . _ -').meta({ example: 'web' }),
  image: z.string().regex(/^[a-z0-9][a-z0-9._/:@-]{0,254}$/i, 'e.g. nginx:latest').meta({ example: 'nginx:latest' }),
  ports: z.array(z.string().regex(/^(\d{1,3}(\.\d{1,3}){3}:)?\d{1,5}:\d{1,5}(\/(tcp|udp))?$/, 'host:container, e.g. 8080:80 or 127.0.0.1:8080:80').meta({ example: '8080:80' })).max(20).default([]),
  env: z.array(z.string().regex(/^[A-Za-z_][A-Za-z0-9_]*=.*$/, 'KEY=value').meta({ example: 'TZ=Europe/Berlin' })).max(100).default([]),
  volumes: z.array(z.string().regex(/^[^:]+:\/[^:]*(:[A-Za-z]+(,[A-Za-z]+)*)?$/, 'name:/path or /host:/path').meta({ example: 'appdata:/config' })).max(20).default([]),
  restart: z.enum(['no', 'always', 'unless-stopped', 'on-failure']).default('unless-stopped'),
  command: z.string().max(1000).optional(),
  network: ref.optional(),
  memoryMb: z.number().int().min(6).max(4_194_304).optional(),
  cpus: z.number().min(0.01).max(1024).optional(),
  // A graphics card, devices of the server, privileges and the smaller settings of `docker run` (the host agent checks each again).
  gpu: z.enum(['dri', 'nvidia']).optional(),
  nvidiaIds: z.array(z.string().regex(/^(\d{1,3}|GPU-[0-9a-fA-F-]{8,64})$/, 'A card number or its UUID').meta({ example: '0' })).max(16).optional(),
  devices: z.array(z.string().regex(/^\/dev\/[A-Za-z0-9._+@/-]+(:\/[A-Za-z0-9._+@/-]+)?(:[rwm]{1,3})?$/, '/dev/ttyUSB0, or /dev/ttyUSB0:/dev/name-inside[:r]').meta({ example: '/dev/ttyUSB0' })).max(32).optional(),
  privileged: z.boolean().optional(),
  capAdd: z.array(z.string().regex(/^[A-Z_]{2,30}$/, 'A capability such as NET_ADMIN').meta({ example: 'NET_ADMIN' })).max(40).optional(),
  hostname: z.string().regex(/^[A-Za-z0-9]([A-Za-z0-9.-]{0,62})$/, 'Letters, digits, . and -').meta({ example: 'web' }).optional(),
  user: z.string().regex(/^[A-Za-z0-9_][A-Za-z0-9_.-]{0,63}(:[A-Za-z0-9_][A-Za-z0-9_.-]{0,63})?$/, 'A name or number, optionally :group').meta({ example: '1000:1000' }).optional(),
  workdir: z.string().regex(/^\/[^\0\n]{0,1023}$/, 'A path that starts with /').meta({ example: '/app' }).optional(),
  shmMb: z.number().int().min(1).max(1_048_576).optional(),
  extraHosts: z.array(z.string().regex(/^[A-Za-z0-9]([A-Za-z0-9.-]{0,252})?:([0-9a-fA-F:.]{2,45}|host-gateway)$/, 'name:address').meta({ example: 'host.docker.internal:host-gateway' })).max(50).optional(),
  labels: z.array(z.string().regex(/^[A-Za-z0-9][A-Za-z0-9._/-]{0,254}(=.*)?$/, 'key=value').meta({ example: 'com.example.team=media' })).max(100).optional(),
  webUi: z.string().regex(/^https?:\/\/[^\s<>"']{1,300}$/, 'An address that starts with http:// or https://').meta({ example: 'http://192.168.1.10:8080' }).optional(),
});
export type CreateContainerInput = z.infer<typeof createContainerSchema>;
/** Rename and re-limit a container in place. 0 lifts a limit. */
export const updateContainerSchema = z.object({
  id: ref,
  name: z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_.-]{0,62}$/, 'Letters, digits, . _ -').meta({ example: 'web' }).optional(),
  restart: z.enum(['no', 'always', 'unless-stopped', 'on-failure']).optional(),
  memoryMb: z.number().int().min(0).max(4_194_304).refine((n) => n === 0 || n >= 6, 'At least 6 MB, or 0 for no limit').optional(),
  cpus: z.number().min(0).max(1024).optional(),
  label,
});
export type UpdateContainerInput = z.infer<typeof updateContainerSchema>;
/**
 * Every setting of a container that exists, as Edit sends them: the container is made again with them.
 * Looser than create where a container made elsewhere may hold what the form would not offer; the host agent
 * keeps whatever was not changed as it is. An environment value of •••••• stands for the one the variable has.
 */
export const recreateContainerSchema = createContainerSchema.extend({
  id: ref,
  ports: createContainerSchema.shape.ports.removeDefault().max(200).default([]),
  volumes: createContainerSchema.shape.volumes.removeDefault().max(200).default([]),
  env: z.array(z.string().regex(/^[^=\s]+=.*$/, 'KEY=value').meta({ example: 'TZ=Europe/Berlin' })).max(500).default([]),
  restart: z.enum(['no', 'always', 'unless-stopped', 'on-failure']),
  command: z.string().max(4000).default(''),
  network: z.string().max(200).regex(/^[A-Za-z0-9:][A-Za-z0-9_.:-]*$|^$/, 'A network of this server').default(''),
  memoryMb: updateContainerSchema.shape.memoryMb.unwrap(),
  cpus: z.number().min(0).max(1024),
  label,
});
export type RecreateContainerInput = z.infer<typeof recreateContainerSchema>;
export const pruneSchema = z.object({ kind: z.enum(['containers', 'images', 'volumes', 'networks', 'cache']) });
const registryHost = z.string().trim().regex(/^[a-z0-9]([a-z0-9.-]{0,251}[a-z0-9])?(:\d{1,5})?$/i, 'A host name such as ghcr.io or registry.example.com:5000').meta({ example: 'ghcr.io' });
export const registryLoginSchema = z.object({ host: registryHost, username: z.string().trim().min(1).max(255).regex(/^[^:\s]+$/, 'No spaces or ":"').meta({ example: 'alice' }), password: z.string().min(1).max(4096) });
export const registryLogoutSchema = z.object({ host: registryHost });
const stackName = z.string().regex(/^[a-z0-9][a-z0-9_-]{1,39}$/, '2–40 lowercase letters, digits, - or _').meta({ example: 'media' });
export const stackNameSchema = z.object({ name: stackName });
export const updateStackSchema = z.object({ name: stackName, content: z.string().min(1).max(200_000) });
export const execSchema = z.object({ id: ref, command: z.string().trim().min(1).max(4000), name: label });
const engineList = z.array(z.string().trim().max(300)).max(16);
/** Either the form's fields (only the given ones change) or the whole file as text. */
export const engineSettingsSchema = z
  .object({
    settings: z
      .object({
        logDriver: z.string().trim().max(32),
        logMaxSize: z.string().trim().max(12),
        logMaxFile: z.string().trim().max(4),
        registryMirrors: engineList,
        insecureRegistries: engineList,
        dns: engineList,
        liveRestore: z.boolean(),
        debug: z.boolean(),
      })
      .partial()
      .optional(),
    raw: z.string().max(200_000).optional(),
  })
  .refine((v) => (v.settings == null) !== (v.raw == null), 'Send the settings or the file, not both');
export const containerShellSchema = z.object({ id: ref });
export const imageSchema = z.object({ image: z.string().regex(/^[a-z0-9][a-z0-9._/:@-]{0,254}$/i, 'e.g. redis:7').meta({ example: 'redis:7' }) });
export const removeImageSchema = z.object({ id: z.string().regex(/^[a-z0-9][a-z0-9._/:@-]{0,254}$/i).meta({ example: 'redis:7' }), force: z.boolean().default(false) });
export const volumeSchema = z.object({ name: ref });
export const networkSchema = z.object({ name: ref, driver: z.enum(['bridge', 'overlay', 'macvlan', 'ipvlan']).default('bridge') });
export const deployStackSchema = z.object({
  name: z.string().regex(/^[a-z0-9][a-z0-9_-]{1,39}$/, '2–40 lowercase letters, digits, - or _').meta({ example: 'media' }),
  source: z.enum(['template', 'custom', 'git']),
  template: z.string().max(40).optional(),
  basePort: z.number().int().min(1024).max(65000).optional(),
  compose: z.string().max(200_000).optional(),
  gitUrl: z.url().max(300).optional(),
});
export type DeployStackInput = z.infer<typeof deployStackSchema>;
export const stackActionSchema = z.object({ name: z.string().regex(/^[a-z0-9][a-z0-9_.-]{0,62}$/).meta({ example: 'media' }), action: z.enum(['start', 'stop', 'restart', 'down']) });

const path = z.string().startsWith('/').max(4096).meta({ example: '/srv/data' });
export const filePathSchema = z.object({ path });
export const writeFileSchema = z.object({ path, content: z.string().max(2 * 1024 * 1024), expectedModifiedAt: z.string().optional() });
export const renameSchema = z.object({ path, name: z.string().min(1).max(255).refine((n) => !n.includes('/') && n !== '.' && n !== '..', 'Invalid name') });
export const moveSchema = z.object({ path, to: path });
export const restoreSchema = z.object({ path, version: z.string().regex(/^\d+$/).meta({ example: '1769851800000' }) });
export const hostExecSchema = z.object({ command: z.string().trim().min(1).max(4000), cwd: path });

// ── Virtual machines ──
const vm = z.string().regex(/^[A-Za-z0-9][A-Za-z0-9_.-]{0,62}$/, 'Letters, digits, . _ - (max 63)').meta({ example: 'win11' });
const volumePath = z.string().startsWith('/').max(1024).meta({ example: '/srv/appdata/nginx' });
export const vmNameSchema = z.object({ name: vm });
export const vmActionSchema = z.object({
  name: vm,
  action: z.enum([
    'start',
    'shutdown',
    'reboot',
    'suspend',
    'resume',
    'autostart-on',
    'autostart-off',
  ]),
});
/** Keyboard layouts QEMU knows for the VNC screen. */
export const VM_KEYMAPS = ['ar', 'bepo', 'cz', 'da', 'de', 'de-ch', 'en-gb', 'en-us', 'es', 'et', 'fi', 'fo', 'fr', 'fr-be', 'fr-ca', 'fr-ch', 'hr', 'hu', 'is', 'it', 'ja', 'lt', 'lv', 'mk', 'nl', 'no', 'pl', 'pt', 'pt-br', 'ru', 'sl', 'sv', 'th', 'tr'] as const;
const vmMac = z.string().regex(/^([0-9a-fA-F]{2}:){5}[0-9a-fA-F]{2}$/, 'A network card address such as 52:54:00:12:34:56').meta({ example: '52:54:00:12:34:56' });
const pciAddress = z.string().regex(/^[0-9a-f]{4}:[0-9a-f]{2}:[0-9a-f]{2}\.[0-7]$/, 'A PCI address such as 0000:01:00.0').meta({ example: '0000:01:00.0' });
const bootPlace = z.number().int().min(1).max(20);
const memMb = z.number().int().min(256).max(1024 * 1024);
const hostFile = z.string().regex(/^\/[^\0<>"&\n]*$/, 'A file of this server, such as /mnt/user/vbios/card.rom').max(1024).meta({ example: '/mnt/user/vbios/card.rom' });
export const VM_DISK_BUSES = ['virtio', 'sata', 'scsi', 'ide', 'usb'] as const;
export const VM_DISK_CACHES = ['default', 'none', 'writeback', 'writethrough', 'directsync', 'unsafe'] as const;
const nicKind = z.enum(['network', 'bridge']);
/** virtio, e1000e, e1000 or rtl8139; Edit VM also sends back a card type another tool gave the VM (the agent checks). */
const nicModel = z.string().regex(/^[a-z0-9][a-z0-9_-]{0,31}$/, 'A network card type such as virtio').meta({ example: 'virtio' });
/**
 * A disk beside the one the VM starts from: a new one in a storage location, a disk file that is
 * already there, or a whole drive of the server. Edit VM: `target` names a disk the VM has already.
 */
const extraDisk = z.object({
  target: z.string().regex(/^[a-z]{2,3}[a-z]{1,2}$/, 'A drive name such as vdb').meta({ example: 'vdb' }).optional(),
  source: z.enum(['new', 'file', 'device']),
  sizeGb: z.number().int().min(1).max(65536).optional(),
  pool: vm.optional(),
  path: z.string().regex(/^\/[^\0<>"&\n]*$/).max(1024).meta({ example: '/srv/data' }).optional(),
  bus: z.enum(VM_DISK_BUSES),
  cache: z.enum(VM_DISK_CACHES).default('default'),
});
/**
 * What Create VM and Edit VM have in common: the processor, memory and every device. Each
 * option left out keeps what the system would pick by itself (Create) or what the VM has (Edit, where the form sends all of it).
 */
const vmHardware = {
  description: z.string().max(200).optional(),
  vcpus: z.number().int().min(1).max(128),
  memoryMb: memMb,
  network: vm,
  autostart: z.boolean().default(false),
  cpuMode: z.enum(['host-passthrough', 'emulated']).optional(),
  migratable: z.boolean().optional(),
  /** Processor threads of the server the VM is tied to; the VM then gets one vCPU per thread. */
  pinnedCpus: z
    .array(z.number().int().min(0).max(1023))
    .max(128)
    .refine((c) => new Set(c).size === c.length, 'Each processor at most once')
    .optional(),
  /** How the vCPUs look to the system inside: sockets × cores × threads is the number of vCPUs. */
  topology: z.object({ sockets: z.number().int().min(1).max(8), cores: z.number().int().min(1).max(128), threads: z.number().int().min(1).max(2) }).optional(),
  /** The most memory the VM can be given while it runs (memoryMb is what it starts with). */
  maxMemoryMb: memMb.optional(),
  machine: z.enum(['q35', 'i440fx']).optional(),
  firmware: z.enum(['bios', 'uefi', 'uefi-tpm']).optional(),
  usbController: z.enum(['ehci', 'xhci-nec', 'xhci-qemu']).optional(),
  /** The place of disk, CD drive and network in the start order; one left out is never started from. */
  bootOrder: z
    .object({ hd: bootPlace.optional(), cdrom: bootPlace.optional(), network: bootPlace.optional() })
    .refine((o) => Object.keys(o).length > 0, 'Give at least one device a place')
    .refine((o) => new Set(Object.values(o)).size === Object.values(o).length, 'Each place at most once')
    .optional(),
  /** Hyper-V enlightenments: Windows runs faster with them. */
  hyperv: z.boolean().optional(),
  /** The clock the VM starts with: Windows keeps local time, other systems UTC. */
  clock: z.enum(['utc', 'localtime']).optional(),
  /** The memory balloon: the server can take back memory the VM does not use. Off for a VM with a graphics card of the server. */
  balloon: z.boolean().optional(),
  /** The mark shown for the VM (a name from VM_OS_FAMILIES). */
  icon: z.string().regex(/^[a-z0-9]{1,24}$/).meta({ example: 'ubuntu' }).optional(),
  /** "[IP]" stands for the VM's address. */
  webUi: z.string().regex(/^https?:\/\/[^\s<>"']{1,300}$/, 'An address that starts with http:// or https://').meta({ example: 'http://192.168.1.10:8080' }).optional(),
  consoleProtocol: z.enum(['vnc', 'spice']).optional(),
  copyPaste: z.boolean().optional(),
  displays: z.number().int().min(1).max(4).optional(),
  videoMemoryMb: z.number().int().min(16).max(256).optional(),
  shares: z
    .array(
      z.object({
        mode: z.enum(['9p', 'virtiofs']),
        path: z.string().regex(/^\/[^\0<>"&\n]*$/, 'A folder of this server, such as /srv/data').max(1024).meta({ example: '/srv/data' }),
        tag: z.string().regex(/^[A-Za-z0-9_.-]{1,31}$/, 'Letters, digits, . _ - (max 31)').meta({ example: 'media' }),
      }),
    )
    .max(8)
    .refine((l) => new Set(l.map((s) => s.tag)).size === l.length, 'Each mount tag at most once')
    .optional(),
  /** Graphics cards of the server. rom: a copy of the card's own firmware (vBIOS) the VM starts the card with; multifunction: its other functions come along, as one card. */
  gpus: z
    .array(z.object({ address: pciAddress, rom: hostFile.optional(), multifunction: z.boolean().default(false) }))
    .max(4)
    .refine((l) => new Set(l.map((g) => g.address)).size === l.length, 'Each card at most once')
    .optional(),
  /** Sound cards of the server. */
  sounds: z.array(pciAddress).max(4).optional(),
  /** A sound card QEMU makes (heard through the SPICE console). */
  soundModel: z.enum(['ich9', 'ich6', 'ac97']).optional(),
  /** Any other PCI device of the server (a network card, an NVMe or USB controller…). */
  pciDevices: z.array(pciAddress).max(16).optional(),
  video: z.enum(['qxl', 'virtio', 'vga', 'cirrus', 'vmvga']).optional(),
  /** A fixed VNC port; left out, the server picks a free one at each start. */
  vncPort: z.number().int().min(5900).max(65535).optional(),
  /** VNC itself reads no more than 8 characters. */
  vncPassword: z.string().regex(/^[\x21-\x7e]{1,8}$/, '1 to 8 letters, digits or signs, no spaces').meta({ example: 'vnc12345' }).optional(),
  keymap: z.enum(VM_KEYMAPS).optional(),
  networkKind: z.enum(['network', 'bridge']).optional(),
  nicModel: nicModel.optional(),
  mac: vmMac.optional(),
  /** Network cards beside the first one (that one is network / networkKind / nicModel / mac). */
  extraNics: z.array(z.object({ kind: nicKind, source: vm, model: nicModel.default('virtio'), mac: vmMac.optional() })).max(7).optional(),
  /** Bus and cache of the disk the VM starts from. */
  diskBus: z.enum(VM_DISK_BUSES).optional(),
  diskCache: z.enum(VM_DISK_CACHES).optional(),
  extraDisks: z.array(extraDisk).max(12).optional(),
  /** A second CD drive, e.g. with the VirtIO drivers for a Windows installer. */
  driversIsoPath: volumePath.optional(),
  usbDevices: z
    .array(
      z.object({
        /** vendor:product; one of two of the same model plugged in also names its port (@1-3, @3-1.4) or, set by hand, its bus and device number (@1.4). */
        id: z.string().regex(/^[0-9a-f]{4}:[0-9a-f]{4}(@(\d{1,3}-\d{1,3}(\.\d{1,3}){0,6}|\d{1,3}\.\d{1,3}))?$/, 'vendor:product').meta({ example: '046d:c52b' }),
        /** The VM also starts when the device is not plugged in. */
        optional: z.boolean().default(false),
        /** The VM tries to start from this device, before disk, CD drive and network. */
        bootOrder: bootPlace.optional(),
      }),
    )
    .max(16)
    .optional(),
  /** Keyboards and mice of the server the VM takes over (evdev); both Ctrl keys together hand them back. */
  inputs: z.array(z.string().regex(/^\/dev\/input\/by-id\/[\w.:@+-]{1,200}$/, 'A device under /dev/input/by-id').meta({ example: '/dev/input/by-id/usb-Logitech_USB_Receiver-event-kbd' })).max(4).optional(),
};
const maxMemoryAbove = <T extends { maxMemoryMb?: number; memoryMb: number }>(v: T) => v.maxMemoryMb == null || v.maxMemoryMb >= v.memoryMb;
const topologyFits = <T extends { topology?: { sockets: number; cores: number; threads: number }; vcpus: number; pinnedCpus?: number[] }>(v: T) =>
  !v.topology || v.topology.sockets * v.topology.cores * v.topology.threads === (v.pinnedCpus?.length || v.vcpus);
export const createVmSchema = z
  .object({
    ...vmHardware,
    name: vm,
    source: z.enum(['template', 'iso', 'import']),
    template: z.string().max(40).optional(),
    isoPath: volumePath.optional(),
    importPath: volumePath.optional(),
    diskGb: z.number().int().min(1).max(65536),
    pool: vm,
    start: z.boolean().default(true),
    /** Install the template's system by itself: the VM comes up installed, with this password for root. */
    unattended: z.object({ password: z.string().min(8, 'At least 8 characters').max(128).regex(/^[^\r\n]*$/, 'One line').meta({ example: 'correct horse battery staple' }) }).optional(),
  })
  // Installed by itself, an ISO that is not on the server yet is downloaded first.
  .refine((v) => (v.source === 'import' ? !!v.importPath : !!v.isoPath || (v.source === 'template' && !!v.unattended)), {
    message: 'Pick an ISO (or a disk to import)',
    path: ['isoPath'],
  })
  .refine(maxMemoryAbove, { message: 'Not less than the memory the VM starts with', path: ['maxMemoryMb'] })
  .refine(topologyFits, { message: 'Sockets × cores × threads must be the number of vCPUs', path: ['topology'] });
export type CreateVmInput = z.infer<typeof createVmSchema>;
/**
 * Edit VM: the whole form again. The VM's definition is written anew from it; what the form has no
 * field for is kept. A running VM takes it at its next full shutdown and start.
 */
export const editVmSchema = z
  .object({
    ...vmHardware,
    name: vm,
    /** Left out: the VM has no network card. */
    network: vm.optional(),
    /** A new name (the VM has to be shut down). */
    newName: vm.optional(),
    /** The disk the VM starts from: a larger size grows it (a disk is never made smaller). */
    diskGb: z.number().int().min(1).max(65536).optional(),
    /** The ISO in the first CD drive; left out = an empty drive. */
    isoPath: volumePath.optional(),
  })
  .refine(maxMemoryAbove, { message: 'Not less than the memory the VM starts with', path: ['maxMemoryMb'] })
  .refine(topologyFits, { message: 'Sockets × cores × threads must be the number of vCPUs', path: ['topology'] });
export type EditVmInput = z.infer<typeof editVmSchema>;
const diskTarget = z.string().regex(/^[a-z]{2,3}[a-z]$/, 'A drive name such as vdb').meta({ example: 'vdb' });
const diskGb = z.number().int().min(1).max(65536);
export const addVmDiskSchema = z.object({ name: vm, sizeGb: diskGb, pool: vm.optional() });
export const resizeVmDiskSchema = z.object({ name: vm, target: diskTarget, sizeGb: diskGb });
export const removeVmDiskSchema = z.object({ name: vm, target: diskTarget, deleteFile: z.boolean().default(false) });
/** isoPath null ejects. */
export const vmMediaSchema = z.object({ name: vm, isoPath: volumePath.nullable() });
const nicMac = vmMac;
export const addVmNicSchema = z.object({ name: vm, kind: nicKind, source: vm, model: nicModel.default('virtio') });
/** Only the given fields change. */
export const updateVmNicSchema = z.object({ name: vm, mac: nicMac, kind: nicKind.optional(), source: vm.optional(), model: nicModel.optional(), linkUp: z.boolean().optional() });
export const removeVmNicSchema = z.object({ name: vm, mac: nicMac });
export const vmBootSchema = z.object({
  name: vm,
  order: z
    .array(z.enum(['hd', 'cdrom', 'network']))
    .min(1)
    .max(3)
    .refine((o) => new Set(o).size === o.length, 'Each device at most once'),
  menu: z.boolean().default(false),
});
export const cloneVmSchema = z.object({ name: vm, newName: vm });
export const undefineVmSchema = z.object({ name: vm, removeStorage: z.boolean().default(false) });
export const snapshotSchema = z.object({
  name: vm,
  snapshot: vm,
  description: z.string().max(500).optional(),
});
export const vmNetworkSchema = z.object({
  name: vm,
  subnet: z.string().regex(/^\d{1,3}\.\d{1,3}\.\d{1,3}\.0\/24$/, 'e.g. 192.168.150.0/24').meta({ example: '192.168.150.0/24' }),
});
export const vmNetworkActionSchema = z.object({
  name: vm,
  action: z.enum(['start', 'stop', 'autostart-on', 'autostart-off']),
});
export const storagePoolSchema = z.object({
  name: vm,
  path: z
    .string()
    .regex(/^\/[\w./-]+$/, 'Absolute folder path').meta({ example: '/var/lib/libvirt/images' })
    .refine((p) => !p.includes('..'), 'Invalid path'),
});
export const poolActionSchema = z.object({
  name: vm,
  action: z.enum(['start', 'stop', 'refresh']),
});
export const downloadIsoSchema = z
  .object({ pool: vm, template: z.string().max(40).optional(), url: z.url().max(1000).optional() })
  .refine((v) => !!v.template !== !!v.url, { message: 'Give a template or a link', path: ['url'] });
export const deleteVolumeSchema = z.object({ pool: vm, name: z.string().regex(/^[\w.-]{1,128}$/).meta({ example: 'win11.qcow2' }) });

// ── My Server › Storage ──
const blockDevice = z.string().regex(/^\/dev\/[A-Za-z0-9._/-]{1,60}$/, 'Choose a drive or partition').meta({ example: '/dev/sdb' });
const storageFs = z.enum(['ext4', 'xfs', 'btrfs', 'exfat', 'vfat', 'ntfs']);
const fsLabel = z.string().trim().max(32).regex(/^[A-Za-z0-9._ -]*$/, 'Letters, digits, space, . _ - only').default('');

export const driveNameSchema = z.string().regex(/^[A-Za-z0-9._-]{1,40}$/, 'Invalid drive').meta({ example: 'sdb' });
export const storageDeviceSchema = z.object({ device: blockDevice });
export const storageDiskSchema = z.object({ disk: blockDevice });
export const mountPartitionSchema = z.object({
  device: blockDevice,
  mountPoint: z
    .string()
    .trim()
    .max(200)
    .regex(/^(\/(mnt|media|srv)\/[A-Za-z0-9._@+ -]+(\/[A-Za-z0-9._@+ -]+)*)?$/, 'Mount under /mnt, /media or /srv')
    .default(''),
  persist: z.boolean().default(false),
  readOnly: z.boolean().default(false),
});
export const unmountPartitionSchema = z.object({ device: blockDevice, forget: z.boolean().default(false) });
const netMountPoint = z.string().trim().max(300).regex(/^\/(mnt|media|srv)\/[A-Za-z0-9._@+-]+(\/[A-Za-z0-9._@+-]+)*$/, 'A folder under /mnt, /media or /srv').meta({ example: '/mnt/nas' });
export const networkDriveTypeSchema = z.object({ type: z.enum(['nfs', 'smb']) });
export const addNetworkDriveSchema = z.object({
  type: z.enum(['nfs', 'smb']),
  server: z.string().trim().min(1).max(253),
  share: z.string().trim().min(1).max(300),
  mountPoint: netMountPoint.optional(),
  username: z.string().trim().max(120).optional(),
  password: z.string().max(250).optional(),
  readOnly: z.boolean().optional(),
});
export const networkDriveSchema = z.object({ mountPoint: z.string().trim().min(2).max(300).regex(/^\/[^\0\n]+$/, 'A mount point').meta({ example: '/mnt/nas' }) });
const swapPath = z.string().trim().max(300).regex(/^\/[^\0'"\n]+$/, 'A path on the server').meta({ example: '/swapfile' });
export const addSwapFileSchema = z.object({ path: swapPath.optional(), sizeBytes: z.number().int().min(64 * 1024 * 1024).max(1024 ** 4) });
export const removeSwapSchema = z.object({ path: swapPath });
export const swappinessSchema = z.object({ value: z.number().int().min(0).max(200) });
export const createPartitionSchema = z.object({
  disk: blockDevice,
  /** Empty = all of the largest free gap. */
  sizeMiB: z.number().int().min(16).max(64 * 1024 * 1024).nullish(),
  fsType: storageFs.nullish(),
  label: fsLabel,
});
export const formatStorageSchema = z.object({ device: blockDevice, fsType: storageFs, label: fsLabel });
export const partitionLabelSchema = z.object({ device: blockDevice, label: fsLabel });
export const smartTestSchema = z.object({ disk: blockDevice, kind: z.enum(['short', 'long']).default('short') });
export const driveAliasSchema = z.object({ name: driveNameSchema, alias: z.string().trim().max(60).default('') });
export type MountPartitionInput = z.infer<typeof mountPartitionSchema>;
export type CreatePartitionInput = z.infer<typeof createPartitionSchema>;
export type FormatStorageInput = z.infer<typeof formatStorageSchema>;

// ── My Server › SMB Shares ──
const smbShareName = z.string().trim().regex(/^[A-Za-z0-9][A-Za-z0-9 ._-]{0,79}$/, 'Letters, digits, space, . _ - (max 80)').meta({ example: 'media' });
const unixName = z.string().trim().regex(/^[a-z_][a-z0-9_-]{0,31}$/, 'Lowercase letters, digits, - and _ (max 32)').meta({ example: 'alice' });
const hostListField = z.string().trim().max(500).regex(/^[A-Za-z0-9.:/,_\s-]*$/, 'IP addresses, networks or host names').default('');
export const smbGrantSchema = z.object({
  kind: z.enum(['everyone', 'users', 'user', 'group']),
  name: z.string().trim().max(32).default(''),
  level: z.enum(['full', 'write', 'read', 'none']),
});
export const smbShareSchema = z.object({
  name: smbShareName,
  newName: smbShareName.optional(),
  path: z.string().trim().min(2).max(400).regex(/^\/(mnt|srv|home|media|data|opt|storage|tank|pool)(\/[^\0\n]*)?$/, 'Share a folder under /mnt, /srv, /home, /media or /data').meta({ example: '/mnt/user/media' }),
  comment: z.string().trim().max(200).default(''),
  enabled: z.boolean().default(true),
  browseable: z.boolean().default(true),
  hideUnreadable: z.boolean().default(false),
  recycleBin: z.boolean().default(false),
  audit: z.boolean().default(true),
  customVfs: z.string().trim().max(200).regex(/^[A-Za-z0-9_\s]*$/, 'VFS module names separated by spaces').default(''),
  hostsAllow: hostListField,
  hostsDeny: hostListField,
  grants: z.array(smbGrantSchema).min(1, 'Give at least one user, group or everyone access').max(100),
  createFolder: z.boolean().default(true),
  applyPermissions: z.boolean().default(false),
});
export const smbShareNameSchema = z.object({ name: smbShareName });
export const smbShareEnableSchema = z.object({ name: smbShareName, enabled: z.boolean() });
export const smbServiceSchema = z.object({ action: z.enum(['start', 'stop', 'restart']) });
export const smbDisconnectSchema = z.object({ pid: z.number().int().min(2) });
const smbPassword = z.string().min(8, 'At least 8 characters').max(128).regex(/^[^\n\r]*$/, 'One line').meta({ example: 'correct horse battery staple' });
export const smbUserCreateSchema = z.object({ name: unixName, password: smbPassword, fullName: z.string().trim().max(60).default(''), groups: z.array(unixName).max(50).default([]) });
export const smbUserUpdateSchema = z.object({ name: unixName, password: smbPassword.optional(), enabled: z.boolean().optional(), groups: z.array(unixName).max(50).optional() });
export const smbUserDeleteSchema = z.object({ name: unixName, removeAccount: z.boolean().default(true) });
export const smbGroupSchema = z.object({ name: unixName, members: z.array(unixName).max(200).default([]) });
export const smbGroupNameSchema = z.object({ name: unixName });
export const smbSettingsSchema = z.object({
  workgroup: z.string().trim().min(1).max(15).regex(/^[A-Za-z0-9_.-]+$/, 'Letters, digits, . _ -').meta({ example: 'WORKGROUP' }),
  serverString: z.string().trim().max(100).regex(/^[^\n\r]*$/).default(''),
  netbiosName: z.string().trim().max(15).regex(/^[A-Za-z0-9_-]*$/, 'Letters, digits, _ -').default(''),
  minProtocol: z.enum(['NT1', 'SMB2', 'SMB2_02', 'SMB2_10', 'SMB3', 'SMB3_00', 'SMB3_02', 'SMB3_11']),
  encryption: z.enum(['default', 'desired', 'required', 'off']),
  guestAccess: z.boolean(),
  hostsAllow: hostListField,
  hostsDeny: hostListField,
  logLevel: z.number().int().min(0).max(10),
});
export const smbConfigSchema = z.object({ text: z.string().min(10).max(256 * 1024) });
export type SmbShareInput = z.input<typeof smbShareSchema>;
export type SmbSettingsInput = z.infer<typeof smbSettingsSchema>;
