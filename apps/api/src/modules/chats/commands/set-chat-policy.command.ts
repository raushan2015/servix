// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { ChatCommandPolicy } from '@servix/types';
import { currentActor, currentOrgId } from '../../../core/context/request-context.js';
import { DomainEventBus } from '../../../core/events/domain-event-bus.js';
import { ChatPolicy } from '../shared/chat-policy.js';

/** PUT /chats/policy — how much the assistant may do on the server without asking first. */
@Injectable()
export class SetChatPolicyCommand {
  constructor(
    private readonly policy: ChatPolicy,
    private readonly bus: DomainEventBus,
  ) {}

  async execute(policy: ChatCommandPolicy): Promise<{ policy: ChatCommandPolicy }> {
    const orgId = currentOrgId();
    await this.policy.set(orgId, policy);
    this.bus.emit('chat.policy_changed', { orgId, actor: currentActor(), policy });
    return { policy };
  }
}
