// Author: RAUSHAN KUMAR CHAUDHARY
import type { ChatAttachment, ChatDetail, ChatMessageItem } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';
import { ApiError, serverApi } from '@/lib/api';
import { appFetch } from '@/lib/app-fetch';
import { t } from '@/lib/i18n';
import { qk } from '@/lib/query-keys';
import { getServerToken } from '@/lib/servers';
import { useMobileServerApi } from '@/lib/use-server-api';

export type QueuedChatAttachment =
  | { id: string; kind: 'web-file'; name: string; size: number; mimeType: string; file: Blob }
  | { id: string; kind: 'server-file'; name: string; size: number; path: string }
  | { id: string; kind: 'text-snippet'; name: string; size: number; text: string };

export type SendChatPayload =
  | string
  | { chatId: string; content: string; attachments?: QueuedChatAttachment[] };

async function uploadQueuedAttachment(
  serverId: string,
  isRemotePeer: boolean,
  apiCall: ReturnType<typeof useMobileServerApi>['api'],
  chatId: string,
  item: QueuedChatAttachment,
): Promise<string> {
  if (item.kind === 'server-file') {
    const staged = await apiCall<ChatAttachment>(`/chats/${chatId}/attachments/from-server`, {
      method: 'POST',
      body: JSON.stringify({ path: item.path }),
      requiresStepUp: true,
      targetResource: item.path,
      remoteActionLabel: `Attach remote file ${item.name}`,
    });
    return staged.id;
  }
  if (isRemotePeer) {
    throw new Error(t('Uploading device files to AI Chat is only available on the local server.'));
  }
  const mime = item.kind === 'web-file' ? item.mimeType : 'text/plain';
  const params = new URLSearchParams({
    name: item.name,
    ...(mime ? { mime } : {}),
  }).toString();
  const body = item.kind === 'web-file' ? (item.file as unknown as BodyInit) : item.text;
  const uploaded = await serverApi<ChatAttachment>(serverId, `/chats/${chatId}/attachments?${params}`, {
    method: 'PUT',
    headers: { 'content-type': 'application/octet-stream' },
    body,
  });
  return uploaded.id;
}

export async function downloadChatAttachment(
  serverId: string,
  serverAddress: string,
  chatId: string,
  attachment: ChatAttachment,
  isRemotePeer = false,
): Promise<void> {
  if (isRemotePeer) {
    throw new Error(t('Remote chat attachment downloads are not supported yet.'));
  }
  const base = serverAddress.replace(/\/+$/, '');
  if (Platform.OS === 'web' && typeof document !== 'undefined' && typeof URL !== 'undefined') {
    const token = await getServerToken(serverId);
    const res = await appFetch(`${base}/api/v1/chats/${chatId}/attachments/${attachment.id}?inline=0`, {
      method: 'GET',
      credentials: 'omit',
      headers: token ? { authorization: `Bearer ${token}` } : undefined,
    });
    if (!res.ok) {
      throw new ApiError(res.status, t('Download failed ({status})', { status: res.status }));
    }
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = objectUrl;
    anchor.download = attachment.name;
    anchor.style.display = 'none';
    document.body.appendChild(anchor);
    anchor.click();
    setTimeout(() => {
      anchor.remove();
      URL.revokeObjectURL(objectUrl);
    }, 1500);
    return;
  }

  const { url } = await serverApi<{ url: string }>(
    serverId,
    `/chats/${chatId}/attachments/${attachment.id}/link`,
    { method: 'POST' },
  );
  const fullUrl = url.startsWith('http') ? url : `${base}${url}`;
  await WebBrowser.openBrowserAsync(fullUrl);
}

export function useSendChatMessage(serverId: string, defaultChatId: string) {
  const qc = useQueryClient();
  const { scopeId, isRemotePeer, api } = useMobileServerApi(serverId);
  return useMutation({
    mutationFn: async (payload: SendChatPayload) => {
      const targetChatId = typeof payload === 'string' ? defaultChatId : payload.chatId;
      const content = typeof payload === 'string' ? payload : payload.content;
      const attachments = typeof payload === 'string' ? [] : (payload.attachments ?? []);

      const attachmentIds: string[] = [];
      for (const item of attachments) {
        attachmentIds.push(await uploadQueuedAttachment(serverId, isRemotePeer, api, targetChatId, item));
      }

      return api<ChatMessageItem[]>(`/chats/${targetChatId}/messages`, {
        method: 'POST',
        body: JSON.stringify({
          content,
          ...(attachmentIds.length > 0 ? { attachmentIds } : {}),
        }),
        targetResource: targetChatId,
        remoteActionLabel: 'Send AI chat message',
      });
    },
    onSuccess: (added, payload) => {
      const targetChatId = typeof payload === 'string' ? defaultChatId : payload.chatId;
      qc.setQueryData<ChatDetail>(qk(scopeId).chat(targetChatId), (c) =>
        c ? { ...c, messages: [...c.messages, ...added] } : c,
      );
      void qc.invalidateQueries({ queryKey: qk(scopeId).chat(targetChatId) });
      void qc.invalidateQueries({ queryKey: [scopeId, 'chats', 'list'] });
    },
  });
}
