// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ChatCommandPolicy } from '@servix/types';
import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';

/** How much the assistant may do on the server without asking first. */
export function useSetChatPolicy() {
  return useScopedMutation<ChatCommandPolicy, { policy: ChatCommandPolicy }>(
    (serverId, policy) =>
      serverAwareApi<{ policy: ChatCommandPolicy }>(serverId, '/chats/policy', {
        method: 'PUT',
        body: JSON.stringify({ policy }),
        targetResource: 'chat-policy',
        remoteActionLabel: 'Update AI chat policy',
      }),
    (qc, serverId, data) => {
      qc.setQueryData(qk.scoped(serverId, qk.chatPolicy), data);
    },
  );
}
