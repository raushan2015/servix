// Author: RAUSHAN KUMAR CHAUDHARY
import { createHash } from 'node:crypto';
import type { WireguardOverview, WireguardTunnel } from '@servix/types';
import { hostCmd } from '../../../host-cmd.js';
import { hostHasSystemd, hostRead, hostWhich } from '../../../host-fs.js';
import { parseWgConf, parseWgDump, wgRaw, wgValues, type WgConf } from './parse.js';

export const WG_DIR = '/etc/wireguard';
/** The configuration handed to each device, kept so it can be shown again. Root only. */
export const CLIENT_DIR = `${WG_DIR}/servix-clients`;
export const NAME = /^[A-Za-z][A-Za-z0-9_-]{0,14}$/;

export const clientFile = (tunnel: string, publicKey: string) => `${CLIENT_DIR}/${tunnel}/${createHash('sha256').update(publicKey).digest('hex').slice(0, 32)}.conf`;

export const wgInstalled = async () => !!(await hostWhich('wg')) && !!(await hostWhich('wg-quick'));

export async function publicKeyOf(privateKey: string | undefined): Promise<string | null> {
  if (!privateKey) return null;
  const r = await hostCmd(['wg', 'pubkey'], 10_000, `${privateKey}\n`);
  return r.code === 0 ? r.out.trim() || null : null;
}

/** The tunnels in /etc/wireguard, each with its parsed file. */
export async function tunnelConfs(): Promise<{ name: string; conf: WgConf }[]> {
  const r = await hostCmd(['sh', '-c', `for f in ${WG_DIR}/*.conf; do [ -f "$f" ] && basename "$f" .conf; done`], 10_000);
  const names = r.out.split('\n').map((l) => l.trim()).filter((n) => NAME.test(n));
  return Promise.all(names.map(async (name) => ({ name, conf: parseWgConf((await hostRead(`${WG_DIR}/${name}.conf`)) ?? '') })));
}

export async function listTunnels(): Promise<WireguardTunnel[]> {
  const [confs, dump, systemd, kept] = await Promise.all([tunnelConfs(), hostCmd(['wg', 'show', 'all', 'dump'], 10_000), hostHasSystemd(), hostCmd(['sh', '-c', `cd ${CLIENT_DIR} 2>/dev/null && find . -name "*.conf" -type f`], 10_000)]);
  const live = parseWgDump(dump.out);
  const stored = new Set(kept.out.split('\n').map((l) => `${CLIENT_DIR}/${l.trim().replace(/^\.\//, '')}`));
  return Promise.all(
    confs.map(async ({ name, conf }): Promise<WireguardTunnel> => {
      const iface = conf.sections.find((s) => s.kind === 'Interface');
      const peers = conf.sections.filter((s) => s.kind === 'Peer');
      const l = live.get(name);
      const port = Number(wgValues(iface, 'ListenPort')[0]) || null;
      const [publicKey, enabled] = await Promise.all([l?.publicKey ?? publicKeyOf(wgValues(iface, 'PrivateKey')[0]), systemd ? hostCmd(['systemctl', 'is-enabled', `wg-quick@${name}`], 10_000).then((r) => r.out.trim() === 'enabled') : Promise.resolve(null)]);
      return {
        name,
        up: !!l,
        enabled,
        addresses: wgValues(iface, 'Address'),
        listenPort: l?.listenPort ?? port,
        publicKey,
        role: peers.some((p) => wgValues(p, 'Endpoint').length) ? 'client' : 'server',
        nat: wgRaw(iface, 'PostUp').some((v) => /masquerade/i.test(v)),
        routesAll: peers.some((p) => wgValues(p, 'AllowedIPs').some((a) => a === '0.0.0.0/0' || a === '::/0')),
        ours: conf.managed,
        peers: peers.map((p) => {
          const key = wgValues(p, 'PublicKey')[0] ?? '';
          const s = l?.peers.get(key);
          return { publicKey: key, name: p.name, allowedIps: wgValues(p, 'AllowedIPs'), endpoint: s?.endpoint ?? wgValues(p, 'Endpoint')[0] ?? null, latestHandshake: s?.latestHandshake ?? null, rxBytes: s?.rxBytes ?? 0, txBytes: s?.txBytes ?? 0, hasConfig: stored.has(clientFile(name, key)) };
        }),
      };
    }),
  );
}

/** GET /v1/network/wireguard */
export async function wireguardOverview(): Promise<WireguardOverview> {
  const installed = await wgInstalled();
  const [tunnels, links, addrs] = await Promise.all([installed ? listTunnels() : Promise.resolve([]), hostCmd(['ip', '-o', 'link', 'show'], 5000), hostCmd(['ip', '-4', '-o', 'addr', 'show'], 5000)]);
  const taken = new Set([...tunnels.map((t) => t.name), ...[...links.out.matchAll(/^\d+:\s+([^:@\s]+)/gm)].map((m) => m[1]!)]);
  const ports = new Set(tunnels.map((t) => t.listenPort));
  const inUse = `${addrs.out}\n${tunnels.flatMap((t) => t.addresses).join('\n')}`;
  let n = 0;
  while (taken.has(`wg${n}`)) n++;
  let net = 8;
  while (net < 250 && new RegExp(`\\b10\\.${net}\\.0\\.`).test(inUse)) net++;
  let port = 51820;
  while (ports.has(port)) port++;
  return { installed, tunnels: tunnels.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })), suggestion: { name: `wg${n}`, address: `10.${net}.0.1/24`, listenPort: port } };
}
