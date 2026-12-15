// Author: RAUSHAN KUMAR CHAUDHARY
import { stat } from 'node:fs/promises';
import { hostname } from 'node:os';
import type { VmDetail, VmItem, VmLogin, VmOsFamily, VmState } from '@servix/types';
import { read } from '../fs-util.js';
import { env } from '../env.js';
import { AgentError } from '../http.js';
import { OS_FAMILIES } from './os-families.js';
import { mergeNics, parseBoot, parseNics } from './network-cards.js';
import { TEMPLATES } from './templates.js';
import { defineXml, dumpxml, unxml, virsh, vmName } from './virsh.js';
import { pinUsb, usbPorts } from './usb-ports.js';
import { setAutostart, startsByAgent } from './autostart.js';
import { cleanupUnattended } from './unattended-media.js';

interface Stats {
  name: string;
  state: VmState;
  cpuTime: number;
  vcpus: number;
  memMax: number;
  memUsed: number | null;
  diskAlloc: number;
  diskCap: number;
  diskRead: number;
  diskWrite: number;
  rx: number;
  tx: number;
}

const STATE: Record<string, VmState> = {
  '1': 'running',
  '2': 'running',
  '3': 'paused',
  // VIR_DOMAIN_SHUTDOWN (4): ACPI powerdown sent; the guest is still running until it reaches SHUTOFF (5).
  '4': 'running',
  '5': 'shutoff',
  '6': 'crashed',
  '7': 'suspended',
};

/** `virsh domstats --raw` for all domains in one call. */
export async function domstats(): Promise<Stats[]> {
  const out = await virsh([
    'domstats',
    '--raw',
    '--state',
    '--cpu-total',
    '--balloon',
    '--vcpu',
    '--block',
    '--interface',
  ]);
  const out2: Stats[] = [];
  for (const block of out.split(/\n(?=Domain: )/)) {
    const name = /^Domain: '?([^'\n]+)'?/.exec(block)?.[1];
    if (!name) continue;
    const kv = Object.fromEntries(
      [...block.matchAll(/^\s+([\w.]+)=(.*)$/gm)].map((m) => [m[1]!, m[2]!]),
    );
    const n = (k: string) => Number(kv[k] ?? 0);
    let diskAlloc = 0;
    let diskCap = 0;
    let rd = 0;
    let wr = 0;
    for (let i = 0; i < n('block.count'); i++) {
      // CD-ROM images are not VM storage.
      if (!kv[`block.${i}.capacity`] || /\.iso$/i.test(kv[`block.${i}.path`] ?? '')) continue;
      diskAlloc += n(`block.${i}.physical`) || n(`block.${i}.allocation`);
      diskCap += n(`block.${i}.capacity`);
      rd += n(`block.${i}.rd.bytes`);
      wr += n(`block.${i}.wr.bytes`);
    }
    let rx = 0;
    let tx = 0;
    for (let i = 0; i < n('net.count'); i++) {
      rx += n(`net.${i}.rx.bytes`);
      tx += n(`net.${i}.tx.bytes`);
    }
    const usable =
      kv['balloon.usable'] != null && kv['balloon.available'] != null
        ? n('balloon.available') - n('balloon.usable')
        : null;
    out2.push({
      name,
      state: STATE[kv['state.state'] ?? ''] ?? 'other',
      cpuTime: n('cpu.time'),
      vcpus: n('vcpu.current') || n('vcpu.maximum') || 1,
      memMax: n('balloon.maximum') * 1024,
      memUsed: kv['balloon.rss'] ? n('balloon.rss') * 1024 : usable != null ? usable * 1024 : null,
      diskAlloc,
      diskCap,
      diskRead: rd,
      diskWrite: wr,
      rx,
      tx,
    });
  }
  return out2;
}

interface XmlInfo {
  uuid: string;
  /** It starts with the server through the agent (it holds a USB device by its port). */
  agentStarts: boolean;
  description: string | null;
  os: string | null;
  /** The mark of the system: the icon chosen at creation, else the template's, else read from the names. */
  family: VmOsFamily;
  webUi: string | null;
  /** Who signs in to the system Servix installed in it (the password is read by vmLogin alone). */
  login: string[] | null;
  mac: string | null;
  bridge: string | null;
  vnc: { port: number; listen: string } | null;
  disks: { target: string; source: string; bus: string }[];
  /** The first CD drive, with the ISO in it (null = empty). */
  cdrom: { target: string; source: string | null } | null;
}

/** A disk or CD drive in a domain definition. */
export interface DiskDevice {
  device: 'disk' | 'cdrom';
  target: string;
  bus: string;
  source: string | null;
}

/** Disks and CD drives of a domain XML, each parsed within its own <disk> element. */
export function parseDevices(xml: string): DiskDevice[] {
  return [...xml.matchAll(/<disk\b[^>]*device="(disk|cdrom)"[^>]*>([\s\S]*?)<\/disk>/g)].flatMap(
    (m) => {
      const target = /<target dev="([^"]+)"(?:[^>]*bus="([^"]+)")?/.exec(m[2]!);
      if (!target) return [];
      return [
        {
          device: m[1] as DiskDevice['device'],
          target: target[1]!,
          bus: target[2] ?? 'virtio',
          source: /<source (?:file|dev|volume)="([^"]+)"/.exec(m[2]!)?.[1] ?? null,
        },
      ];
    },
  );
}

const xmlCache = new Map<string, { at: number; info: XmlInfo }>();

/** Facts from the domain XML (cached 60 s per domain). */
export async function xmlInfo(name: string): Promise<XmlInfo> {
  const c = xmlCache.get(name);
  if (c && Date.now() - c.at < 60_000) return c.info;
  const xml = await dumpxml(['dumpxml', name]);
  const osId = /<libosinfo:os id="([^"]+)"/.exec(xml)?.[1] ?? null;
  // VMs made before 1.0.314 carry it as techshan:vm (the same namespace).
  const own = /<(?:servix|techshan):vm\b[^>]*>/.exec(xml)?.[0] ?? '';
  const icon = /\bicon="([^"]+)"/.exec(own)?.[1];
  const info: XmlInfo = {
    family: (OS_FAMILIES as readonly string[]).includes(icon ?? '')
      ? (icon as VmOsFamily)
      : (TEMPLATES.find((x) => x.osinfo === osId)?.osFamily ?? osFamily(osName(osId), name)),
    webUi: ((u) => (u ? unxml(u) : null))(/\bwebui="([^"]+)"/.exec(own)?.[1]),
    login: ((u) => (u ? unxml(u).split(',') : null))(/\busers="([^"]+)"/.exec(own)?.[1]),
    uuid: /<uuid>([^<]+)<\/uuid>/.exec(xml)?.[1] ?? '',
    agentStarts: startsByAgent(xml),
    description: ((d) => (d == null ? null : unxml(d)))(
      /<description>([^<]*)<\/description>/.exec(xml)?.[1] ??
        /<title>([^<]*)<\/title>/.exec(xml)?.[1],
    ),
    os: osName(osId),
    mac: /<mac address="([^"]+)"/.exec(xml)?.[1] ?? null,
    bridge: /<source (?:network|bridge)="([^"]+)"/.exec(xml)?.[1] ?? null,
    vnc: (() => {
      const m = /<graphics type="vnc" port="(-?\d+)"[^>]*?(?:listen="([^"]*)")?/.exec(xml);
      return m && Number(m[1]) > 0 ? { port: Number(m[1]), listen: m[2] || '127.0.0.1' } : null;
    })(),
    disks: parseDevices(xml).flatMap((d) =>
      d.device === 'disk' && d.source ? [{ target: d.target, source: d.source, bus: d.bus }] : [],
    ),
    cdrom: ((cd) => (cd ? { target: cd.target, source: cd.source } : null))(
      parseDevices(xml).find((d) => d.device === 'cdrom'),
    ),
  };
  xmlCache.set(name, { at: Date.now(), info });
  return info;
}
export const forgetXml = (name?: string) => (name ? xmlCache.delete(name) : xmlCache.clear());

/** libosinfo id → display name ("http://ubuntu.com/ubuntu/22.04" → "Ubuntu 22.04 LTS"). */
function osName(raw: string | null): string | null {
  if (!raw) return null;
  // Systems installed before 1.0.314 have ids of the old name.
  const id = raw.replace(/^http:\/\/techshan\.local\//, 'http://servix.local/');
  const t = TEMPLATES.find((x) => x.osinfo === id);
  if (t) return t.name;
  // Our own ids (no template) carry the install media name: "http://servix.local/linux/alpine-virt-3.20.3-x86_64".
  if (id.startsWith('http://servix.local/')) return id.split('/').pop() || null;
  const parts = id.replace(/^https?:\/\/[^/]+\//, '').split('/');
  const [family, version] = [parts[0] ?? '', parts.at(-1) ?? ''];
  return `${family.charAt(0).toUpperCase()}${family.slice(1)}${version && version !== family ? ` ${version}` : ''}`;
}

/** Words in an ISO or VM name that give the system away, the more telling ones first. */
const NAMES: [RegExp, VmOsFamily][] = [
  [/win/, 'windows'], [/kali/, 'kali'], [/pop[-_]?os/, 'popos'], [/mint/, 'mint'], [/zorin/, 'zorin'], [/elementary/, 'elementary'],
  [/ubuntu/, 'ubuntu'], [/devuan/, 'devuan'], [/deepin/, 'deepin'], [/parrot/, 'parrot'], [/tails/, 'tails'], [/mx-?linux|mx-\d/, 'mxlinux'],
  [/debian/, 'debian'], [/coreos/, 'coreos'], [/fedora/, 'fedora'], [/centos/, 'centos'], [/rocky/, 'rocky'], [/alma/, 'almalinux'],
  [/oracle|\bol\d/, 'oracle'], [/rhel|red ?hat/, 'redhat'], [/scientific|\bsl-\d/, 'scientific'], [/suse|leap|tumbleweed/, 'opensuse'],
  [/manjaro/, 'manjaro'], [/endeavour/, 'endeavouros'], [/cachyos/, 'cachyos'], [/garuda/, 'garuda'], [/arch/, 'arch'], [/alpine/, 'alpine'],
  [/gentoo|install-amd64-minimal/, 'gentoo'], [/nixos/, 'nixos'], [/void/, 'void'], [/slackware/, 'slackware'], [/vyos/, 'vyos'],
  [/steam/, 'steamos'], [/chrome/, 'chromeos'], [/freebsd/, 'freebsd'], [/openbsd/, 'openbsd'], [/netbsd/, 'netbsd'],
];

export function osFamily(os: string | null, name: string): VmItem['osFamily'] {
  const s = `${os ?? ''} ${name}`.toLowerCase();
  for (const [word, family] of NAMES) if (word.test(s)) return family;
  if (s.includes('other')) return 'other';
  return os ? 'linux' : 'other';
}

async function ipOf(name: string): Promise<string | null> {
  for (const source of ['lease', 'agent', 'arp']) {
    const out = await virsh(['domifaddr', name, '--source', source], 5000).catch(() => '');
    const ip = /ipv4\s+([\d.]+)\//.exec(out)?.[1];
    if (ip) return ip;
  }
  return null;
}

/** QEMU process start (host PID namespace; USER_HZ = 100). */
async function startedAt(name: string, bootedAt: Date): Promise<string | null> {
  const pid = await read(`${env.hostRoot}/run/libvirt/qemu/${name}.pid`);
  const stat = pid ? await read(`/proc/${pid.trim()}/stat`) : null;
  const ticks = Number(stat?.slice(stat.lastIndexOf(')') + 2).split(' ')[19]);
  return Number.isFinite(ticks)
    ? new Date(bootedAt.getTime() + (ticks / 100) * 1000).toISOString()
    : null;
}

/** Definition file birth (≈ when the VM was created). */
async function createdAt(name: string): Promise<string | null> {
  const s = await stat(`${env.hostRoot}/etc/libvirt/qemu/${name}.xml`).catch(() => null);
  if (!s) return null;
  return (s.birthtimeMs > 0 ? s.birthtime : s.mtime).toISOString();
}

export interface VmSampler {
  cpuPct(name: string): number | null;
  history(name: string): VmDetail['history'];
  rates(name: string): { rx: number; tx: number };
}

export async function listVms(sampler: VmSampler, bootedAt: Date): Promise<VmItem[]> {
  const stats = await domstats();
  const autostart = new Set(
    (await virsh(['list', '--all', '--name', '--autostart']).catch(() => ''))
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean),
  );
  return Promise.all(
    stats.map(async (s) => {
      const x = await xmlInfo(s.name);
      const running = s.state === 'running';
      return {
        name: s.name,
        uuid: x.uuid,
        description: x.description,
        os: x.os,
        osFamily: x.family,
        webUi: x.webUi,
        login: x.login,
        state: s.state,
        vcpus: s.vcpus,
        cpuPct: running ? sampler.cpuPct(s.name) : null,
        memUsed: running ? s.memUsed : null,
        memMax: s.memMax,
        diskUsed: s.diskAlloc || null,
        diskCapacity: s.diskCap || null,
        ip: running ? await ipOf(s.name) : null,
        startedAt: running ? await startedAt(s.name, bootedAt) : null,
        autostart: autostart.has(s.name) || x.agentStarts,
      };
    }),
  ).then((l) =>
    l.sort(
      (a, b) =>
        Number(b.state === 'running') - Number(a.state === 'running') ||
        a.name.localeCompare(b.name),
    ),
  );
}

/** The user names and the password Servix installed the VM's system with; null for a VM it did not install. */
export async function vmLogin(nameRaw: unknown): Promise<VmLogin | null> {
  const own = /<(?:servix|techshan):vm\b[^>]*>/.exec(await dumpxml(['dumpxml', '--inactive', vmName(nameRaw)]))?.[0] ?? '';
  const users = /\busers="([^"]+)"/.exec(own)?.[1];
  const password = /\bpassword="([^"]*)"/.exec(own)?.[1];
  return users && password != null ? { users: unxml(users).split(','), password: unxml(password) } : null;
}

export async function vmDetail(
  nameRaw: unknown,
  sampler: VmSampler,
  bootedAt: Date,
): Promise<VmDetail> {
  const name = vmName(nameRaw);
  const item = (await listVms(sampler, bootedAt)).find((v) => v.name === name);
  if (!item) throw new AgentError(404, 'NOT_FOUND', 'VM not found');
  const x = await xmlInfo(name);
  const info = await virsh(['dominfo', name]);
  const id = /^Id:\s*(\d+)/m.exec(info)?.[1];
  // A running VM has two definitions: the machine as it runs and the saved one it starts from next time.
  // A disk in only one of them is waiting for the next full shutdown and start.
  const live = item.state === 'running' || item.state === 'paused';
  const savedXml = await dumpxml(['dumpxml', '--inactive', name]);
  const savedAll = live ? parseDevices(savedXml) : [];
  const saved = savedAll.filter((d) => d.device === 'disk' && d.source);
  // A CD drive added while the VM runs exists only in the saved definition until the next start.
  const savedCd = savedAll.find((d) => d.device === 'cdrom');
  const listed = [
    ...x.disks.map((d) => ({
      ...d,
      pending: live && !saved.some((s) => s.target === d.target) ? ('remove' as const) : null,
    })),
    ...saved
      .filter((s) => !x.disks.some((d) => d.target === s.target))
      .map((s) => ({ target: s.target, source: s.source!, bus: s.bus, pending: 'add' as const })),
  ];
  const disks = await Promise.all(
    listed.map(async (d) => {
      const bi = await virsh(
        d.pending === 'add' ? ['vol-info', '--bytes', d.source] : ['domblkinfo', name, d.target],
      ).catch(() => '');
      const cap = /Capacity:\s*(\d+)/.exec(bi)?.[1];
      const alloc = /Allocation:\s*(\d+)/.exec(bi)?.[1];
      return { ...d, capacity: cap ? Number(cap) : null, allocation: alloc ? Number(alloc) : null };
    }),
  );
  const pool = x.disks[0]
    ? (await virsh(['vol-pool', x.disks[0].source]).catch(() => '')).trim() || null
    : null;
  const rates = sampler.rates(name);
  return {
    ...item,
    id: id ? Number(id) : null,
    node: hostname(),
    createdAt: await createdAt(name),
    mac: x.mac,
    bridge: x.bridge,
    datastore: pool,
    disks,
    cdrom: x.cdrom ?? (savedCd ? { target: savedCd.target, source: savedCd.source } : null),
    nics: mergeNics(live, live ? parseNics(await dumpxml(['dumpxml', name])) : [], parseNics(savedXml)),
    boot: parseBoot(savedXml),
    vnc: x.vnc,
    rxRate: rates.rx,
    txRate: rates.tx,
    history: sampler.history(name),
  };
}

const ACTIONS: Record<string, string[]> = {
  start: ['start'],
  shutdown: ['shutdown'],
  reboot: ['reboot'],
  destroy: ['destroy'],
  suspend: ['suspend'],
  resume: ['resume'],
};

const userStopped = new Set<string>();
export const clearUserStopped = (name: string) => userStopped.delete(name);
export const wasUserStopped = (name: string) => userStopped.has(name);

export async function vmAction(nameRaw: unknown, action: unknown): Promise<void> {
  const name = vmName(nameRaw);
  if (action === 'autostart-on' || action === 'autostart-off') return setAutostart(name, action === 'autostart-on').finally(() => forgetXml(name));
  const cmd = typeof action === 'string' ? ACTIONS[action] : undefined;
  if (!cmd) throw new AgentError(400, 'INVALID_INPUT', 'Unknown VM action');
  if (action === 'destroy' || action === 'shutdown') userStopped.add(name);
  if (action === 'start' || action === 'reboot') userStopped.delete(name);
  if (action === 'start') await pinUsbPorts(name);
  try {
    await virsh([cmd[0]!, name, ...cmd.slice(1)], 120_000).catch((e: Error) => {
      if (/Multiple USB devices/.test(e.message))
        throw new AgentError(409, 'USB_AMBIGUOUS', 'Two USB devices of the same model are plugged in: choose the one the VM gets in Edit VM');
      throw e;
    });
  } finally {
    forgetXml(name);
  }
}

/** Before a start: a USB device the VM is given by its port gets the device number it has there now. */
export async function pinUsbPorts(name: string): Promise<void> {
  const xml = await dumpxml(['dumpxml', '--inactive', '--security-info', name]);
  if (!xml.includes('ua-usbport-')) return;
  const pinned = pinUsb(xml, await usbPorts());
  if (pinned.missing.length)
    throw new AgentError(409, 'USB_MISSING', `${pinned.missing.map((id) => `${id.split('@')[0]} is not plugged into USB port ${id.split('@')[1]}`).join('; ')}: plug it in there, or make it optional in Edit VM`);
  if (pinned.xml !== xml) {
    await defineXml(pinned.xml);
    forgetXml(name);
  }
}

/** Remove the VM definition; optionally its disks. */
export async function undefineVm(nameRaw: unknown, removeStorage: boolean): Promise<void> {
  const name = vmName(nameRaw);
  const state = (await virsh(['domstate', name])).trim();
  if (state === 'running' || state === 'paused')
    throw new AgentError(409, 'VM_RUNNING', 'Shut the VM down first');
  // Only the VM's own disks — never --remove-all-storage, which also deletes the ISO in its CD drive (shared with other VMs).
  forgetXml(name);
  const disks = removeStorage ? (await xmlInfo(name)).disks.map((d) => d.target) : [];
  await virsh(
    [
      'undefine',
      name,
      '--nvram',
      '--snapshots-metadata',
      ...(disks.length ? ['--storage', disks.join(',')] : []),
    ],
    120_000,
  );
  userStopped.delete(name);
  await cleanupUnattended(name);
  forgetXml(name);
}
