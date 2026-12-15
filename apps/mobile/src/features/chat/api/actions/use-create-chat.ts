// Author: RAUSHAN KUMAR CHAUDHARY
import type { ChatDetail } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { qk } from '@/lib/query-keys';
import { useMobileServerApi } from '@/lib/use-server-api';

export function useCreateChat(serverId: string) {
  const qc = useQueryClient();
  const { scopeId, api } = useMobileServerApi(serverId);
  return useMutation({
    mutationFn: () =>
      api<ChatDetail>('/chats', {
        method: 'POST',
        targetResource: 'chats',
        remoteActionLabel: 'Start AI chat conversation',
      }),
    onSuccess: (chat) => {
      qc.setQueryData(qk(scopeId).chat(chat.id), chat);
      void qc.invalidateQueries({ queryKey: [scopeId, 'chats', 'list'] });
    },
  });
}
