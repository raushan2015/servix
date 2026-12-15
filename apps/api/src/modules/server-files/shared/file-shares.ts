// Author: RAUSHAN KUMAR CHAUDHARY
import { createHash, randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import type { FileShareLink } from '@servix/types';
import { Redis } from 'ioredis';
import { REDIS } from '../../../core/redis/redis.module.js';

const PREFIX = 'fileshare:';
/** What a link is named by wherever it is listed or taken back: never the token itself, which is the link. */
const idOf = (token: string) => createHash('sha256').update(token).digest('hex').slice(0, 16);

interface Stored {
  path: string;
  by: string;
  at: string;
}

/** A link written before links said who made them holds the path alone. */
function read(value: string): Stored {
  try {
    const v = JSON.parse(value) as Partial<Stored>;
    if (v && typeof v.path === 'string') return { path: v.path, by: typeof v.by === 'string' ? v.by : '', at: typeof v.at === 'string' ? v.at : '' };
  } catch {
    /* the path alone */
  }
  return { path: value, by: '', at: '' };
}

/**
 * The download links of My Server › Files: each is a key in Redis that ends by itself when the link's time is up.
 * They can be listed and taken back before that.
 */
@Injectable()
export class FileShares {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}

  /** A new link; the token is what the link carries. `hours` <= 0 or null = no expiry. */
  async add(path: string, hours: number | null, by: string): Promise<{ token: string; expiresAt: string | null }> {
    const token = randomBytes(24).toString('base64url');
    const stored: Stored = { path, by, at: new Date().toISOString() };
    if (hours && hours > 0) {
      await this.redis.set(PREFIX + token, JSON.stringify(stored), 'EX', hours * 3600);
      return { token, expiresAt: new Date(Date.now() + hours * 3_600_000).toISOString() };
    }
    await this.redis.set(PREFIX + token, JSON.stringify(stored));
    return { token, expiresAt: null };
  }

  /** The file behind a link; null when the link ended or was taken back. */
  async pathOf(token: string): Promise<string | null> {
    const value = await this.redis.get(PREFIX + token);
    return value ? read(value).path : null;
  }

  private async tokens(): Promise<string[]> {
    const found: string[] = [];
    let cursor = '0';
    do {
      const [next, keys] = await this.redis.scan(cursor, 'MATCH', `${PREFIX}*`, 'COUNT', 200);
      cursor = next;
      found.push(...keys.map((k) => k.slice(PREFIX.length)));
    } while (cursor !== '0');
    return found;
  }

  /** Every link that still works, the one that ends first on top (non-expiring links after). */
  async list(): Promise<FileShareLink[]> {
    const out: FileShareLink[] = [];
    for (const token of await this.tokens()) {
      const [value, ttl] = await Promise.all([this.redis.get(PREFIX + token), this.redis.pttl(PREFIX + token)]);
      if (!value || ttl === -2 || ttl === 0) continue;
      const s = read(value);
      out.push({ id: idOf(token), path: s.path, createdBy: s.by || null, createdAt: s.at || null, expiresAt: ttl > 0 ? new Date(Date.now() + ttl).toISOString() : null });
    }
    return out.sort((a, b) => {
      if (a.expiresAt && b.expiresAt) return a.expiresAt.localeCompare(b.expiresAt);
      if (a.expiresAt) return -1;
      if (b.expiresAt) return 1;
      return a.path.localeCompare(b.path);
    });
  }

  /** Takes a link back; the path it led to, or null when there was no such link. */
  async revoke(id: string): Promise<string | null> {
    for (const token of await this.tokens()) {
      if (idOf(token) !== id) continue;
      const value = await this.redis.get(PREFIX + token);
      await this.redis.del(PREFIX + token);
      return value ? read(value).path : null;
    }
    return null;
  }
}
