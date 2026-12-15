// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import type { HermesWhatsAppOnboardingStatus } from '@servix/types';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** GET /ai-agents/hermes/messaging/whatsapp/onboarding/:pairingId — live QR pairing status for WhatsApp. */
@Injectable()
export class GetWhatsAppOnboardingQuery {
  constructor(private readonly agent: HostAgentClient) {}

  run(pairingId: string): Promise<HermesWhatsAppOnboardingStatus> {
    return this.agent.get<HermesWhatsAppOnboardingStatus>(
      `/v1/runtime/hermes/messaging/whatsapp/status?${new URLSearchParams({ pairingId })}`,
      15_000,
    );
  }
}
