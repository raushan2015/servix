// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ChatDetail } from '@servix/types';
import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServerQueries } from '@/lib/use-server-api';

/** A new, empty conversation. */
export function useCreateChat() {
  return useScopedMutation<void, ChatDetail>(
    (serverId) =>
      serverAwareApi<ChatDetail>(serverId, '/chats', {
        method: 'POST',
        targetResource: 'chats',
        remoteActionLabel: 'Start AI chat conversation',
      }),
    (qc, serverId, chat) => {
      qc.setQueryData(qk.scoped(serverId, qk.chat(chat.id)), chat);
      return invalidateServerQueries(qc, serverId, [['chats', 'list']]);
    },
  );
}
