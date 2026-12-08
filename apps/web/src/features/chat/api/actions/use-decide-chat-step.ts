'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

/** My yes or no to a command an answer waits with (`stepId` "all": every one of that answer). */
export function useDecideChatStep(chatId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { messageId: string; stepId: string; allow: boolean }) => api<unknown>(`/chats/${chatId}/messages/${v.messageId}/steps/${v.stepId}`, { method: 'POST', body: JSON.stringify({ allow: v.allow }) }),
    onSettled: () => void qc.invalidateQueries({ queryKey: qk.chat(chatId) }),
  });
}
