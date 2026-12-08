import { useMutation, useQueryClient } from '@tanstack/react-query';
import { serverApi } from '@/lib/api';
import { qk } from '@/lib/query-keys';

export function useDecideChatStep(serverId: string, defaultChatId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { chatId?: string; messageId: string; stepId: string; allow: boolean }) => {
      const targetChatId = v.chatId || defaultChatId;
      return serverApi<unknown>(
        serverId,
        `/chats/${targetChatId}/messages/${v.messageId}/steps/${v.stepId}`,
        {
          method: 'POST',
          body: JSON.stringify({ allow: v.allow }),
        },
      );
    },
    onSettled: async (_data, _err, v) => {
      const targetChatId = v.chatId || defaultChatId;
      await qc.invalidateQueries({ queryKey: qk(serverId).chat(targetChatId) });
      await qc.refetchQueries({ queryKey: qk(serverId).chat(targetChatId), type: 'active' });
    },
  });
}
