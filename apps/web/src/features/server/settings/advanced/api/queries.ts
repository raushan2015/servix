'use client';

import type { AdvancedOverview } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

export const ADVANCED_KEY = ['server', 'settings', 'advanced'] as const;

export const useAdvancedOverview = () => useQuery({ queryKey: ADVANCED_KEY, queryFn: () => api<AdvancedOverview>('/server/settings/advanced'), refetchInterval: 30_000 });
