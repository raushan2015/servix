// Author: RAUSHAN KUMAR CHAUDHARY
import type { QueryClient } from '@tanstack/react-query';
import { invalidateServerQueries } from '@/lib/use-server-api';

/** Sources, counts and entries change after a log action. */
export function invalidateLogs(qc: QueryClient, serverId = 'local') {
  return invalidateServerQueries(qc, serverId, [
    ['server', 'logs'],
    ['activity'],
  ]);
}
