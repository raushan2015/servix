// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { AuditLogLine, SecurityOverview } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { qk } from '@/lib/query-keys';
import { useServerApi } from '@/lib/use-server-api';

export const useSecurity = () => {
  const { activeId, api, key } = useServerApi();
  return useQuery({
    queryKey: key(qk.security.overview),
    queryFn: () => api<SecurityOverview>('/server/security'),
    refetchInterval: 30_000,
    enabled: !!activeId,
  });
};

export const useAuditLog = (category: string) => {
  const { activeId, api, key } = useServerApi();
  return useQuery({
    queryKey: key(qk.security.auditLog(category)),
    queryFn: () => api<AuditLogLine[]>(`/server/security/audit-log?category=${category}`),
    refetchInterval: 30_000,
    enabled: !!activeId,
  });
};
