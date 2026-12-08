'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

/** The PEM chain of one certificate, as stored on the host. */
export function useCertFile(id: string | null) {
  return useQuery({
    queryKey: ['server', 'certificates', 'file', id],
    queryFn: () => api<{ name: string; pem: string; path: string }>(`/server/certificates/file?id=${encodeURIComponent(id!)}`),
    enabled: !!id,
  });
}
