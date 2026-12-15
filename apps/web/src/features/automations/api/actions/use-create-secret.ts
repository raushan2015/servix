// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { AutomationSecretMeta } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { withStepUp } from '@/lib/step-up';
import { invalidateAutomations } from '../invalidate';

export function useCreateSecret() {
  return useScopedMutation<
    { name: string; description: string; value: string; scope: 'global' | 'automation'; automationId?: string | null },
    AutomationSecretMeta
  >(
    (serverId, body) =>
      withStepUp(() =>
        serverAwareApi<AutomationSecretMeta>(serverId, '/server/automations/secrets', {
          method: 'POST',
          body: JSON.stringify(body),
          targetResource: body.name,
          remoteActionLabel: `Create automation secret ${body.name}`,
        }),
      ),
    (qc, serverId) => invalidateAutomations(qc, serverId),
  );
}
