// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { HermesMessagingActionResult } from '@servix/types';
import type { RevokeHermesPairingInput } from '@servix/validation';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /ai-agents/hermes/messaging/pairing/revoke — revoke DM access for a paired user. */
@Injectable()
export class RevokeHermesPairingCommand {
  constructor(private readonly actions: HostActions) {}

  execute(input: RevokeHermesPairingInput): Promise<HermesMessagingActionResult> {
    return this.actions.run<HermesMessagingActionResult>(
      'ai_agent.hermes_pairing_revoked',
      input.platform,
      `Revoked Hermes DM pairing for ${input.userId} on ${input.platform}`,
      '/v1/runtime/hermes/messaging/pairing/revoke',
      input,
      45_000,
    );
  }
}
