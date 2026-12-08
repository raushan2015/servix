'use client';

import { useMutation } from '@tanstack/react-query';
import { api } from '@/lib/api';

/** Cancel an active WhatsApp Web QR pairing session. */
export function useCancelHermesWhatsApp() {
  return useMutation({
    mutationFn: (pairingId: string) =>
      api<{ ok: boolean }>(`/ai-agents/hermes/messaging/whatsapp/onboarding/${encodeURIComponent(pairingId)}`, {
        method: 'DELETE',
      }),
  });
}
