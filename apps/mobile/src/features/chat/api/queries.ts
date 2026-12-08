import type {
  ChatCommandPolicy,
  ChatDetail,
  ChatListItem,
  ChatModelProvider,
} from '@servix/types';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { serverApi } from '@/lib/api';
import { qk, qs } from '@/lib/query-keys';

export const useChats = (serverId: string, q?: string) =>
  useQuery({
    queryKey: qk(serverId).chats(q),
    queryFn: () => serverApi<ChatListItem[]>(serverId, `/chats${qs({ q })}`),
    enabled: Boolean(serverId),
    placeholderData: keepPreviousData,
    refetchInterval: 20_000,
  });

export const useChat = (serverId: string, id: string | null) =>
  useQuery({
    queryKey: qk(serverId).chat(id ?? ''),
    queryFn: () => serverApi<ChatDetail>(serverId, `/chats/${id}`),
    enabled: Boolean(serverId && id),
    refetchInterval: (q) =>
      q.state.data?.messages.some((m) => m.status === 'pending') ? 1_000 : 15_000,
  });

export const useChatModels = (serverId: string) =>
  useQuery({
    queryKey: qk(serverId).chatModels,
    queryFn: () => serverApi<ChatModelProvider[]>(serverId, '/chats/models'),
    enabled: Boolean(serverId),
    staleTime: 60_000,
  });

export const useChatPolicy = (serverId: string) =>
  useQuery({
    queryKey: qk(serverId).chatPolicy,
    queryFn: () => serverApi<{ policy: ChatCommandPolicy }>(serverId, '/chats/policy'),
    enabled: Boolean(serverId),
  });
