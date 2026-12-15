// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';

/** My yes or no to a command an answer waits with (`stepId` "all": every one of that answer). */
export function useDecideChatStep(chatId: string) {
  return useScopedMutation<{ messageId: string; stepId: string; allow: boolean }, unknown>(
    (serverId, v) =>
      serverAwareApi<unknown>(serverId, `/chats/${chatId}/messages/${v.messageId}/steps/${v.stepId}`, {
        method: 'POST',
        body: JSON.stringify({ allow: v.allow }),
        targetResource: `${chatId}:${v.stepId}`,
        remoteActionLabel: v.allow ? 'Approve AI chat command' : 'Deny AI chat command',
      }),
    (qc, serverId) => qc.invalidateQueries({ queryKey: qk.scoped(serverId, qk.chat(chatId)) }),
  );
}
