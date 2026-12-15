// Author: RAUSHAN KUMAR CHAUDHARY
import { z } from 'zod';

/** Browser-safe IP checks (no node:net here: the web app uses these schemas too). */
export const isIPv4 = (v: string) => /^(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)(\.(25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)){3}$/.test(v);
export function isIPv6(v: string): boolean {
  if (!/^[0-9a-fA-F:.]+$/.test(v) || (v.match(/::/g) ?? []).length > 1) return false;
  let parts = v.split(':');
  const last = parts[parts.length - 1]!;
  let groups = 8;
  if (last.includes('.')) {
    if (!isIPv4(last)) return false;
    parts = parts.slice(0, -1);
    groups = 6;
  }
  if (v.includes('::')) return parts.filter((p) => p !== '').every((p) => /^[0-9a-fA-F]{1,4}$/.test(p)) && parts.filter((p) => p !== '').length < groups;
  return parts.length === groups && parts.every((p) => /^[0-9a-fA-F]{1,4}$/.test(p));
}
const isIP = (v: string) => (isIPv4(v) ? 4 : isIPv6(v) ? 6 : 0);

/** My Server › Settings › Network (validated in the API, re-checked by the host agent). */
export const ifName = z.string().regex(/^[A-Za-z0-9_][A-Za-z0-9_.-]{0,14}$/, 'Invalid interface name').meta({ example: 'eth0' });

const cidr = (family: 4 | 6) =>
  z
    .string()
    .trim()
    .refine((v) => {
      const [a, p] = v.split('/');
      const n = Number(p);
      return isIP(a ?? '') === family && /^\d{1,3}$/.test(p ?? '') && n >= 1 && n <= (family === 4 ? 32 : 128);
    }, family === 4 ? 'An IPv4 address with a prefix, e.g. 192.168.1.10/24' : 'An IPv6 address with a prefix, e.g. 2001:db8::10/64');
const ipv4 = z.string().trim().refine((v) => isIPv4(v), 'An IPv4 address');
const ip = z.string().trim().refine((v) => isIP(v.replace(/%[A-Za-z0-9_.-]+$/, '')) !== 0, 'An IP address');

export const staticRouteSchema = z.object({ to: cidr(4), via: ipv4, metric: z.number().int().min(0).max(65535).nullable() });

const settings = {
  ipv4: z.object({ method: z.enum(['dhcp', 'static', 'disabled']), addresses: z.array(cidr(4)).max(8), gateway: ipv4.nullable() }),
  ipv6: z.object({ method: z.enum(['auto', 'dhcp', 'static', 'disabled']), addresses: z.array(cidr(6)).max(8) }),
  dns: z.array(ip).max(8),
  mtu: z.number().int().min(576).max(9216).nullable(),
  routes: z.array(staticRouteSchema).max(32),
};

export const interfaceConfigSchema = z
  .object({ name: ifName, ...settings })
  .refine((s) => s.ipv4.method !== 'static' || s.ipv4.addresses.length > 0, { message: 'A static IPv4 setup needs an address', path: ['ipv4', 'addresses'] })
  .refine((s) => s.ipv6.method !== 'static' || s.ipv6.addresses.length > 0, { message: 'A static IPv6 setup needs an address', path: ['ipv6', 'addresses'] });

export const linkStateSchema = z.object({ name: ifName, up: z.boolean() });
export const interfaceNameSchema = z.object({ name: ifName });
export const addVlanSchema = z.object({ parent: ifName, vlanId: z.number().int().min(1).max(4094), ...settings });
export const BOND_MODES = ['active-backup', '802.3ad', 'balance-rr', 'balance-xor', 'balance-alb', 'balance-tlb', 'broadcast'] as const;
/** A bridge or bond built from ports that are there; the ports' own addresses move to it. */
export const addGroupSchema = z.object({
  kind: z.enum(['bridge', 'bond']),
  name: ifName.regex(/^[A-Za-z]/, 'The name starts with a letter').meta({ example: 'br0' }),
  ports: z.array(ifName).max(16),
  stp: z.boolean().optional(),
  mode: z.enum(BOND_MODES).optional(),
  ...settings,
});

const destination = z.string().trim().refine((v) => v === 'default' || isIP(v) !== 0 || /^[0-9a-fA-F.:]+\/\d{1,3}$/.test(v), 'A network (10.0.0.0/8) or "default"');
export const addRouteSchema = z.object({ dev: ifName, destination, gateway: ip.nullable(), metric: z.number().int().min(0).max(4294967295).nullable(), persist: z.boolean() });
export const deleteRouteSchema = z.object({ dev: ifName, destination, gateway: ip.nullable(), metric: z.number().int().min(0).max(4294967295).nullable(), protocol: z.string().max(32).nullable() });

const domain = z.string().trim().regex(/^(?=.{1,253}$)([A-Za-z0-9_]([A-Za-z0-9_-]{0,61}[A-Za-z0-9])?\.)*[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?\.?$/, 'A domain name, e.g. home.lan').meta({ example: 'home.lan' });
export const dnsSettingsSchema = z.object({ servers: z.array(ip).max(8), searchDomains: z.array(domain).max(6), options: z.array(z.string().regex(/^[a-z][a-z0-9-]*(:\d{1,3})?$/, 'e.g. ndots:2, edns0, rotate').meta({ example: 'edns0' })).max(10) });

export const netChangeIdSchema = z.object({ id: z.string().regex(/^[0-9a-f]{8}$/).meta({ example: '3f9a1c7e' }) });

const host = z.string().trim().regex(/^(?=.{1,253}$)[A-Za-z0-9]([A-Za-z0-9-]{0,62})(\.[A-Za-z0-9]([A-Za-z0-9-]{0,62}))*\.?$|^[0-9a-fA-F:.]+$/, 'A host name or IP address').meta({ example: 'example.com' });
export const netDiagSchema = z.discriminatedUnion('tool', [
  z.object({ tool: z.literal('ping'), target: host }),
  z.object({ tool: z.literal('traceroute'), target: host }),
  z.object({ tool: z.literal('dns'), target: host }),
  z.object({ tool: z.literal('port'), target: host, port: z.number().int().min(1).max(65535) }),
  z.object({ tool: z.literal('interface'), target: ifName }),
  z.object({ tool: z.literal('speed') }),
]);
