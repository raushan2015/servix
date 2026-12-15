// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { HermesConfigOverview } from '@servix/types';
import type { ConfigureHermesProviderInput } from '@servix/validation';
import { badRequest } from '../../../core/errors/problem.js';
import { HostActions } from '../../../core/host-agent/host-actions.js';
import { AgentTools } from '../shared/agent-tools.js';

/**
 * POST /ai-agents/hermes/providers — configures a provider API key or local endpoint inside the
 * managed Hermes runtime via Hermes's own CLI. Never logs or returns secret values.
 */
@Injectable()
export class ConfigureHermesProviderCommand {
  constructor(
    private readonly actions: HostActions,
    private readonly tools: AgentTools,
  ) {}

  async execute(input: ConfigureHermesProviderInput): Promise<HermesConfigOverview> {
    if (input.provider !== 'custom' && input.provider !== 'lmstudio' && !input.apiKey) {
      throw badRequest('API_KEY_REQUIRED', `${input.provider} requires an API key`);
    }
    if (input.provider === 'custom' && !input.baseUrl) {
      throw badRequest('BASE_URL_REQUIRED', 'A custom or local OpenAI-compatible endpoint requires a base URL');
    }
    const res = await this.actions.run<HermesConfigOverview>(
      'ai_agent.hermes_provider_configured',
      'hermes',
      `Configured Hermes provider ${input.provider}`,
      '/v1/runtime/hermes/providers',
      input,
      90_000,
    );
    this.tools.forget();
    return res;
  }
}
