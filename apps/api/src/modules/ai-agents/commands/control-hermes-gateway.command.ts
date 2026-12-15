// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { HermesMessagingOverview } from '@servix/types';
import type { ControlHermesGatewayInput } from '@servix/validation';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /ai-agents/hermes/messaging/gateway — start, stop, or restart the Hermes messaging gateway service. */
@Injectable()
export class ControlHermesGatewayCommand {
  constructor(private readonly actions: HostActions) {}

  execute(input: ControlHermesGatewayInput): Promise<HermesMessagingOverview> {
    return this.actions.run<HermesMessagingOverview>(
      'ai_agent.hermes_gateway_controlled',
      'hermes-gateway',
      `Hermes messaging gateway ${input.action}`,
      '/v1/runtime/hermes/messaging/gateway',
      input,
      60_000,
    );
  }
}
