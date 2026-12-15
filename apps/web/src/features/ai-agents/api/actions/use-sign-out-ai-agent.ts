// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { AiAgentsOverview } from '@servix/types';
import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';

/** Sign an AI agent out of its maker's account. */
export function useSignOutAiAgent() {
  return useScopedMutation<string, void>(
    (serverId, tool) =>
      serverAwareApi<void>(serverId, `/ai-agents/${tool}/sign-out`, {
        method: 'POST',
        targetResource: tool,
        remoteActionLabel: `Sign out AI agent ${tool}`,
      }),
    (qc, serverId, _data, tool) => {
      qc.setQueryData<AiAgentsOverview>(qk.scoped(serverId, qk.aiAgents), (prev) =>
        prev
          ? {
              ...prev,
              tools: prev.tools.map((t) =>
                t.key === tool ? { ...t, signedIn: false, account: null, limits: [] } : t,
              ),
            }
          : prev,
      );
      return Promise.all([
        qc.invalidateQueries({ queryKey: qk.scoped(serverId, qk.aiAgents) }),
        qc.invalidateQueries({ queryKey: qk.scoped(serverId, qk.chatModels) }),
      ]);
    },
  );
}
