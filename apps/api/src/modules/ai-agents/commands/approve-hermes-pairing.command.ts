// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { HermesMessagingActionResult } from '@servix/types';
import type { ApproveHermesPairingInput } from '@servix/validation';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /ai-agents/hermes/messaging/pairing/approve — approve a DM pairing request for a user. */
@Injectable()
export class ApproveHermesPairingCommand {
  constructor(private readonly actions: HostActions) {}

  execute(input: ApproveHermesPairingInput): Promise<HermesMessagingActionResult> {
    return this.actions.run<HermesMessagingActionResult>(
      'ai_agent.hermes_pairing_approved',
      input.platform,
      `Approved Hermes DM pairing on ${input.platform}`,
      '/v1/runtime/hermes/messaging/pairing/approve',
      input,
      45_000,
    );
  }
}
