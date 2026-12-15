// Author: RAUSHAN KUMAR CHAUDHARY
import type { ApiKeyItem } from '@servix/types';

export const apiKeySelect = { id: true, name: true, prefix: true, lastUsedAt: true, expiresAt: true, createdAt: true, scope: true } as const;

export function toApiKeyItem(k: { id: string; name: string; prefix: string; lastUsedAt: Date | null; expiresAt: Date | null; createdAt: Date; scope: string }): ApiKeyItem {
  return {
    id: k.id,
    name: k.name,
    prefix: k.prefix,
    lastUsedAt: k.lastUsedAt?.toISOString() ?? null,
    expiresAt: k.expiresAt?.toISOString() ?? null,
    createdAt: k.createdAt.toISOString(),
    scope: k.scope === 'full' ? 'full' : 'read',
  };
}
