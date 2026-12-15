// Author: RAUSHAN KUMAR CHAUDHARY
import { useMutation } from '@tanstack/react-query';
import { qk } from '@/lib/query-keys';
import { useMobileServerApi } from '@/lib/use-server-api';

export function useStopChatReply(serverId: string, chatId: string) {
  const { scopeId, api, invalidate } = useMobileServerApi(serverId);
  return useMutation({
    mutationFn: (messageId: string) =>
      api<void>(`/chats/${chatId}/messages/${messageId}/stop`, {
        method: 'POST',
        targetResource: chatId,
        remoteActionLabel: 'Stop AI chat reply',
      }),
    onSettled: () => void invalidate(qk(scopeId).chat(chatId)),
  });
}
