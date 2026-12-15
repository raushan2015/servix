// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { cliTool } from '@servix/ai';
import { currentActor, currentOrgId } from '../../../core/context/request-context.js';
import { problem } from '../../../core/errors/problem.js';
import { DomainEventBus } from '../../../core/events/domain-event-bus.js';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';
import { AgentTools } from '../shared/agent-tools.js';

/** DELETE /ai-agents/:tool — take an AI agent off this server. Its settings and its sign-in stay. */
@Injectable()
export class RemoveAiAgentCommand {
  constructor(
    private readonly agent: HostAgentClient,
    private readonly tools: AgentTools,
    private readonly bus: DomainEventBus,
  ) {}

  async execute(key: string): Promise<void> {
    const tool = cliTool(key)!;
    const r = await this.agent.post<{ ok: boolean; output: string }>('/v1/runtime/uninstall', { tool: tool.key }, 6 * 60_000);
    this.tools.forget();
    if (!r.ok) throw problem(409, 'NOT_REMOVED', r.output.split('\n').at(-1) || `${tool.name} could not be removed`);
    this.bus.emit('ai_agent.removed', { orgId: currentOrgId(), actor: currentActor(), tool: tool.key, name: tool.name });
  }
}
