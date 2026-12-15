// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HermesMessagingOverview } from '@servix/types';
import type { ApplyHermesWhatsAppInput } from '@servix/validation';
import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';

/** Save linked WhatsApp Web settings and optionally start/restart the Hermes gateway. */
export function useApplyHermesWhatsApp() {
  return useScopedMutation<ApplyHermesWhatsAppInput & { pairingId: string }, HermesMessagingOverview>(
    (serverId, { pairingId, ...body }) =>
      serverAwareApi<HermesMessagingOverview>(serverId, `/ai-agents/hermes/messaging/whatsapp/onboarding/${encodeURIComponent(pairingId)}/apply`, {
        method: 'POST',
        body: JSON.stringify(body),
        targetResource: pairingId,
        remoteActionLabel: 'Apply Hermes WhatsApp pairing',
      }),
    (qc, serverId, next) => {
      qc.setQueryData(qk.scoped(serverId, qk.aiAgentHermesMessaging), next);
      return qc.invalidateQueries({ queryKey: qk.scoped(serverId, qk.aiAgentHermes) });
    },
  );
}
