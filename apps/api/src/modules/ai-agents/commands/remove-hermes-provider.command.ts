// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { HermesConfigOverview, HermesProviderId } from '@servix/types';
import { HostActions } from '../../../core/host-agent/host-actions.js';
import { AgentTools } from '../shared/agent-tools.js';

/** DELETE /ai-agents/hermes/providers/:provider — removes stored credentials or endpoint config for a Hermes provider. */
@Injectable()
export class RemoveHermesProviderCommand {
  constructor(
    private readonly actions: HostActions,
    private readonly tools: AgentTools,
  ) {}

  async execute(provider: HermesProviderId): Promise<HermesConfigOverview> {
    const res = await this.actions.run<HermesConfigOverview>(
      'ai_agent.hermes_provider_removed',
      'hermes',
      `Removed Hermes provider ${provider}`,
      '/v1/runtime/hermes/providers/remove',
      { provider },
      60_000,
    );
    this.tools.forget();
    return res;
  }
}
