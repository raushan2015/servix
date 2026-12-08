'use client';

import type { ChatDetail } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

/** A new, empty conversation. */
export function useCreateChat() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<ChatDetail>('/chats', { method: 'POST' }),
    onSuccess: (chat) => {
      qc.setQueryData(qk.chat(chat.id), chat);
      void qc.invalidateQueries({ queryKey: ['chats', 'list'] });
    },
  });
}
