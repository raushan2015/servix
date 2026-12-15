// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { cliTool } from '@servix/ai';
import { currentActor, currentOrgId } from '../../../core/context/request-context.js';
import { problem } from '../../../core/errors/problem.js';
import { DomainEventBus } from '../../../core/events/domain-event-bus.js';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';
import { AgentTools } from '../shared/agent-tools.js';

/** POST /ai-agents/:tool/sign-out — sign an AI agent out of its maker's account, with the agent's own command. */
@Injectable()
export class SignOutAiAgentCommand {
  constructor(
    private readonly agent: HostAgentClient,
    private readonly tools: AgentTools,
    private readonly bus: DomainEventBus,
  ) {}

  async execute(key: string): Promise<void> {
    const tool = cliTool(key)!;
    const r = await this.agent.post<{ ok: boolean; output: string }>('/v1/runtime/logout', { tool: tool.key }, 60_000);
    this.tools.forget();
    if (!r.ok) throw problem(409, 'NOT_SIGNED_OUT', r.output.split('\n').at(-1) || `${tool.name} could not be signed out`);
    this.bus.emit('ai_agent.signed_out', { orgId: currentOrgId(), actor: currentActor(), tool: tool.key, name: tool.name });
  }
}
