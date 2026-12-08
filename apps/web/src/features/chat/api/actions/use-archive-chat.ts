'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

/** Take a conversation out of the list. */
export function useArchiveChat() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (chatId: string) => api<void>(`/chats/${chatId}`, { method: 'DELETE' }),
    onSettled: () => void qc.invalidateQueries({ queryKey: ['chats', 'list'] }),
  });
}
