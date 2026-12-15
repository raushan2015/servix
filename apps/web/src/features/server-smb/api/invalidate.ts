// Author: RAUSHAN KUMAR CHAUDHARY
import type { QueryClient } from '@tanstack/react-query';
import { invalidateServerQueries } from '@/lib/use-server-api';

/** Shares, users, connections and the activity feed may all change after an SMB action. */
export function invalidateSmb(qc: QueryClient, serverId = 'local') {
  return invalidateServerQueries(qc, serverId, [['server', 'smb'], ['activity']]);
}
