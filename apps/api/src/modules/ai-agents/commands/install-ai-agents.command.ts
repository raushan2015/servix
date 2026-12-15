// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { RuntimeTask } from '@servix/types';
import type { InstallAiAgentsInput } from '@servix/validation';
import { currentActor, currentOrgId } from '../../../core/context/request-context.js';
import { DomainEventBus } from '../../../core/events/domain-event-bus.js';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/**
 * POST /ai-agents/install — put AI agents on this server, or bring them to their newest release: what the
 * server lacks first (with its own package manager), Node.js where one needs it, then each agent the way its
 * maker installs it. A background task with a live log.
 */
@Injectable()
export class InstallAiAgentsCommand {
  constructor(
    private readonly agent: HostAgentClient,
    private readonly bus: DomainEventBus,
  ) {}

  async execute(input: InstallAiAgentsInput): Promise<RuntimeTask> {
    const orgId = currentOrgId();
    const task = await this.agent.post<RuntimeTask>('/v1/runtime/install', { orgId, tools: input.tools, update: input.update }, 90_000);
    this.bus.emit('ai_agent.install_started', { orgId, actor: currentActor(), tools: input.tools, update: input.update });
    return task;
  }
}
