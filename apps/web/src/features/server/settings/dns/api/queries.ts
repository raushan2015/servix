'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { DnsOverview } from '@servix/types';

export const useDnsOverview = () =>
  useQuery({
    queryKey: ['server', 'dns', 'overview'],
    queryFn: () => api<DnsOverview>('/server/dns'),
    refetchInterval: 10_000,
  });
