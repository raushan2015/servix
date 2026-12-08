'use client';

import type { ChatListItem } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

/** Rename a conversation, or choose which AI agent and model answer from now on (null: the first one signed in). */
export function useUpdateChat(chatId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { title?: string; model?: { tool: string; model: string } | null }) => api<ChatListItem>(`/chats/${chatId}`, { method: 'PATCH', body: JSON.stringify(v) }),
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: qk.chat(chatId) });
      void qc.invalidateQueries({ queryKey: ['chats', 'list'] });
    },
  });
}
