// Author: RAUSHAN KUMAR CHAUDHARY
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { qk } from '@/lib/query-keys';
import { useMobileServerApi } from '@/lib/use-server-api';

export function useDecideChatStep(serverId: string, defaultChatId: string) {
  const qc = useQueryClient();
  const { scopeId, api } = useMobileServerApi(serverId);
  return useMutation({
    mutationFn: (v: { chatId?: string; messageId: string; stepId: string; allow: boolean }) => {
      const targetChatId = v.chatId || defaultChatId;
      return api<unknown>(`/chats/${targetChatId}/messages/${v.messageId}/steps/${v.stepId}`, {
        method: 'POST',
        body: JSON.stringify({ allow: v.allow }),
        targetResource: `${targetChatId}:${v.stepId}`,
        remoteActionLabel: v.allow ? 'Approve AI chat command' : 'Deny AI chat command',
      });
    },
    onSettled: async (_data, _err, v) => {
      const targetChatId = v.chatId || defaultChatId;
      await qc.invalidateQueries({ queryKey: qk(scopeId).chat(targetChatId) });
      await qc.refetchQueries({ queryKey: qk(scopeId).chat(targetChatId), type: 'active' });
    },
  });
}
