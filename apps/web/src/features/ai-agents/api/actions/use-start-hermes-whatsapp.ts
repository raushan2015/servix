'use client';

import type { HermesWhatsAppOnboardingStatus } from '@servix/types';
import type { StartHermesWhatsAppInput } from '@servix/validation';
import { useMutation } from '@tanstack/react-query';
import { api } from '@/lib/api';

/** Start a WhatsApp Web QR pairing session for Hermes messaging gateway. */
export function useStartHermesWhatsApp() {
  return useMutation({
    mutationFn: (input: StartHermesWhatsAppInput) =>
      api<HermesWhatsAppOnboardingStatus>('/ai-agents/hermes/messaging/whatsapp/onboarding/start', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
  });
}
