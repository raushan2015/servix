// Author: RAUSHAN KUMAR CHAUDHARY
import type { QueryClient } from '@tanstack/react-query';
import { invalidateServerQueries } from '@/lib/use-server-api';

/** Any network change can show up in every panel of the page (and the activity feed). */
export function invalidateNetwork(qc: QueryClient, serverId = 'local') {
  return invalidateServerQueries(qc, serverId, [
    ['server', 'network'],
    ['activity'],
  ]);
}
