// Author: RAUSHAN KUMAR CHAUDHARY
import { Inject, Injectable } from '@nestjs/common';
import type { ChatCommandPolicy } from '@servix/types';
import { PrismaService } from '../../../core/database/prisma.service.js';

const KEY = 'chat.policy';
const POLICIES: ChatCommandPolicy[] = ['ask_changes', 'never_ask'];
/** What a new server starts with: the assistant looks freely and asks before every change. Sandbox Mode (never_ask) is the owner's to switch on. */
export const DEFAULT_POLICY: ChatCommandPolicy = 'ask_changes';

/** How much AI Chat may do on the server without asking first: a setting of the workspace that owns the server. */
@Injectable()
export class ChatPolicy {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async get(organizationId: string): Promise<ChatCommandPolicy> {
    const row = await this.prisma.setting.findUnique({ where: { organizationId_key: { organizationId, key: KEY } } });
    return POLICIES.find((p) => p === row?.value) ?? DEFAULT_POLICY;
  }

  async set(organizationId: string, policy: ChatCommandPolicy): Promise<ChatCommandPolicy> {
    await this.prisma.setting.upsert({ where: { organizationId_key: { organizationId, key: KEY } }, create: { organizationId, key: KEY, value: policy }, update: { value: policy } });
    return policy;
  }
}
