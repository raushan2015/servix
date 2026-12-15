// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useQuery } from '@tanstack/react-query';
import { useServerApi } from '@/lib/use-server-api';

/** The PEM chain of one certificate, as stored on the host. */
export function useCertFile(id: string | null) {
  const { activeId, api, key } = useServerApi();
  return useQuery({
    queryKey: key(['server', 'certificates', 'file', id]),
    queryFn: () => api<{ name: string; pem: string; path: string }>(`/server/certificates/file?id=${encodeURIComponent(id!)}`),
    enabled: !!activeId && !!id,
  });
}
