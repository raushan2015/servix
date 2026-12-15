// Author: RAUSHAN KUMAR CHAUDHARY
import type { QueryClient } from '@tanstack/react-query';
import { invalidateServerQueries } from '@/lib/use-server-api';

/** Drives, partitions, filesystems and the activity feed may all change after a storage action. */
export function invalidateStorage(qc: QueryClient, serverId = 'local') {
  return invalidateServerQueries(qc, serverId, [['server'], ['activity']]);
}
