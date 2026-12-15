// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { ChatCommandPolicy } from '@servix/types';
import { currentOrgId } from '../../../core/context/request-context.js';
import { ChatPolicy } from '../shared/chat-policy.js';

/** GET /chats/policy — how much the assistant may do on the server without asking first. */
@Injectable()
export class GetChatPolicyQuery {
  constructor(private readonly policy: ChatPolicy) {}

  async run(): Promise<{ policy: ChatCommandPolicy }> {
    return { policy: await this.policy.get(currentOrgId()) };
  }
}
