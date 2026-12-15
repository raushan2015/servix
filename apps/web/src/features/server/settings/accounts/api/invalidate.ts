// Author: RAUSHAN KUMAR CHAUDHARY
import type { QueryClient } from '@tanstack/react-query';
import { invalidateServerQueries } from '@/lib/use-server-api';

/** Accounts also show on Remote Access (SSH users) and in the activity feed. */
export function invalidateAccounts(qc: QueryClient, serverId = 'local') {
  return invalidateServerQueries(qc, serverId, [
    ['server', 'accounts'],
    ['server', 'remote-access'],
    ['activity'],
  ]);
}
