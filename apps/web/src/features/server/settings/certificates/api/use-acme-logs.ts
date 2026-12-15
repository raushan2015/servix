// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useQuery } from '@tanstack/react-query';
import { useServerApi } from '@/lib/use-server-api';

/** Recent certbot/ACME activity from the host journal or certbot's log. */
export function useAcmeLogs() {
  const { activeId, api, key } = useServerApi();
  return useQuery({
    queryKey: key(['server', 'certificates', 'logs']),
    queryFn: () => api<{ at: string | null; message: string }[]>('/server/certificates/logs'),
    enabled: !!activeId,
  });
}
