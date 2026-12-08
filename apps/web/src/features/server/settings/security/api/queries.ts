'use client';

import type { AuditLogLine, SecurityOverview } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

export const useSecurity = () => useQuery({ queryKey: qk.security.overview, queryFn: () => api<SecurityOverview>('/server/security'), refetchInterval: 30_000 });
export const useAuditLog = (category: string) => useQuery({ queryKey: qk.security.auditLog(category), queryFn: () => api<AuditLogLine[]>(`/server/security/audit-log?category=${category}`), refetchInterval: 30_000 });
