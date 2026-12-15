// Author: RAUSHAN KUMAR CHAUDHARY
import type { QueryClient } from '@tanstack/react-query';
import { invalidateServerQueries } from '@/lib/use-server-api';

/** A system change can show up in any of the System page's panels (and the activity feed). */
export function invalidateServerSettings(qc: QueryClient, serverId = 'local') {
  return invalidateServerQueries(qc, serverId, [
    ['server', 'system'],
    ['server', 'time'],
    ['server', 'config-files'],
    ['server', 'boot'],
    ['server', 'packages'],
    ['activity'],
  ]);
}
