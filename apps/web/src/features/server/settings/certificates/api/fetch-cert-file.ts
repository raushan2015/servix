// Author: RAUSHAN KUMAR CHAUDHARY
import { serverAwareApi } from '@/lib/server-aware-api';

/** One certificate's PEM chain, fetched when it is asked for (export). */
export const fetchCertFile = (id: string, serverId = 'local') =>
  serverAwareApi<{ name: string; pem: string; path: string }>(
    serverId,
    `/server/certificates/file?id=${encodeURIComponent(id)}`,
  );
