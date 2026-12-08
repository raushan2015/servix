import type { ChatDetail } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { serverApi } from '@/lib/api';
import { qk } from '@/lib/query-keys';

export function useCreateChat(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => serverApi<ChatDetail>(serverId, '/chats', { method: 'POST' }),
    onSuccess: (chat) => {
      qc.setQueryData(qk(serverId).chat(chat.id), chat);
      void qc.invalidateQueries({ queryKey: [serverId, 'chats', 'list'] });
    },
  });
}
