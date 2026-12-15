// Author: RAUSHAN KUMAR CHAUDHARY
import { readdir } from 'node:fs/promises';
import type { VmBootDevice, VmDetail } from '@servix/types';
import { env } from '../env.js';
import { AgentError } from '../http.js';
import { forgetXml } from './domains.js';
import { listNetworks } from './resources.js';
import { defineXml, dumpxml, virsh, vmName } from './virsh.js';

type Nic = Omit<VmDetail['nics'][number], 'pending'>;

const bad = (message: string) => new AgentError(400, 'INVALID_INPUT', message);
const MODELS = ['virtio', 'e1000e', 'e1000', 'rtl8139'];
const BOOT: VmBootDevice[] = ['hd', 'cdrom', 'network'];

/** Network cards of a domain XML that sit on a libvirt network or a bridge of the server. Pure (tested). */
export function parseNics(xml: string): Nic[] {
  return [
    ...xml.matchAll(/<interface type="(network|bridge)"[^>]*>([\s\S]*?)<\/interface>/g),
  ].flatMap((m) => {
    const mac = /<mac address="([^"]+)"/.exec(m[2]!)?.[1];
    const source = /<source (?:network|bridge)="([^"]+)"/.exec(m[2]!)?.[1];
    if (!mac || !source) return [];
    return [
      {
        mac: mac.toLowerCase(),
        kind: m[1] as Nic['kind'],
        source,
        model: /<model type="([^"]+)"/.exec(m[2]!)?.[1] ?? 'rtl8139',
        linkUp: !/<link state="down"/.test(m[2]!),
      },
    ];
  });
}

/** What the VM tries to start from, in order, and whether it shows a boot menu. Pure (tested). */
export function parseBoot(xml: string): VmDetail['boot'] {
  const os = /<os\b[^>]*>([\s\S]*?)<\/os>/.exec(xml)?.[1] ?? '';
  let order = [...os.matchAll(/<boot dev="([^"]+)"/g)]
    .map((m) => m[1]!)
    .filter((d): d is VmBootDevice => BOOT.includes(d as VmBootDevice));
  if (!order.length) {
    // Other tools number the devices themselves (<boot order="1"/> inside a disk or a network card).
    const numbered = [...xml.matchAll(/<(disk|interface)\b([^>]*)>([\s\S]*?)<\/\1>/g)].flatMap(
      (m) => {
        const n = /<boot order="(\d+)"/.exec(m[3]!)?.[1];
        if (!n) return [];
        const dev: VmBootDevice =
          m[1] === 'interface' ? 'network' : /device="cdrom"/.test(m[2]!) ? 'cdrom' : 'hd';
        return [{ n: Number(n), dev }];
      },
    );
    order = [...new Set(numbered.sort((a, b) => a.n - b.n).map((x) => x.dev))];
  }
  return { order: order.length ? order : ['hd'], menu: /<bootmenu enable="yes"/.test(os) };
}

/** The same definition with a new start order. Pure (tested). */
export function withBoot(xml: string, order: VmBootDevice[], menu: boolean): string {
  const boot = `${order.map((d) => `<boot dev="${d}"/>`).join('')}${menu ? '<bootmenu enable="yes" timeout="3000"/>' : ''}`;
  return (
    xml
      // Numbered devices and an order in <os> cannot be mixed.
      .replace(/\s*<boot order="\d+"\/>/g, '')
      .replace(
        /(<os\b[^>]*>)([\s\S]*?)(<\/os>)/,
        (_m, open: string, body: string, close: string) =>
          `${open}${body.replace(/\s*<boot dev="[^"]*"\/>/g, '').replace(/\s*<bootmenu\b[^>]*\/>/g, '')}${boot}${close}`,
      )
  );
}

const isLive = async (name: string) =>
  ['running', 'paused'].includes((await virsh(['domstate', name])).trim());

/** Bridges of the server itself (a VM on one is a machine on that network). */
async function hostBridges(): Promise<string[]> {
  const names = await readdir(`${env.hostRoot}/sys/class/net`).catch(() => [] as string[]);
  const out: string[] = [];
  for (const n of names)
    if (
      await readdir(`${env.hostRoot}/sys/class/net/${n}/bridge`).then(
        () => true,
        () => false,
      )
    )
      out.push(n);
  return out;
}

/** Where a network card can be plugged in: libvirt networks, and the server's bridges that are not one of them. */
export async function nicSources(): Promise<
  { kind: Nic['kind']; name: string; note: string | null }[]
> {
  const networks = await listNetworks();
  const own = new Set(networks.map((n) => n.bridge));
  const bridges = (await hostBridges()).filter(
    (b) => !own.has(b) && !/^(docker\d*|br-[0-9a-f]{12})$/.test(b),
  );
  return [
    ...networks.map((n) => ({
      kind: 'network' as const,
      name: n.name,
      note: n.active ? n.subnet : 'not started',
    })),
    ...bridges.map((b) => ({ kind: 'bridge' as const, name: b, note: 'bridge of this server' })),
  ];
}

/** The network or bridge of that name, checked against what the server has. */
export async function nicSource(
  kindRaw: unknown,
  nameRaw: unknown,
): Promise<{ kind: Nic['kind']; name: string }> {
  const name = vmName(nameRaw);
  const found = (await nicSources()).find(
    (s) => s.name === name && (kindRaw == null || s.kind === kindRaw),
  );
  if (!found) throw bad(`There is no network or bridge called ${name}`);
  return found;
}

const model = (v: unknown): string => {
  if (typeof v !== 'string' || !MODELS.includes(v))
    throw bad(`Card type must be one of ${MODELS.join(', ')}`);
  return v;
};

const macOf = (v: unknown): string => {
  if (typeof v !== 'string' || !/^([0-9a-f]{2}:){5}[0-9a-f]{2}$/i.test(v))
    throw bad('Invalid network card address');
  return v.toLowerCase();
};

const saved = async (name: string) => parseNics(await dumpxml(['dumpxml', '--inactive', name]));
const running = async (name: string) =>
  (await isLive(name)) ? parseNics(await dumpxml(['dumpxml', name])) : [];

/** Network cards for the details panel: a card in only one of the two definitions waits for the next start. */
export function mergeNics(live: boolean, now: Nic[], next: Nic[]): VmDetail['nics'] {
  if (!live) return next.map((n) => ({ ...n, pending: null }));
  return [
    ...now.map((n) => {
      const s = next.find((x) => x.mac === n.mac);
      // What is saved is what the person asked for; a difference to the running card is still to come.
      return s
        ? {
            ...s,
            linkUp: n.linkUp,
            pending: s.source !== n.source || s.model !== n.model ? ('change' as const) : null,
          }
        : { ...n, pending: 'remove' as const };
    }),
    ...next
      .filter((s) => !now.some((n) => n.mac === s.mac))
      .map((s) => ({ ...s, pending: 'add' as const })),
  ];
}

/** Try on the running machine and in the saved definition; fall back to the saved definition alone. */
async function apply(name: string, args: string[]): Promise<{ live: boolean }> {
  if (!(await isLive(name))) {
    await virsh([...args, '--config'], 60_000);
    return { live: true };
  }
  try {
    await virsh([...args, '--live', '--config'], 60_000);
    return { live: true };
  } catch {
    await virsh([...args, '--config'], 60_000);
    return { live: false };
  }
}

/** Add a network card on a libvirt network or a bridge of the server. */
export async function addNic(
  nameRaw: unknown,
  body: { kind?: unknown; source?: unknown; model?: unknown },
): Promise<{ mac: string | null; live: boolean }> {
  const name = vmName(nameRaw);
  const src = await nicSource(body.kind, body.source);
  const before = new Set((await saved(name)).map((n) => n.mac));
  if (before.size >= 8) throw bad('A VM can have at most 8 network cards here');
  try {
    const { live } = await apply(name, [
      'attach-interface',
      name,
      src.kind,
      src.name,
      '--model',
      model(body.model ?? 'virtio'),
    ]);
    return { mac: (await saved(name)).find((n) => !before.has(n.mac))?.mac ?? null, live };
  } finally {
    forgetXml(name);
  }
}

/** Unplug and remove a network card. */
export async function removeNic(nameRaw: unknown, macRaw: unknown): Promise<{ live: boolean }> {
  const name = vmName(nameRaw);
  const mac = macOf(macRaw);
  const card = (await saved(name)).find((n) => n.mac === mac);
  try {
    if (!card) {
      // Only the running machine still has it (removed earlier "at the next start").
      const now = (await running(name)).find((n) => n.mac === mac);
      if (!now) throw new AgentError(404, 'NOT_FOUND', 'Network card not found');
      await virsh(['detach-interface', name, now.kind, '--mac', mac, '--live'], 60_000);
      return { live: true };
    }
    const held = (await running(name)).some((n) => n.mac === mac);
    if (!held) {
      await virsh(['detach-interface', name, card.kind, '--mac', mac, '--config'], 60_000);
      return { live: true };
    }
    let { live } = await apply(name, ['detach-interface', name, card.kind, '--mac', mac]);
    // A guest without a running system never answers the unplug request; the card then leaves at the next start.
    for (let tries = 0; live && (await running(name)).some((n) => n.mac === mac); tries++) {
      if (tries === 5) live = false;
      else await new Promise((r) => setTimeout(r, 1000));
    }
    return { live };
  } finally {
    forgetXml(name);
  }
}

/** One <interface> element of a definition, found by its address. */
function nicXml(xml: string, mac: string): string | null {
  return (
    [...xml.matchAll(/<interface\b[^>]*>[\s\S]*?<\/interface>/g)]
      .map((m) => m[0])
      .find((x) => new RegExp(`<mac address="${mac}"`, 'i').test(x)) ?? null
  );
}

/** Move a card to another network, change its type, or plug / unplug its cable. */
export async function updateNic(
  nameRaw: unknown,
  macRaw: unknown,
  body: { kind?: unknown; source?: unknown; model?: unknown; linkUp?: unknown },
): Promise<{ live: boolean }> {
  const name = vmName(nameRaw);
  const mac = macOf(macRaw);
  const xml = await dumpxml(['dumpxml', '--inactive', '--security-info', name]);
  const old = nicXml(xml, mac);
  const card = parseNics(old ?? '')[0];
  if (!old || !card) throw new AgentError(404, 'NOT_FOUND', 'Network card not found');
  const src =
    body.source == null
      ? { kind: card.kind, name: card.source }
      : await nicSource(body.kind, body.source);
  // A card type the panel does not offer (set by another tool) stays as it is.
  const type = body.model == null || body.model === card.model ? card.model : model(body.model);
  const linkUp = typeof body.linkUp === 'boolean' ? body.linkUp : card.linkUp;
  const link = `<link state="${linkUp ? 'up' : 'down'}"/>`;
  let next = old
    .replace(/<interface type="[^"]+"/, `<interface type="${src.kind}"`)
    .replace(/<source (?:network|bridge)="[^"]+"[^>]*\/>/, `<source ${src.kind}="${src.name}"/>`)
    .replace(/\s*<link state="[^"]+"\/>/, '');
  next = /<model type=/.test(next)
    ? next.replace(/<model type="[^"]+"\/>/, `<model type="${type}"/>`)
    : next.replace('</interface>', `<model type="${type}"/></interface>`);
  next = next.replace('</interface>', `${link}</interface>`);
  // Another card type sits at another place in the machine: the old address would no longer fit.
  if (type !== card.model)
    next = next.replace(/\s*<address type="pci"[^>]*\/>/, '').replace(/\s*<alias\b[^>]*\/>/, '');
  try {
    await defineXml(xml.replace(old, next));
    const now = (await running(name)).find((n) => n.mac === mac);
    if (!now) return { live: true };
    // The running machine takes a new network and the cable state at once; a new card type only at the next start.
    if (type !== now.model) return { live: false };
    const liveXml = nicXml(await dumpxml(['dumpxml', name]), mac);
    if (!liveXml) return { live: false };
    const liveNext = liveXml
      .replace(/<interface type="[^"]+"/, `<interface type="${src.kind}"`)
      .replace(/<source (?:network|bridge)="[^"]+"[^>]*\/>/, `<source ${src.kind}="${src.name}"/>`)
      .replace(/\s*<link state="[^"]+"\/>/, '')
      .replace(/\s*<target dev="[^"]+"\/>/, '')
      .replace('</interface>', `${link}</interface>`);
    return await defineXml(liveNext, ['update-device', name, '--live']).then(
      () => ({ live: true }),
      () => ({ live: false }),
    );
  } finally {
    forgetXml(name);
  }
}

/** Set what the VM starts from, in order (applies at its next start). */
export async function setBoot(
  nameRaw: unknown,
  orderRaw: unknown,
  menuRaw: unknown,
): Promise<{ ok: true }> {
  const name = vmName(nameRaw);
  if (
    !Array.isArray(orderRaw) ||
    !orderRaw.length ||
    orderRaw.some((d) => !BOOT.includes(d as VmBootDevice)) ||
    new Set(orderRaw).size !== orderRaw.length
  )
    throw bad('Start order: disk, CD drive and network, each at most once');
  const xml = await dumpxml(['dumpxml', '--inactive', '--security-info', name]);
  await defineXml(withBoot(xml, orderRaw as VmBootDevice[], menuRaw === true));
  forgetXml(name);
  return { ok: true };
}
