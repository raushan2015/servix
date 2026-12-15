// Author: RAUSHAN KUMAR CHAUDHARY
import { createCipheriv, randomBytes } from 'node:crypto';
import { bad } from '../../http.js';
import { defaultHostOps, type AutomationHostOps } from './fs-ops.js';
import { assertNoSymlinkEscape, assertWithinBase, ensureAutomationLayout, secretsDirPath } from './store.js';

const SECRET_ID_RE = /^[a-zA-Z0-9_-]{4,64}$/;

export function assertSafeSecretId(id: string): string {
  if (!SECRET_ID_RE.test(id)) throw bad('INVALID_INPUT', 'Invalid secret identifier');
  return id;
}

async function resolveOrCreateMasterKey(ops: AutomationHostOps): Promise<Buffer> {
  await ensureAutomationLayout(ops);
  const envKeyPath = process.env.SERVIX_AUTOMATION_KEY;
  const preferredPath = envKeyPath || (ops.baseDir === '/var/lib/servix/automations' ? '/etc/servix/automation.key' : `${secretsDirPath(ops)}/.master.key`);
  const fallbackPath = `${secretsDirPath(ops)}/.master.key`;

  const existingPreferred = await ops.read(preferredPath);
  if (existingPreferred?.trim()) {
    const buf = Buffer.from(existingPreferred.trim(), 'hex');
    if (buf.length === 32) return buf;
  }
  const existingFallback = await ops.read(fallbackPath);
  if (existingFallback?.trim()) {
    const buf = Buffer.from(existingFallback.trim(), 'hex');
    if (buf.length === 32) return buf;
  }

  const key = randomBytes(32);
  const hex = `${key.toString('hex')}\n`;
  try {
    await ops.write(preferredPath, hex, '600');
  } catch {
    await ops.write(fallbackPath, hex, '600');
  }
  return key;
}

export function sealHostSecretValue(value: string, key: Buffer): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v1.${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

/**
 * Seals a secret value into root-only `0600` host storage so scheduled scripts
 * triggered by host cron can resolve bound secrets even when the API/DB is offline.
 * The host-agent intentionally provides NO read endpoint returning plaintext values.
 */
export async function setHostSecret(
  secretId: string,
  value: string,
  ops: AutomationHostOps = defaultHostOps,
): Promise<{ ok: true }> {
  const safeId = assertSafeSecretId(secretId);
  if (typeof value !== 'string' || !value.length || value.length > 32_768) {
    throw bad('INVALID_INPUT', 'Secret value must be between 1 and 32768 characters');
  }
  const key = await resolveOrCreateMasterKey(ops);
  const target = assertWithinBase(ops.baseDir, `secrets/${safeId}.enc`);
  await assertNoSymlinkEscape(target, ops);
  const sealed = sealHostSecretValue(value, key);
  await ops.write(target, `${sealed}\n`, '600');
  return { ok: true };
}

export async function deleteHostSecret(
  secretId: string,
  ops: AutomationHostOps = defaultHostOps,
): Promise<{ ok: true }> {
  const safeId = assertSafeSecretId(secretId);
  const target = assertWithinBase(ops.baseDir, `secrets/${safeId}.enc`);
  await ops.cmd(['rm', '-f', '--', target]);
  return { ok: true };
}
