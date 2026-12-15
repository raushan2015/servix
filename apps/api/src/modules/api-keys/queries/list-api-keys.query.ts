// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { ApiKeyItem } from '@servix/types';
import { currentContext } from '../../../core/context/request-context.js';
import { PrismaService } from '../../../core/database/prisma.service.js';
import { apiKeySelect, toApiKeyItem } from '../shared/api-key-mapper.js';

/** GET /me/api-keys — the caller's keys (metadata only), newest first. */
@Injectable()
export class ListApiKeysQuery {
  constructor(private readonly prisma: PrismaService) {}

  async run(): Promise<ApiKeyItem[]> {
    const rows = await this.prisma.apiKey.findMany({ where: { userId: currentContext().userId }, orderBy: { createdAt: 'desc' }, select: apiKeySelect });
    return rows.map(toApiKeyItem);
  }
}
