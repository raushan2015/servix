'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

/** Recent certbot/ACME activity from the host journal or certbot's log. */
export function useAcmeLogs() {
  return useQuery({
    queryKey: ['server', 'certificates', 'logs'],
    queryFn: () => api<{ at: string | null; message: string }[]>('/server/certificates/logs'),
  });
}
