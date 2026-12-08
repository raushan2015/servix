'use client';

import type { RemoteAccessOverview } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

export const useRemoteAccess = () => useQuery({ queryKey: qk.remoteAccess.overview, queryFn: () => api<RemoteAccessOverview>('/server/remote-access'), refetchInterval: 15_000 });
export const useFail2banReport = (on: boolean) => useQuery({ queryKey: qk.remoteAccess.fail2banReport, queryFn: () => api<{ text: string }>('/server/remote-access/fail2ban/report'), enabled: on });
