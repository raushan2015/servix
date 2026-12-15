// Author: RAUSHAN KUMAR CHAUDHARY
import type { SshIpRule } from '@servix/types';
import { isIP } from 'node:net';
import { hostRead } from '../../host-fs.js';
import { AgentError, bad, notFound } from '../../http.js';
import { changeSshdConfig } from './apply.js';
import { readMatchBlock, writeMatchBlock } from './sshd-config.js';
import { SSHD_CONFIG } from './status.js';

/** An address or CIDR range. Pure (tested). */
export function validRange(v: string): boolean {
  const [a, p] = v.split('/');
  const fam = isIP(a ?? '');
  if (!fam) return false;
  if (p === undefined) return true;
  return /^\d{1,3}$/.test(p) && Number(p) <= (fam === 4 ? 32 : 128);
}

export async function ipRules(): Promise<{ allowed: SshIpRule[]; blocked: SshIpRule[] }> {
  const m = readMatchBlock((await hostRead(SSHD_CONFIG)) ?? '');
  return { allowed: m.allowed, blocked: m.blocked };
}

/** Add an address/range to the SSH allow list (only these may log in) or block list. */
export async function addIpRule(body: Record<string, unknown>): Promise<{ ok: true }> {
  const list = body.list === 'allowed' ? 'allowed' : body.list === 'blocked' ? 'blocked' : null;
  if (!list) throw bad('INVALID_INPUT', 'list must be "allowed" or "blocked"');
  const address = typeof body.address === 'string' ? body.address.trim() : '';
  if (!validRange(address)) throw bad('INVALID_INPUT', 'An IP address or range, e.g. 192.168.1.0/24');
  const description = typeof body.description === 'string' ? body.description.replace(/[\r\n=#]/g, ' ').trim().slice(0, 80) : '';
  await changeSshdConfig((t) => {
    const m = readMatchBlock(t);
    if (m[list].some((r) => r.address === address)) throw new AgentError(409, 'EXISTS', `${address} is already listed`);
    return writeMatchBlock(t, { ...m, [list]: [...m[list], { address, description }] });
  });
  return { ok: true };
}

export async function removeIpRule(body: Record<string, unknown>): Promise<{ ok: true }> {
  const list = body.list === 'allowed' ? 'allowed' : 'blocked';
  const address = String(body.address ?? '');
  await changeSshdConfig((t) => {
    const m = readMatchBlock(t);
    if (!m[list].some((r) => r.address === address)) throw notFound(address);
    return writeMatchBlock(t, { ...m, [list]: m[list].filter((r) => r.address !== address) });
  });
  return { ok: true };
}
