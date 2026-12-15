// Author: RAUSHAN KUMAR CHAUDHARY
import { Injectable } from '@nestjs/common';
import { HostAgentClient } from '../../../core/host-agent/host-agent.client.js';

/** DELETE /ai-agents/hermes/messaging/whatsapp/onboarding/:pairingId — cancel active WhatsApp QR pairing. */
@Injectable()
export class CancelWhatsAppOnboardingCommand {
  constructor(private readonly agent: HostAgentClient) {}

  execute(pairingId: string): Promise<{ ok: boolean }> {
    return this.agent.post<{ ok: boolean }>('/v1/runtime/hermes/messaging/whatsapp/cancel', { pairingId }, 15_000);
  }
}
