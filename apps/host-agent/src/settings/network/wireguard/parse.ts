// Author: RAUSHAN KUMAR CHAUDHARY
/** One [Interface] or [Peer] block of a wg-quick file. Keys may repeat (Address, AllowedIPs, PostUp). */
export interface WgSection {
  kind: 'Interface' | 'Peer';
  /** "# Name = Phone" inside a peer block: the name given on the page. */
  name: string | null;
  entries: [key: string, value: string][];
}

export interface WgConf {
  /** Written by this page (its first line says so). */
  managed: boolean;
  sections: WgSection[];
}

export const MANAGED = '# Managed by Servix';

/** A wg-quick configuration file. Pure (tested). */
export function parseWgConf(text: string): WgConf {
  const conf: WgConf = { managed: text.trimStart().startsWith(MANAGED), sections: [] };
  let cur: WgSection | null = null;
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    const head = /^\[(interface|peer)\]$/i.exec(line);
    if (head) {
      cur = { kind: head[1]!.toLowerCase() === 'interface' ? 'Interface' : 'Peer', name: null, entries: [] };
      conf.sections.push(cur);
      continue;
    }
    if (!cur) continue;
    const name = /^#\s*Name\s*=\s*(.+)$/i.exec(line);
    if (name) cur.name = name[1]!.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq > 0) cur.entries.push([line.slice(0, eq).trim(), line.slice(eq + 1).replace(/\s+#.*$/, '').trim()]);
  }
  return conf;
}

/** The file for a configuration; reads back the same. Pure (tested). */
export function renderWgConf(conf: WgConf): string {
  const blocks = conf.sections.map((s) => [`[${s.kind}]`, ...(s.name ? [`# Name = ${s.name}`] : []), ...s.entries.map(([k, v]) => `${k} = ${v}`)].join('\n'));
  return `${conf.managed ? `${MANAGED}\n` : ''}${blocks.join('\n\n')}\n`;
}

/** Every value of a key in a block, comma lists split: AllowedIPs = a, b → ['a', 'b']. */
export const wgValues = (s: WgSection | undefined, key: string): string[] =>
  (s?.entries ?? [])
    .filter(([k]) => k.toLowerCase() === key.toLowerCase())
    .flatMap(([, v]) => v.split(','))
    .map((v) => v.trim())
    .filter(Boolean);
/** A key's value as written (PostUp lines hold commas of their own). */
export const wgRaw = (s: WgSection | undefined, key: string): string[] => (s?.entries ?? []).filter(([k]) => k.toLowerCase() === key.toLowerCase()).map(([, v]) => v);

export interface WgLivePeer {
  endpoint: string | null;
  latestHandshake: string | null;
  rxBytes: number;
  txBytes: number;
}
export interface WgLive {
  publicKey: string | null;
  listenPort: number | null;
  peers: Map<string, WgLivePeer>;
}

/** `wg show all dump`: what each running tunnel and peer is doing. The private keys in it are dropped. Pure (tested). */
export function parseWgDump(text: string): Map<string, WgLive> {
  const out = new Map<string, WgLive>();
  for (const line of text.split('\n')) {
    const c = line.split('\t');
    if (c.length === 5) out.set(c[0]!, { publicKey: c[2] && c[2] !== '(none)' ? c[2] : null, listenPort: Number(c[3]) || null, peers: new Map() });
    else if (c.length >= 9) {
      const hs = Number(c[5]);
      out.get(c[0]!)?.peers.set(c[1]!, { endpoint: c[3] && c[3] !== '(none)' ? c[3] : null, latestHandshake: hs > 0 ? new Date(hs * 1000).toISOString() : null, rxBytes: Number(c[6]) || 0, txBytes: Number(c[7]) || 0 });
    }
  }
  return out;
}

const toInt = (ip: string) => ip.split('.').reduce((n, o) => n * 256 + Number(o), 0);
const toIp = (n: number) => [24, 16, 8, 0].map((s) => Math.floor(n / 2 ** s) % 256).join('.');
const V4 = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\/(\d{1,2})$/;

/** '10.8.0.1/24' → { network: '10.8.0.0/24', … }; null when it is not an IPv4 address with a prefix. Pure (tested). */
export function v4Net(cidr: string): { ip: string; prefix: number; network: string; first: number; last: number } | null {
  const m = V4.exec(cidr.trim());
  if (!m || m.slice(1, 5).some((o) => Number(o) > 255) || Number(m[5]) > 32) return null;
  const prefix = Number(m[5]);
  const ip = toInt(cidr.split('/')[0]!);
  const size = 2 ** (32 - prefix);
  const base = Math.floor(ip / size) * size;
  return { ip: toIp(ip), prefix, network: `${toIp(base)}/${prefix}`, first: base + 1, last: base + size - 2 };
}

/** The first address of the tunnel's network nobody has yet. Pure (tested). */
export function nextAddress(tunnelCidr: string, used: string[]): string | null {
  const net = v4Net(tunnelCidr);
  if (!net) return null;
  const taken = new Set(used.map((u) => u.split('/')[0]!));
  for (let n = net.first; n <= net.last; n++) if (!taken.has(toIp(n))) return toIp(n);
  return null;
}
