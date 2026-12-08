'use client';

import type { ChatAttachment, ChatDetail, ChatMessageItem } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api, ApiError } from '@/lib/api';
import { qk } from '@/lib/query-keys';

export type SendChatInput = string | { content: string; files?: File[] };

async function uploadChatAttachment(chatId: string, file: File): Promise<ChatAttachment> {
  const qs = new URLSearchParams({
    name: file.name || 'attachment',
    ...(file.type ? { mime: file.type } : {}),
  }).toString();
  const res = await fetch(`/api/v1/chats/${chatId}/attachments?${qs}`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'content-type': 'application/octet-stream' },
    body: file,
  });
  const body = (await res.json().catch(() => ({}))) as { detail?: string; code?: string } & ChatAttachment;
  if (!res.ok) throw new ApiError(res.status, body.detail ?? res.statusText, body.code);
  return body;
}

/** My message (with optional uploaded images/files); the pending answer comes back with it and is filled in by polling. */
export function useSendChatMessage(chatId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: SendChatInput) => {
      const content = typeof input === 'string' ? input : input.content;
      const files = typeof input === 'string' ? [] : (input.files ?? []);
      const attachmentIds: string[] = [];
      for (const file of files) {
        const uploaded = await uploadChatAttachment(chatId, file);
        attachmentIds.push(uploaded.id);
      }
      return api<ChatMessageItem[]>(`/chats/${chatId}/messages`, {
        method: 'POST',
        body: JSON.stringify({ content, ...(attachmentIds.length ? { attachmentIds } : {}) }),
      });
    },
    onSuccess: (added) => {
      qc.setQueryData<ChatDetail>(qk.chat(chatId), (c) => (c ? { ...c, messages: [...c.messages, ...added] } : c));
      void qc.invalidateQueries({ queryKey: qk.chat(chatId) });
      void qc.invalidateQueries({ queryKey: ['chats', 'list'] });
    },
  });
}
