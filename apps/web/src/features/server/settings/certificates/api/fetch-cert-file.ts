import { api } from '@/lib/api';

/** One certificate's PEM chain, fetched when it is asked for (export). */
export const fetchCertFile = (id: string) => api<{ name: string; pem: string; path: string }>(`/server/certificates/file?id=${encodeURIComponent(id)}`);
