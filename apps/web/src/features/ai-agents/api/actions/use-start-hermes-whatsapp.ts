// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HermesWhatsAppOnboardingStatus } from '@servix/types';
import type { StartHermesWhatsAppInput } from '@servix/validation';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';

/** Start a WhatsApp Web QR pairing session for Hermes messaging gateway. */
export function useStartHermesWhatsApp() {
  return useScopedMutation<StartHermesWhatsAppInput, HermesWhatsAppOnboardingStatus>(
    (serverId, input) =>
      serverAwareApi<HermesWhatsAppOnboardingStatus>(serverId, '/ai-agents/hermes/messaging/whatsapp/onboarding/start', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.mode || 'whatsapp',
        remoteActionLabel: 'Start Hermes WhatsApp onboarding',
      }),
    () => undefined,
  );
}
