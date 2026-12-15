// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { RuntimeTask } from '@servix/types';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';

/** Install AI agents on this server, or bring them to their newest release. */
export function useInstallAiAgents() {
  return useScopedMutation<{ tools: string[]; update: boolean }, RuntimeTask>(
    (serverId, v) =>
      serverAwareApi<RuntimeTask>(serverId, '/ai-agents/install', {
        method: 'POST',
        body: JSON.stringify(v),
        targetResource: v.tools.join(', '),
        remoteActionLabel: v.update ? 'Update AI agents' : 'Install AI agents',
      }),
    () => undefined,
  );
}
