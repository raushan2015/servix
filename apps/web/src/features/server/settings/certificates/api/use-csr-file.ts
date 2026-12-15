// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import { useQuery } from '@tanstack/react-query';
import { useServerApi } from '@/lib/use-server-api';

/** One signing request in PEM form (the private key never leaves the host). */
export function useCsrFile(id: string | null) {
  const { activeId, api, key } = useServerApi();
  return useQuery({
    queryKey: key(['server', 'certificates', 'csr-file', id]),
    queryFn: () => api<{ name: string; pem: string; path: string }>(`/server/certificates/csr/file?id=${encodeURIComponent(id!)}`),
    enabled: !!activeId && !!id,
  });
}
