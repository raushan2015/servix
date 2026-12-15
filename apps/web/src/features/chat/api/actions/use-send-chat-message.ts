// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ChatAttachment, ChatDetail, ChatMessageItem } from '@servix/types';
import { ApiError } from '@/lib/api';
import { t } from '@/lib/i18n';
import { qk } from '@/lib/query-keys';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateServerQueries } from '@/lib/use-server-api';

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
  return useScopedMutation<SendChatInput, ChatMessageItem[]>(
    async (serverId, input) => {
      const content = typeof input === 'string' ? input : input.content;
      const files = typeof input === 'string' ? [] : (input.files ?? []);
      if (files.length > 0 && serverId !== 'local') {
        throw new Error(t('Uploading local files to AI Chat is only available on the local server.'));
      }
      const attachmentIds: string[] = [];
      for (const file of files) {
        const uploaded = await uploadChatAttachment(chatId, file);
        attachmentIds.push(uploaded.id);
      }
      return serverAwareApi<ChatMessageItem[]>(serverId, `/chats/${chatId}/messages`, {
        method: 'POST',
        body: JSON.stringify({ content, ...(attachmentIds.length ? { attachmentIds } : {}) }),
        targetResource: chatId,
        remoteActionLabel: 'Send AI chat message',
      });
    },
    (qc, serverId, added) => {
      const chatKey = qk.scoped(serverId, qk.chat(chatId));
      qc.setQueryData<ChatDetail>(chatKey, (c) => (c ? { ...c, messages: [...c.messages, ...added] } : c));
      return Promise.all([
        qc.invalidateQueries({ queryKey: chatKey }),
        invalidateServerQueries(qc, serverId, [['chats', 'list']]),
      ]);
    },
  );
}
