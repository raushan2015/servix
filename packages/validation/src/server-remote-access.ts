// Author: RAUSHAN KUMAR CHAUDHARY
import { z } from 'zod';
import { isIPv4, isIPv6 } from './server-network.js';

/** My Server › Settings › Remote Access (validated in the API, re-checked by the host agent). */
const userName = z.string().regex(/^[a-z_][a-z0-9_.-]{0,31}\$?$/i, 'Invalid user name').meta({ example: 'alice' });
const ipOrRange = z
  .string()
  .trim()
  .refine((v) => {
    const [a, p] = v.split('/');
    const fam = isIPv4(a ?? '') ? 4 : isIPv6(a ?? '') ? 6 : 0;
    return !!fam && (p === undefined || (/^\d{1,3}$/.test(p) && Number(p) <= (fam === 4 ? 32 : 128)));
  }, 'An IP address or range, e.g. 192.168.1.0/24');

export const sshServiceSchema = z.object({ action: z.enum(['start', 'stop', 'restart', 'enable', 'disable']) });
export const sshSettingsSchema = z.object({
  port: z.number().int().min(1).max(65535).optional(),
  listenAddress: z.string().trim().max(64).optional(),
  passwordAuthentication: z.boolean().optional(),
  pubkeyAuthentication: z.boolean().optional(),
  permitRootLogin: z.enum(['yes', 'no', 'prohibit-password', 'forced-commands-only']).optional(),
  permitEmptyPasswords: z.boolean().optional(),
  challengeResponse: z.boolean().optional(),
  usePam: z.boolean().optional(),
  maxAuthTries: z.number().int().min(1).max(20).optional(),
});
export const sshKeySchema = z.object({ user: userName, key: z.string().trim().min(20).max(16_384).regex(/^[^\n\r]+$/, 'One line').meta({ example: 'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIGq7wq0Lr8pX0vZ7hK2xJ9mW4cT1bN6sD3fE8yU5aQ2R alice@laptop' }), comment: z.string().max(200).optional() });
export const sshKeyRemoveSchema = z.object({ user: userName, fingerprint: z.string().regex(/^SHA256:[A-Za-z0-9+/]{43}$/, 'Invalid fingerprint').meta({ example: 'SHA256:nThbg6kXUpJWGl7E1IGOCspRomTxdCARLviKw6E5SY8' }) });
export const sshSessionSchema = z.object({ pid: z.number().int().min(2) });
export const sshUserAccessSchema = z.object({ user: userName, allow: z.boolean() });
export const sftpSettingsSchema = z.object({
  enabled: z.boolean().optional(),
  chrootDirectory: z.union([z.literal(''), z.null(), z.string().regex(/^\/[A-Za-z0-9_./%-]{1,200}$/, 'An absolute path such as /srv/sftp/%u').meta({ example: '/srv/sftp/%u' }).refine((p) => !p.split('/').includes('..') && p !== '/', 'Not / or ..')]).optional(),
  allowWrite: z.boolean().optional(),
  maxSessions: z.number().int().min(1).max(100).nullable().optional(),
});
export const sftpUserSchema = z.object({ user: userName, on: z.boolean() });
export const sshIpRuleSchema = z.object({ list: z.enum(['allowed', 'blocked']), address: ipOrRange, description: z.string().max(80).optional() });
export const sshIpRuleRemoveSchema = z.object({ list: z.enum(['allowed', 'blocked']), address: ipOrRange });
export const fail2banSchema = z.object({ enabled: z.boolean().optional(), maxRetry: z.number().int().min(1).max(100).optional(), banTime: z.number().int().min(1).max(525_600).optional(), findTime: z.number().int().min(1).max(10_080).optional() });
export const unbanSchema = z.object({ ip: z.string().trim().refine((v) => isIPv4(v) || isIPv6(v), 'An IP address') });
