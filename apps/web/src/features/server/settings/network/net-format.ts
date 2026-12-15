// Author: RAUSHAN KUMAR CHAUDHARY
import type { NetInterface } from '@servix/types';

/** Bytes/second → "12.4 MB/s". */
export function rate(bps: number | null | undefined): string {
  if (bps == null) return '—';
  if (bps < 1024) return `${Math.round(bps)} B/s`;
  const f = (v: number) => v.toFixed(v >= 100 ? 0 : 1);
  if (bps < 1024 ** 2) return `${f(bps / 1024)} KB/s`;
  if (bps < 1024 ** 3) return `${f(bps / 1024 ** 2)} MB/s`;
  return `${(bps / 1024 ** 3).toFixed(2)} GB/s`;
}

/** Bytes/second → bits ("100 Mbps") for the traffic chart axis. */
export function bits(bps: number): string {
  const b = bps * 8;
  if (b >= 1e9) return `${+(b / 1e9).toFixed(1)} Gbps`;
  if (b >= 1e6) return `${+(b / 1e6).toFixed(b >= 1e7 ? 0 : 1)} Mbps`;
  if (b >= 1e3) return `${Math.round(b / 1e3)} Kbps`;
  return `${Math.round(b)} bps`;
}

export function speed(mbps: number | null): string {
  if (!mbps) return '-';
  return mbps >= 1000 ? `${+(mbps / 1000).toFixed(1)} Gbps` : `${mbps} Mbps`;
}

export const prefixToMask = (p: number) => (p <= 0 ? '0.0.0.0' : [0, 8, 16, 24].map((s) => ((0xffffffff << (32 - p)) >>> (24 - s)) & 255).join('.'));
export function maskToPrefix(m: string): number | null {
  if (/^\d{1,2}$/.test(m)) return Number(m) <= 32 ? Number(m) : null;
  const parts = m.split('.').map(Number);
  if (parts.length !== 4 || parts.some((x) => !Number.isInteger(x) || x < 0 || x > 255)) return null;
  const bin = parts.map((x) => x.toString(2).padStart(8, '0')).join('');
  return /^1*0*$/.test(bin) ? bin.indexOf('0') === -1 ? 32 : bin.indexOf('0') : null;
}

export type LinkStatus = 'Connected' | 'Disconnected' | 'Disabled';
export const linkStatus = (i: NetInterface): LinkStatus => (!i.adminUp ? 'Disabled' : i.state === 'up' || (i.carrier && i.state === 'unknown') ? 'Connected' : 'Disconnected');

/** Interfaces worth listing: not container/VM plumbing (veth pairs, taps, IFB). */
export const listed = (i: NetInterface) => !/^(veth|vnet\d|tap|fwbr|fwpr|fwln|ifb\d)/.test(i.name) && i.kind !== 'loopback';

/** "(DHCP)", "(Static)", "(Docker)" under the address. */
export function addrSource(i: NetInterface): string {
  if (i.managedBy) return i.managedBy === 'Docker' ? 'Internal' : i.managedBy;
  const a = i.ipv4[0];
  return a ? (a.dynamic ? 'DHCP' : 'Static') : '';
}
