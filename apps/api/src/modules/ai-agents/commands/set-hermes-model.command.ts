// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { HermesConfigOverview } from '@servix/types';
import type { SetHermesModelInput } from '@servix/validation';
import { HostActions } from '../../../core/host-agent/host-actions.js';
import { AgentTools } from '../shared/agent-tools.js';

/** PATCH /ai-agents/hermes/model — updates the active provider and default model for the managed Hermes runtime. */
@Injectable()
export class SetHermesModelCommand {
  constructor(
    private readonly actions: HostActions,
    private readonly tools: AgentTools,
  ) {}

  async execute(input: SetHermesModelInput): Promise<HermesConfigOverview> {
    const res = await this.actions.run<HermesConfigOverview>(
      'ai_agent.hermes_model_updated',
      'hermes',
      `Set Hermes default model to ${input.provider}:${input.defaultModel}`,
      '/v1/runtime/hermes/model',
      input,
      60_000,
    );
    this.tools.forget();
    return res;
  }
}
