// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ChatCommandPolicy, ChatDetail, ChatListItem, ChatModelProvider } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { qk, qs } from '@/lib/query-keys';
import { useServerApi } from '@/lib/use-server-api';

export const useChats = (q?: string) => {
  const { key, api } = useServerApi();
  return useQuery({
    queryKey: key(qk.chats(q)),
    queryFn: () => api<ChatListItem[]>(`/chats${qs({ q })}`),
    // A conversation held in Telegram appears here by itself.
    refetchInterval: 20_000,
  });
};

/** One chat; refreshed every second while the assistant is answering (its commands appear as they run), and every 15 s otherwise — a Telegram conversation grows without this page. */
export const useChat = (id: string | null) => {
  const { key, api } = useServerApi();
  return useQuery({
    queryKey: key(qk.chat(id ?? '')),
    queryFn: () => api<ChatDetail>(`/chats/${id}`),
    enabled: !!id,
    refetchInterval: (q) => (q.state.data?.messages.some((m) => m.status === 'pending') ? 1000 : 15_000),
  });
};

/** The AI agents the server is signed in to, with the models each plan offers. */
export const useChatModels = () => {
  const { key, api } = useServerApi();
  return useQuery({
    queryKey: key(qk.chatModels),
    queryFn: () => api<ChatModelProvider[]>('/chats/models'),
    staleTime: 60_000,
  });
};

/** How much the assistant may do on the server without asking first. */
export const useChatPolicy = () => {
  const { key, api } = useServerApi();
  return useQuery({
    queryKey: key(qk.chatPolicy),
    queryFn: () => api<{ policy: ChatCommandPolicy }>('/chats/policy'),
  });
};
