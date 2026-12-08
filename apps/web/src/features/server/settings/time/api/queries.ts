'use client';

import type { TimeSettings } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { qk } from '@/lib/query-keys';

export const useTimeSettings = () => useQuery({ queryKey: qk.time.settings, queryFn: () => api<TimeSettings>('/server/time'), refetchInterval: 30_000 });
export const useTimeZones = () => useQuery({ queryKey: qk.time.zones, queryFn: () => api<string[]>('/server/time/zones'), staleTime: 3_600_000 });
