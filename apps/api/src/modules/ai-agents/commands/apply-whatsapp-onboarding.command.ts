// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { HermesMessagingOverview } from '@servix/types';
import type { ApplyHermesWhatsAppInput } from '@servix/validation';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /ai-agents/hermes/messaging/whatsapp/onboarding/:pairingId/apply — save linked WhatsApp session and restart gateway. */
@Injectable()
export class ApplyWhatsAppOnboardingCommand {
  constructor(private readonly actions: HostActions) {}

  execute(pairingId: string, input: ApplyHermesWhatsAppInput): Promise<HermesMessagingOverview> {
    return this.actions.run<HermesMessagingOverview>(
      'ai_agent.hermes_whatsapp_pairing_applied',
      'whatsapp',
      `Saved Hermes WhatsApp setup (${input.mode})`,
      '/v1/runtime/hermes/messaging/whatsapp/apply',
      { pairingId, ...input },
      90_000,
    );
  }
}
