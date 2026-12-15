// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { RuntimeTask } from '@servix/types';
import { currentOrgId } from '../../../core/context/request-context.js';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';
import { AgentTools } from '../shared/agent-tools.js';

/** GET /ai-agents/tasks/:id — an install or an update under way: its steps and the end of its output. */
@Injectable()
export class GetInstallTaskQuery {
  constructor(
    private readonly agent: HostAgentClient,
    private readonly tools: AgentTools,
  ) {}

  async run(id: string): Promise<RuntimeTask> {
    const task = await this.agent.get<RuntimeTask>(`/v1/runtime/task?${new URLSearchParams({ id, orgId: currentOrgId() })}`);
    // What it installed is asked again the next time the list is read.
    if (task.state !== 'running') this.tools.forget();
    return task;
  }
}
