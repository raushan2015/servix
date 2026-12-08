'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

/** Stop an answer that is being written. */
export function useStopChatReply(chatId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (messageId: string) => api<void>(`/chats/${chatId}/messages/${messageId}/stop`, { method: 'POST' }),
    onSettled: () => void qc.invalidateQueries({ queryKey: qk.chat(chatId) }),
  });
}
