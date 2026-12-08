'use client';

import type { HermesMessagingOverview } from '@servix/types';
import type { ApplyHermesWhatsAppInput } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

/** Save linked WhatsApp Web settings and optionally start/restart the Hermes gateway. */
export function useApplyHermesWhatsApp() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ pairingId, ...body }: ApplyHermesWhatsAppInput & { pairingId: string }) =>
      api<HermesMessagingOverview>(`/ai-agents/hermes/messaging/whatsapp/onboarding/${encodeURIComponent(pairingId)}/apply`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    onSuccess: (next) => {
      qc.setQueryData(qk.aiAgentHermesMessaging, next);
      void qc.invalidateQueries({ queryKey: qk.aiAgentHermes });
    },
  });
}
