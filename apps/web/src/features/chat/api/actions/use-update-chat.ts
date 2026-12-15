// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ChatListItem } from '@servix/types';
import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServerQueries } from '@/lib/use-server-api';

/** Rename a conversation, or choose which AI agent and model answer from now on (null: the first one signed in). */
export function useUpdateChat(chatId: string) {
  return useScopedMutation<{ title?: string; model?: { tool: string; model: string } | null }, ChatListItem>(
    (serverId, v) =>
      serverAwareApi<ChatListItem>(serverId, `/chats/${chatId}`, {
        method: 'PATCH',
        body: JSON.stringify(v),
        targetResource: chatId,
        remoteActionLabel: 'Update AI chat conversation',
      }),
    (qc, serverId) =>
      Promise.all([
        qc.invalidateQueries({ queryKey: qk.scoped(serverId, qk.chat(chatId)) }),
        invalidateServerQueries(qc, serverId, [['chats', 'list']]),
      ]),
  );
}
