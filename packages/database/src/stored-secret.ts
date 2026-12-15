// Author: RAUSHAN KUMAR CHAUDHARY
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';

/**
 * Secrets kept in the database (integration keys, the mail server's password, sign-in providers' client
 * secrets): AES-256-GCM with a key derived (HKDF-SHA256) from the install's BETTER_AUTH_SECRET, so no extra
 * secret has to be managed. Format: v1.<iv>.<tag>.<data> (base64url). The API seals and opens them; the
 * worker opens the mail password.
 */
export function storedSecretKey(authSecret: string): Buffer {
  // The salt keeps the product's first name: secrets already stored were sealed with it.
  return Buffer.from(hkdfSync('sha256', authSecret, 'techshan-ai-office', 'integration-credentials:v1', 32));
}

export function sealSecret(key: Buffer, plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return ['v1', iv, cipher.getAuthTag(), data].map((p) => (typeof p === 'string' ? p : p.toString('base64url'))).join('.');
}

export function openSecret(key: Buffer, sealed: string): string {
  const [v, iv, tag, data] = sealed.split('.');
  if (v !== 'v1' || !iv || !tag || !data) throw new Error('Unknown credential format');
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(iv, 'base64url'));
  decipher.setAuthTag(Buffer.from(tag, 'base64url'));
  return Buffer.concat([decipher.update(Buffer.from(data, 'base64url')), decipher.final()]).toString('utf8');
}

/** What is stored under the key "email" of server_setting. */
export interface StoredEmailSettings {
  host: string;
  port: number;
  security: 'starttls' | 'tls' | 'none';
  username: string;
  /** Sealed; empty when the server asks for no sign-in. */
  password: string;
  fromName: string;
  fromAddress: string;
}
