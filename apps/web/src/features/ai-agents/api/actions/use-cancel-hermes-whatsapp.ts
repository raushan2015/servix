// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';

/** Cancel an active WhatsApp Web QR pairing session. */
export function useCancelHermesWhatsApp() {
  return useScopedMutation<string, { ok: boolean }>(
    (serverId, pairingId) =>
      serverAwareApi<{ ok: boolean }>(serverId, `/ai-agents/hermes/messaging/whatsapp/onboarding/${encodeURIComponent(pairingId)}`, {
        method: 'DELETE',
        targetResource: pairingId,
        remoteActionLabel: 'Cancel Hermes WhatsApp onboarding',
      }),
    () => undefined,
  );
}
