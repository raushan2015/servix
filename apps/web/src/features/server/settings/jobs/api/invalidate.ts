// Author: RAUSHAN KUMAR CHAUDHARY
import type { QueryClient } from '@tanstack/react-query';
import { invalidateServerQueries } from '@/lib/use-server-api';

/** Jobs, runs and statistics change after a job action. */
export function invalidateJobs(qc: QueryClient, serverId = 'local') {
  return invalidateServerQueries(qc, serverId, [['server', 'jobs'], ['activity']]);
}
