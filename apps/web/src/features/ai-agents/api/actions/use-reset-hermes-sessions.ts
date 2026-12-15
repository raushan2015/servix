// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ResetHermesSessionsInput } from '@servix/validation';
import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';

/** Reset persisted per-user (or workspace-wide) Hermes AI Chat sessions. */
export function useResetHermesSessions() {
  return useScopedMutation<ResetHermesSessionsInput, { cleared: number }>(
    (serverId, input) =>
      serverAwareApi<{ cleared: number }>(serverId, '/ai-agents/hermes/sessions/reset', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.scope ?? 'mine',
        remoteActionLabel: 'Reset Hermes sessions',
      }),
    (qc, serverId) => qc.invalidateQueries({ queryKey: qk.scoped(serverId, qk.aiAgentHermes) }),
  );
}
