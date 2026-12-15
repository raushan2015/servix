// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServerQueries } from '@/lib/use-server-api';

/** Take a conversation out of the list. */
export function useArchiveChat() {
  return useScopedMutation<string, void>(
    (serverId, chatId) =>
      serverAwareApi<void>(serverId, `/chats/${chatId}`, {
        method: 'DELETE',
        targetResource: chatId,
        remoteActionLabel: `Delete AI chat ${chatId}`,
      }),
    (qc, serverId) => invalidateServerQueries(qc, serverId, [['chats', 'list']]),
  );
}
