// Author: RAUSHAN KUMAR CHAUDHARY
import type { QueryClient } from '@tanstack/react-query';
import { invalidateServerQueries } from '@/lib/use-server-api';

/** Any package change can move every number on the page (and the System page's update count). */
export function invalidatePackages(qc: QueryClient, serverId = 'local') {
  return invalidateServerQueries(qc, serverId, [
    ['server', 'packages'],
    ['server', 'system'],
    ['activity'],
  ]);
}
