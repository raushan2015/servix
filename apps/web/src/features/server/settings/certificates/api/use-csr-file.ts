'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

/** One signing request in PEM form (the private key never leaves the host). */
export function useCsrFile(id: string | null) {
  return useQuery({
    queryKey: ['server', 'certificates', 'csr-file', id],
    queryFn: () => api<{ name: string; pem: string; path: string }>(`/server/certificates/csr/file?id=${encodeURIComponent(id!)}`),
    enabled: !!id,
  });
}
