'use client';

import type { ChatCommandPolicy } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

/** How much the assistant may do on the server without asking first. */
export function useSetChatPolicy() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (policy: ChatCommandPolicy) => api<{ policy: ChatCommandPolicy }>('/chats/policy', { method: 'PUT', body: JSON.stringify({ policy }) }),
    onSuccess: (data) => qc.setQueryData(qk.chatPolicy, data),
  });
}
