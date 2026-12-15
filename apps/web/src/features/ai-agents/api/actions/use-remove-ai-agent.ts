// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { AiAgentsOverview } from '@servix/types';
import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';

/** Take an AI agent off this server. Its settings and its sign-in stay. */
export function useRemoveAiAgent() {
  return useScopedMutation<string, void>(
    (serverId, tool) =>
      serverAwareApi<void>(serverId, `/ai-agents/${tool}`, {
        method: 'DELETE',
        targetResource: tool,
        remoteActionLabel: `Remove AI agent ${tool}`,
      }),
    (qc, serverId, _data, tool) => {
      qc.setQueryData<AiAgentsOverview>(qk.scoped(serverId, qk.aiAgents), (prev) =>
        prev
          ? {
              ...prev,
              tools: prev.tools.map((t) =>
                t.key === tool
                  ? { ...t, installed: false, broken: false, version: null, updateAvailable: false, signedIn: null, account: null, limits: [] }
                  : t,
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
