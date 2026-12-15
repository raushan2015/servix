// Author: RAUSHAN KUMAR CHAUDHARY
import type { InterfaceConfig, NetBackend, NetInterface } from '@servix/types';

/** The settings a driver reads and writes (IPv6 "disabled" is a sysctl, handled outside the drivers). */
export type IfaceSettings = Pick<InterfaceConfig, 'ipv4' | 'ipv6' | 'dns' | 'mtu' | 'routes'>;

export interface NewVlan {
  name: string;
  parent: string;
  id: number;
  settings: IfaceSettings;
}

export const BOND_MODES = ['active-backup', '802.3ad', 'balance-rr', 'balance-xor', 'balance-alb', 'balance-tlb', 'broadcast'] as const;
export type BondMode = (typeof BOND_MODES)[number];

/** A bridge or bond to build from ports that are there. The ports give up their own addresses. */
export interface NewGroup {
  kind: 'bridge' | 'bond';
  name: string;
  ports: string[];
  /** Bridge: spanning tree on (only of use when the bridge can form a loop with another switch). */
  stp: boolean;
  /** Bond: how the ports share the traffic. */
  mode: BondMode;
  settings: IfaceSettings;
}

/**
 * A change, planned before anything is written: the files it touches (saved
 * first so the change can be rolled back), `run` to write them, the shell
 * command that makes the system use them, and extra commands the rollback
 * needs after the files are put back (e.g. deleting a new NetworkManager
 * connection).
 */
export interface ChangePlan {
  files: string[];
  run: () => Promise<void>;
  apply: string;
  revert?: string;
}

export interface NetDriver {
  name: NetBackend;
  /** Saved settings for the interface, or null when this tool doesn't configure it. */
  read(iface: NetInterface): Promise<(IfaceSettings & { source: string }) | null>;
  /** Save settings (creating the interface's configuration when there is none). */
  write(iface: NetInterface, s: IfaceSettings): Promise<ChangePlan>;
  addVlan?(v: NewVlan): Promise<ChangePlan>;
  /** Build a bridge or bond; its ports' own address settings are taken away (and come back on rollback). */
  addGroup?(g: NewGroup): Promise<ChangePlan>;
  /** Remove a VLAN / bridge this tool defines. */
  remove?(iface: NetInterface): Promise<ChangePlan>;
}

const MASK_BITS = (m: string) => m.split('.').reduce((n, o) => n + (Number(o) >>> 0).toString(2).split('').filter((b) => b === '1').length, 0);
export const maskToPrefix = (m: string) => (/^\d+$/.test(m) ? Number(m) : MASK_BITS(m));
export const prefixToMask = (p: number) => (p <= 0 ? '0.0.0.0' : [0, 8, 16, 24].map((s) => ((0xffffffff << (32 - p)) >>> (24 - s)) & 255).join('.'));
export const isV6 = (cidr: string) => cidr.includes(':');
export const splitCidr = (cidr: string) => {
  const [a, p] = cidr.split('/');
  return { address: a!, prefix: Number(p ?? (isV6(cidr) ? 64 : 24)) };
};
/** Shell commands one after the other, whatever each returns; empty ones are left out. */
export const seq = (...cmds: (string | string[])[]) => cmds.flat().filter((c) => c.trim()).join('; ');
/** Shell-quote one argument. */
export const sq = (s: string) => `'${s.replace(/'/g, `'\\''`)}'`;
