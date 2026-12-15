// Author: RAUSHAN KUMAR CHAUDHARY
import { createHash, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { CreatedApiKey } from '@servix/types';
import type { CreateApiKeyInput } from '@servix/validation';
import { API_KEY_PREFIX } from '../../../core/auth/auth.constants.js';
import { currentActor, currentContext } from '../../../core/context/request-context.js';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { conflict } from '../../../core/errors/problem.js';
import { DomainEventBus } from '../../../core/events/domain-event-bus.js';
import { apiKeySelect, toApiKeyItem } from '../shared/api-key-mapper.js';

const MAX_KEYS = 20;

/**
 * POST /me/api-keys — returns the full `tsk_…` secret exactly once; only its
 * SHA-256 hash is stored (AuthGuard looks keys up by hash). A key ends after a year at most and only looks
 * (`read`) unless it is asked to do everything its owner may (`full`).
 */
@Injectable()
export class CreateApiKeyCommand {
  constructor(
    private readonly prisma: PrismaService,
    private readonly bus: DomainEventBus,
  ) {}

  async execute(input: CreateApiKeyInput): Promise<CreatedApiKey> {
    const { userId, organizationId } = currentContext();
    if ((await this.prisma.apiKey.count({ where: { userId } })) >= MAX_KEYS) {
      throw conflict('API_KEY_LIMIT', `You can have at most ${MAX_KEYS} API keys — revoke one first`);
    }
    const secret = `${API_KEY_PREFIX}${randomBytes(24).toString('base64url')}`;
    const key = await this.prisma.apiKey.create({
      data: {
        userId: userId!,
        name: input.name,
        prefix: secret.slice(0, 10),
        hash: createHash('sha256').update(secret).digest('hex'),
        expiresAt: new Date(Date.now() + input.expiresInDays * 86_400_000),
        scope: input.scope,
      },
      select: apiKeySelect,
    });
    this.bus.emit('api_key.created', { orgId: organizationId!, actor: currentActor(), userId: userId!, keyId: key.id, name: key.name });
    return { ...toApiKeyItem(key), secret };
  }
}
