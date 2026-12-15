// Author: RAUSHAN KUMAR CHAUDHARY
import type { HostTask } from '@servix/types';
import { hostCmd, hostCmdOk } from '../../../host-cmd.js';
import { hostHasSystemd, hostRead, hostWhich, hostWrite } from '../../../host-fs.js';
import { AgentError, bad, notFound } from '../../../http.js';
import { CLIENT_DIR, clientFile, listTunnels, NAME, publicKeyOf, tunnelConfs, WG_DIR, wgInstalled } from './overview.js';
import { nextAddress, parseWgConf, renderWgConf, v4Net, wgValues, type WgConf, type WgSection } from './parse.js';
import { installTool } from '../../tools/actions.js';

const conflict = (message: string) => new AgentError(409, 'WIREGUARD_CONFLICT', message);
const ok = { ok: true } as const;
const HOST = /^(?=.{1,253}$)([A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?)(\.[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?)*$/;
const V6 = /^[0-9A-Fa-f:]{2,39}$/;
const KEY = /^[A-Za-z0-9+/]{43}=$/;

export const installWireguard = (): Promise<HostTask> => installTool('wireguard');

async function requireWg() {
  if (!(await wgInstalled())) throw new AgentError(422, 'NOT_INSTALLED', 'WireGuard is not installed on this server — install it first');
}

const confPath = (name: string) => `${WG_DIR}/${name}.conf`;

async function tunnel(name: unknown): Promise<{ name: string; conf: WgConf }> {
  await requireWg();
  const t = (await tunnelConfs()).find((x) => x.name === name);
  if (!t) throw notFound('WireGuard tunnel');
  return t;
}

async function isUp(name: string) {
  return (await hostCmd(['wg', 'show', name], 10_000)).code === 0;
}

async function writeConf(name: string, conf: WgConf) {
  await hostCmdOk(['sh', '-c', 'mkdir -p "$1" && chmod 700 "$1"', 'sh', WG_DIR]);
  await hostWrite(confPath(name), renderWgConf(conf), '600');
}

/** Hand a changed peer list to the running tunnel without dropping the peers that are connected. */
async function sync(name: string) {
  if (!(await isUp(name))) return;
  // The pipe gives wg a file it can open by name.
  await hostCmdOk(['sh', '-c', 'wg-quick strip "$1" | wg syncconf "$1" /dev/stdin', 'sh', name], 30_000);
}

/** The rules that let peers reach the internet and the local network through this server, in the firewall tool it has. */
async function natRules(subnet: string): Promise<{ up: string; down: string }> {
  const forward = 'sysctl -q -w net.ipv4.ip_forward=1';
  if (await hostWhich('iptables')) {
    const rules = [`FORWARD -i %i -j ACCEPT`, `FORWARD -o %i -m conntrack --ctstate RELATED,ESTABLISHED -j ACCEPT`];
    return {
      up: `${forward}; ${rules.map((r) => `iptables -I ${r}`).join('; ')}; iptables -t nat -A POSTROUTING -s ${subnet} ! -o %i -j MASQUERADE`,
      down: `${rules.map((r) => `iptables -D ${r}`).join('; ')}; iptables -t nat -D POSTROUTING -s ${subnet} ! -o %i -j MASQUERADE`,
    };
  }
  if (await hostWhich('nft')) {
    return {
      up: `${forward}; nft add table ip servix_%i; nft add chain ip servix_%i post '{ type nat hook postrouting priority 100 ; }'; nft add rule ip servix_%i post ip saddr ${subnet} oifname != "%i" masquerade`,
      down: 'nft delete table ip servix_%i',
    };
  }
  throw new AgentError(422, 'NO_FIREWALL_TOOL', 'Neither iptables nor nft is on this server, so traffic cannot be passed on for the devices — install one, or create the tunnel without internet access');
}

async function start(name: string) {
  if (await hostHasSystemd()) {
    const r = await hostCmd(['systemctl', 'start', `wg-quick@${name}`], 60_000);
    if (r.code === 0) return;
    const log = await hostCmd(['journalctl', '-u', `wg-quick@${name}`, '-n', '8', '--no-pager', '-o', 'cat'], 10_000);
    const why = log.out.split('\n').map((l) => l.trim()).filter((l) => l && !/^\[#\]|^Starting|^Failed to start|Main process exited|Failed with result/.test(l)).pop();
    throw new AgentError(422, 'COMMAND_FAILED', `The tunnel did not start: ${why ?? r.err.trim().split('\n').pop() ?? 'wg-quick failed'}`);
  }
  const r = await hostCmd(['wg-quick', 'up', name], 60_000);
  if (r.code !== 0) throw new AgentError(422, 'COMMAND_FAILED', `The tunnel did not start: ${r.err.trim().split('\n').filter((l) => !l.startsWith('[#]')).pop() ?? 'wg-quick failed'}`);
}

async function stop(name: string) {
  if (await hostHasSystemd()) await hostCmd(['systemctl', 'stop', `wg-quick@${name}`], 60_000);
  // Started by hand, outside the service: taken down the same way.
  if (await isUp(name)) await hostCmd(['wg-quick', 'down', name], 60_000);
  if (await isUp(name)) throw new AgentError(422, 'COMMAND_FAILED', `${name} could not be stopped`);
}

/** A new tunnel other devices connect to: its own key, network and port, started now and with the server. */
export async function createTunnel(body: Record<string, unknown>): Promise<{ name: string }> {
  await requireWg();
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!NAME.test(name)) throw bad('INVALID_INPUT', 'Name: a letter, then letters, digits, - or _ (at most 15), like wg0');
  if ((await tunnelConfs()).some((t) => t.name === name) || (await hostCmd(['ip', 'link', 'show', name], 5000)).code === 0) throw conflict(`This server already has an interface named ${name}`);
  const net = v4Net(typeof body.address === 'string' ? body.address : '');
  if (!net || net.prefix < 16 || net.prefix > 30) throw bad('INVALID_INPUT', 'Address: this server\'s address in the tunnel with its network size, like 10.8.0.1/24');
  const port = Number(body.listenPort);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw bad('INVALID_INPUT', 'Port: 1–65535');
  if ((await listTunnels()).some((t) => t.listenPort === port)) throw conflict(`Port ${port} is already used by another tunnel`);
  const nat = body.nat === true ? await natRules(net.network) : null;
  const privateKey = (await hostCmdOk(['wg', 'genkey'], 10_000)).trim();
  const entries: WgSection['entries'] = [['PrivateKey', privateKey], ['Address', `${net.ip}/${net.prefix}`], ['ListenPort', String(port)], ...(nat ? ([['PostUp', nat.up], ['PostDown', nat.down]] as WgSection['entries']) : [])];
  await writeConf(name, { managed: true, sections: [{ kind: 'Interface', name: null, entries }] });
  try {
    await start(name);
  } catch (e) {
    await hostCmd(['rm', '-f', confPath(name)]);
    throw e;
  }
  if (await hostHasSystemd()) await hostCmd(['systemctl', 'enable', `wg-quick@${name}`], 30_000);
  return { name };
}

/** Save a configuration file received from a VPN provider or another server. It is not started: that is a separate step. */
export async function importTunnel(body: Record<string, unknown>): Promise<{ name: string }> {
  await requireWg();
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!NAME.test(name)) throw bad('INVALID_INPUT', 'Name: a letter, then letters, digits, - or _ (at most 15), like wg0');
  if ((await tunnelConfs()).some((t) => t.name === name) || (await hostCmd(['ip', 'link', 'show', name], 5000)).code === 0) throw conflict(`This server already has an interface named ${name}`);
  const text = typeof body.config === 'string' ? body.config : '';
  if (!text.trim() || text.length > 32_000) throw bad('INVALID_INPUT', 'Paste the configuration file');
  const conf = parseWgConf(text.replace(/\r/g, ''));
  const ifaces = conf.sections.filter((s) => s.kind === 'Interface');
  const peers = conf.sections.filter((s) => s.kind === 'Peer');
  if (ifaces.length !== 1 || !KEY.test(wgValues(ifaces[0], 'PrivateKey')[0] ?? '')) throw bad('INVALID_INPUT', 'This is not a WireGuard configuration: it needs one [Interface] block with a PrivateKey');
  if (!peers.length || peers.some((p) => !KEY.test(wgValues(p, 'PublicKey')[0] ?? ''))) throw bad('INVALID_INPUT', 'This is not a WireGuard configuration: it needs a [Peer] block with a PublicKey');
  await writeConf(name, { ...conf, managed: true });
  return { name };
}

export async function setTunnelState(body: Record<string, unknown>): Promise<typeof ok> {
  const t = await tunnel(body.name);
  if (body.up === true) {
    if (await isUp(t.name)) throw conflict(`${t.name} is already running`);
    await start(t.name);
  } else await stop(t.name);
  return ok;
}

/** Start the tunnel with the server, or not. */
export async function setTunnelEnabled(body: Record<string, unknown>): Promise<typeof ok> {
  const t = await tunnel(body.name);
  if (!(await hostHasSystemd())) throw new AgentError(422, 'UNSUPPORTED', 'Starting a tunnel with the server is arranged through systemd, which this server does not use');
  await hostCmdOk(['systemctl', body.enabled === true ? 'enable' : 'disable', `wg-quick@${t.name}`], 30_000);
  return ok;
}

/** Stop a tunnel made here and remove it with its keys and the configurations of its devices. */
export async function deleteTunnel(body: Record<string, unknown>): Promise<typeof ok> {
  const t = await tunnel(body.name);
  if (!t.conf.managed) throw conflict(`${t.name} was not set up from this page — remove ${confPath(t.name)} by hand to delete it`);
  await stop(t.name);
  if (await hostHasSystemd()) await hostCmd(['systemctl', 'disable', `wg-quick@${t.name}`], 30_000);
  await hostCmd(['rm', '-f', confPath(t.name)]);
  await hostCmd(['rm', '-rf', `${CLIENT_DIR}/${t.name}`]);
  return ok;
}

function endpointOf(raw: unknown, port: number): string {
  const v = typeof raw === 'string' ? raw.trim() : '';
  const m = /^\[([0-9A-Fa-f:]+)\](?::(\d{1,5}))?$/.exec(v) ?? /^([^:]+)(?::(\d{1,5}))?$/.exec(v);
  const host = m ? m[1]! : v;
  const p = m?.[2] ? Number(m[2]) : port;
  if (!(HOST.test(host) || V6.test(host)) || p < 1 || p > 65535) throw bad('INVALID_INPUT', 'Address of this server: the name or IP address the device reaches it at from outside, like vpn.example.com or 203.0.113.7');
  return `${V6.test(host) && host.includes(':') ? `[${host}]` : host}:${p}`;
}

/**
 * Add a device: its keys are made here, the tunnel learns its public key, and
 * the configuration for the device (with its private key) is returned and kept.
 */
export async function addPeer(body: Record<string, unknown>): Promise<{ publicKey: string; name: string; config: string }> {
  const t = await tunnel(body.tunnel);
  if (!t.conf.managed) throw conflict(`${t.name} was not set up from this page — its devices are added in its file`);
  const iface = t.conf.sections.find((s) => s.kind === 'Interface');
  const peers = t.conf.sections.filter((s) => s.kind === 'Peer');
  if (peers.some((p) => wgValues(p, 'Endpoint').length)) throw conflict(`${t.name} connects out to another server — devices are added on that server`);
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (!/^[A-Za-z0-9][A-Za-z0-9 ._-]{0,39}$/.test(name)) throw bad('INVALID_INPUT', 'Name: letters, digits, spaces or . _ - (at most 40), like "Phone"');
  if (peers.some((p) => p.name?.toLowerCase() === name.toLowerCase())) throw conflict(`${t.name} already has a device named ${name}`);
  const own = wgValues(iface, 'Address').find((a) => v4Net(a));
  const net = own ? v4Net(own) : null;
  const port = Number(wgValues(iface, 'ListenPort')[0]);
  if (!net || !port) throw conflict(`${t.name} has no IPv4 address or no port in its file, so a device cannot be given one`);
  const address = nextAddress(own!, [net.ip, ...peers.flatMap((p) => wgValues(p, 'AllowedIPs'))]);
  if (!address) throw conflict(`Every address of ${net.network} is taken`);
  const endpoint = endpointOf(body.endpoint, port);
  const all = body.allowed !== 'tunnel';
  const dns = (typeof body.dns === 'string' ? body.dns : '').split(',').map((d) => d.trim()).filter(Boolean);
  if (dns.some((d) => !/^(\d{1,3}\.){3}\d{1,3}$/.test(d) && !V6.test(d)) || dns.length > 4) throw bad('INVALID_INPUT', 'DNS: up to four IP addresses, like 1.1.1.1');

  const serverKey = await publicKeyOf(wgValues(iface, 'PrivateKey')[0]);
  if (!serverKey) throw conflict(`${t.name} has no usable private key in its file`);
  const privateKey = (await hostCmdOk(['wg', 'genkey'], 10_000)).trim();
  const publicKey = await publicKeyOf(privateKey);
  const psk = (await hostCmdOk(['wg', 'genpsk'], 10_000)).trim();
  if (!publicKey) throw new AgentError(500, 'COMMAND_FAILED', 'A key for the device could not be made');

  const config = renderWgConf({
    managed: false,
    sections: [
      { kind: 'Interface', name: null, entries: [['PrivateKey', privateKey], ['Address', `${address}/${net.prefix}`], ...(dns.length ? ([['DNS', dns.join(', ')]] as WgSection['entries']) : [])] },
      { kind: 'Peer', name: null, entries: [['PublicKey', serverKey], ['PresharedKey', psk], ['Endpoint', endpoint], ['AllowedIPs', all ? '0.0.0.0/0, ::/0' : net.network], ['PersistentKeepalive', '25']] },
    ],
  });
  await writeConf(t.name, { ...t.conf, sections: [...t.conf.sections, { kind: 'Peer', name, entries: [['PublicKey', publicKey], ['PresharedKey', psk], ['AllowedIPs', `${address}/32`]] }] });
  const file = clientFile(t.name, publicKey);
  await hostCmdOk(['sh', '-c', 'umask 077; mkdir -p "$1" && chmod 700 "$2" "$1"', 'sh', `${CLIENT_DIR}/${t.name}`, WG_DIR]);
  await hostWrite(file, config, '600');
  await sync(t.name);
  return { publicKey, name, config };
}

function peerOf(t: { name: string; conf: WgConf }, publicKey: unknown) {
  const p = t.conf.sections.find((s) => s.kind === 'Peer' && wgValues(s, 'PublicKey')[0] === publicKey);
  if (!p || typeof publicKey !== 'string') throw notFound('Device');
  return { peer: p, publicKey };
}

/** The configuration that was made for a device, to show or scan again. */
export async function peerConfig(body: Record<string, unknown>): Promise<{ name: string; config: string }> {
  const t = await tunnel(body.tunnel);
  const { peer, publicKey } = peerOf(t, body.publicKey);
  const config = await hostRead(clientFile(t.name, publicKey));
  if (!config) throw new AgentError(404, 'NO_CONFIG', 'The configuration of this device is not kept on this server — remove the device and add it again to get a new one');
  return { name: peer.name ?? publicKey.slice(0, 8), config };
}

/** Take a device out: it is cut off at once and its configuration stops working. */
export async function removePeer(body: Record<string, unknown>): Promise<typeof ok> {
  const t = await tunnel(body.tunnel);
  if (!t.conf.managed) throw conflict(`${t.name} was not set up from this page — its devices are removed in its file`);
  const { peer, publicKey } = peerOf(t, body.publicKey);
  await writeConf(t.name, { ...t.conf, sections: t.conf.sections.filter((s) => s !== peer) });
  await hostCmd(['rm', '-f', clientFile(t.name, publicKey)]);
  await sync(t.name);
  return ok;
}
