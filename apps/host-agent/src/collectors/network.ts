// Author: RAUSHAN KUMAR CHAUDHARY
import { host, read, readNum, run } from '../fs-util.js';

/** Default-route interface with the lowest metric (/proc/net/route, host namespace). */
export async function defaultInterface(): Promise<{ name: string; gateway: string } | null> {
  const rows = ((await read('/proc/net/route')) ?? '').split('\n').slice(1);
  const hex = (h: string) => h.match(/../g)!.reverse().map((b) => parseInt(b, 16)).join('.');
  const defaults = rows
    .map((r) => r.trim().split(/\s+/))
    .filter((c) => c[1] === '00000000' && c[2])
    .sort((a, b) => Number(a[6]) - Number(b[6]));
  const d = defaults[0];
  return d ? { name: d[0]!, gateway: hex(d[2]!) } : null;
}

export async function ipv4Of(iface: string): Promise<string | null> {
  const out = await run('ip', ['-j', '-4', 'addr', 'show', 'dev', iface]);
  try {
    return (JSON.parse(out ?? '[]') as { addr_info: { local: string }[] }[])[0]?.addr_info[0]?.local ?? null;
  } catch {
    return null;
  }
}

/** Upstream DNS servers (systemd-resolved's real list, not the 127.0.0.53 stub). */
export async function dnsServers(): Promise<string[]> {
  const text = (await read(host('/run/systemd/resolve/resolv.conf'))) ?? (await read(host('/etc/resolv.conf'))) ?? '';
  return [...text.matchAll(/^nameserver\s+(\S+)/gm)].map((m) => m[1]!).filter((ip) => !ip.startsWith('127.'));
}

export interface IfaceCounters {
  rxBytes: number;
  txBytes: number;
  rxPackets: number;
  txPackets: number;
  rxErrors: number;
  txErrors: number;
}

export async function counters(iface: string): Promise<IfaceCounters> {
  const s = (k: string) => readNum(`/sys/class/net/${iface}/statistics/${k}`).then((v) => v ?? 0);
  const [rxBytes, txBytes, rxPackets, txPackets, rxErrors, txErrors] = await Promise.all(['rx_bytes', 'tx_bytes', 'rx_packets', 'tx_packets', 'rx_errors', 'tx_errors'].map(s));
  return { rxBytes: rxBytes!, txBytes: txBytes!, rxPackets: rxPackets!, txPackets: txPackets!, rxErrors: rxErrors!, txErrors: txErrors! };
}

export async function link(iface: string) {
  const [state, speed, duplex] = await Promise.all([read(`/sys/class/net/${iface}/operstate`), readNum(`/sys/class/net/${iface}/speed`), read(`/sys/class/net/${iface}/duplex`)]);
  return {
    state: (state === 'up' ? 'up' : state === 'down' ? 'down' : 'unknown') as 'up' | 'down' | 'unknown',
    speedMbps: speed != null && speed > 0 ? speed : null,
    duplex: duplex && duplex !== 'unknown' ? duplex : null,
  };
}
