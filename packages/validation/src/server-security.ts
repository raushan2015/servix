// Author: RAUSHAN KUMAR CHAUDHARY
import { z } from 'zod';
import { isIPv4, isIPv6 } from './server-network.js';

/** My Server › Settings › Security (validated in the API, re-checked by the host agent). */
const ip = z.string().trim().refine((v) => isIPv4(v) || isIPv6(v), 'An IP address');
const range = z
  .string()
  .trim()
  .refine((v) => {
    const [a, p] = v.split('/');
    return (isIPv4(a ?? '') || isIPv6(a ?? '')) && (p === undefined || /^\d{1,3}$/.test(p));
  }, 'An IP address or range');
const jail = z.string().regex(/^[A-Za-z0-9_.-]{1,64}$/, 'Invalid jail name').meta({ example: 'sshd' });

export const firewallEnabledSchema = z.object({ enabled: z.boolean(), keepPorts: z.array(z.number().int().min(1).max(65535)).max(8).optional() });
export const firewallRuleSchema = z
  .object({
    action: z.enum(['allow', 'deny', 'reject', 'limit']),
    direction: z.enum(['in', 'out']),
    protocol: z.enum(['tcp', 'udp', 'any']),
    port: z.union([z.literal(''), z.string().regex(/^\d{1,5}([:-]\d{1,5})?$/, 'A port or range like 8000:8100').meta({ example: '8000:8100' })]).optional(),
    source: z.union([z.literal(''), range]).optional(),
    description: z.string().max(60).optional(),
  })
  .refine((r) => !!r.port || !!r.source, { message: 'Give a port or a source address', path: ['port'] });
export const firewallRuleIdSchema = z.object({ id: z.string().min(1).max(512) });
export const jailToggleSchema = z.object({ jail, enabled: z.boolean() });
export const fail2banDefaultsSchema = z.object({ banTimeMin: z.number().int().min(1).max(525_600).optional(), findTimeMin: z.number().int().min(1).max(10_080).optional(), maxRetry: z.number().int().min(1).max(100).optional(), ignoreIp: z.array(range).max(50).optional() });
export const banSchema = z.object({ ip, jail: jail.optional() });
export const ipOnlySchema = z.object({ ip });
export const apparmorModeSchema = z.object({ name: z.string().min(1).max(512).regex(/^[^\n\r]+$/).meta({ example: '/usr/sbin/cupsd' }), mode: z.enum(['enforce', 'complain', 'disabled']) });
export const selinuxModeSchema = z.object({ mode: z.enum(['enforcing', 'permissive']) });
export const auditLogQuery = z.object({ category: z.enum(['auth', 'sudo', 'fail2ban', 'firewall']).default('auth') });
