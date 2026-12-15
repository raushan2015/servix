// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';

/** Stop an answer that is being written. */
export function useStopChatReply(chatId: string) {
  return useScopedMutation<string, void>(
    (serverId, messageId) =>
      serverAwareApi<void>(serverId, `/chats/${chatId}/messages/${messageId}/stop`, {
        method: 'POST',
        targetResource: chatId,
        remoteActionLabel: 'Stop AI chat reply',
      }),
    (qc, serverId) => qc.invalidateQueries({ queryKey: qk.scoped(serverId, qk.chat(chatId)) }),
  );
}
