// Author: RAUSHAN KUMAR CHAUDHARY
import type { QueryClient } from '@tanstack/react-query';
import { invalidateServerQueries } from '@/lib/use-server-api';

/** Boot entries, kernels and the UEFI order may all change after a boot action. */
export function invalidateBoot(qc: QueryClient, serverId = 'local') {
  return invalidateServerQueries(qc, serverId, [
    ['server', 'boot'],
    ['activity'],
  ]);
}
