import { useMutation, useQueryClient } from '@tanstack/react-query';
import { serverApi } from '@/lib/api';
import { qk } from '@/lib/query-keys';

export function useStopChatReply(serverId: string, chatId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (messageId: string) =>
      serverApi<void>(serverId, `/chats/${chatId}/messages/${messageId}/stop`, {
        method: 'POST',
      }),
    onSettled: () => void qc.invalidateQueries({ queryKey: qk(serverId).chat(chatId) }),
  });
}
