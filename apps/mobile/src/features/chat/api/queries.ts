// Author: RAUSHAN KUMAR CHAUDHARY
import type {
  ChatCommandPolicy,
  ChatDetail,
  ChatListItem,
  ChatModelProvider,
} from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { qk, qs } from '@/lib/query-keys';
import { useMobileServerApi } from '@/lib/use-server-api';

export const useChats = (serverId: string, q?: string) => {
  const { scopeId, api } = useMobileServerApi(serverId);
  return useQuery({
    queryKey: qk(scopeId).chats(q),
    queryFn: () => api<ChatListItem[]>(`/chats${qs({ q })}`),
    enabled: Boolean(serverId),
    refetchInterval: 20_000,
  });
};

export const useChat = (serverId: string, id: string | null) => {
  const { scopeId, api } = useMobileServerApi(serverId);
  return useQuery({
    queryKey: qk(scopeId).chat(id ?? ''),
    queryFn: () => api<ChatDetail>(`/chats/${id}`),
    enabled: Boolean(serverId && id),
    refetchInterval: (q) =>
      q.state.data?.messages.some((m) => m.status === 'pending') ? 1_000 : 15_000,
  });
};

export const useChatModels = (serverId: string) => {
  const { scopeId, api } = useMobileServerApi(serverId);
  return useQuery({
    queryKey: qk(scopeId).chatModels,
    queryFn: () => api<ChatModelProvider[]>('/chats/models'),
    enabled: Boolean(serverId),
    staleTime: 60_000,
  });
};

export const useChatPolicy = (serverId: string) => {
  const { scopeId, api } = useMobileServerApi(serverId);
  return useQuery({
    queryKey: qk(scopeId).chatPolicy,
    queryFn: () => api<{ policy: ChatCommandPolicy }>('/chats/policy'),
    enabled: Boolean(serverId),
  });
};
