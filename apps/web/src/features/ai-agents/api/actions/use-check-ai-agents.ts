// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { AiAgentsOverview } from '@servix/types';
import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';

/** Ask the server and the makers again: versions, newer releases, who is signed in. */
export function useCheckAiAgents() {
  return useScopedMutation<void, AiAgentsOverview>(
    (serverId) => serverAwareApi<AiAgentsOverview>(serverId, '/ai-agents?fresh=true'),
    (qc, serverId, data) => {
      qc.setQueryData(qk.scoped(serverId, qk.aiAgents), data);
      return qc.invalidateQueries({ queryKey: qk.scoped(serverId, qk.chatModels) });
    },
  );
}
