// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { ApiKeyItem, Me, TechshanAccountStatus } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { authClient } from '@/lib/auth-client';
import { qk, qs } from '@/lib/query-keys';

export const useMe = () => useQuery({ queryKey: qk.me, queryFn: () => api<Me>('/me') });

export const useApiKeys = () => useQuery({ queryKey: qk.apiKeys, queryFn: () => api<ApiKeyItem[]>('/me/api-keys') });

export const useTechshanAccount = () =>
  useQuery({ queryKey: qk.techshanAccount, queryFn: () => api<TechshanAccountStatus>('/me/techshan-account') });

export interface SessionItem {
  id: string;
  token: string;
  ipAddress?: string | null;
  userAgent?: string | null;
  createdAt: Date;
  updatedAt: Date;
  expiresAt: Date;
}

/** Signed-in devices, straight from Better Auth; `current` is this browser's session. */
export const useSessions = () =>
  useQuery({
    queryKey: qk.sessions,
    queryFn: async () => {
      const [list, current] = await Promise.all([authClient.listSessions(), authClient.getSession()]);
      if (list.error) throw new Error(list.error.message ?? 'Could not load sessions');
      return { sessions: (list.data ?? []) as SessionItem[], currentId: current.data?.session.id ?? null };
    },
  });

interface ActivityPage {
  data: { id: string; verb: string; message: string; targetType: string | null; createdAt: string }[];
}

/** Profile › Activity — what this user did, newest first. */
export const useMyActivity = (userId: string | undefined) => {
  const q = { actorType: 'user', actorId: userId, limit: 50 };
  return useQuery({ queryKey: qk.activity(q), queryFn: () => api<ActivityPage>(`/activity${qs(q)}`), enabled: !!userId });
};
