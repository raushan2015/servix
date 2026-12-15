// Author: RAUSHAN KUMAR CHAUDHARY
import type { QueryClient } from '@tanstack/react-query';
import { invalidateServerQueries } from '@/lib/use-server-api';

/** Security changes can show on Remote Access, Users & Groups and Network too. */
export function invalidateSecurity(qc: QueryClient, serverId = 'local') {
  return invalidateServerQueries(qc, serverId, [
    ['server', 'security'],
    ['server', 'remote-access'],
    ['server', 'accounts'],
    ['server', 'network'],
    ['activity'],
  ]);
}
