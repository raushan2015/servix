// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { HermesWhatsAppOnboardingStatus } from '@servix/types';
import type { StartHermesWhatsAppInput } from '@servix/validation';
import { HostActions } from '../../../core/host-agent/host-actions.js';

/** POST /ai-agents/hermes/messaging/whatsapp/onboarding/start — start QR code pairing for WhatsApp Web. */
@Injectable()
export class StartWhatsAppOnboardingCommand {
  constructor(private readonly actions: HostActions) {}

  execute(input: StartHermesWhatsAppInput): Promise<HermesWhatsAppOnboardingStatus> {
    return this.actions.run<HermesWhatsAppOnboardingStatus>(
      'ai_agent.hermes_whatsapp_pairing_started',
      'whatsapp',
      `Started Hermes WhatsApp QR pairing (${input.mode})`,
      '/v1/runtime/hermes/messaging/whatsapp/start',
      input,
      60_000,
    );
  }
}
