'use client';

import type { ServerToolsOverview } from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

export const TOOLS_KEY = ['server', 'settings', 'tools'] as const;

export const useServerTools = () => useQuery({ queryKey: TOOLS_KEY, queryFn: () => api<ServerToolsOverview>('/server/settings/tools'), refetchInterval: 30_000 });
