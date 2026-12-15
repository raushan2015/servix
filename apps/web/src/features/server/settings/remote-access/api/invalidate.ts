// Author: RAUSHAN KUMAR CHAUDHARY
import type { QueryClient } from '@tanstack/react-query';
import { invalidateServerQueries } from '@/lib/use-server-api';

/** A change to sshd, keys, users or Fail2ban can show anywhere on the page (and in the activity feed). */
export function invalidateRemoteAccess(qc: QueryClient, serverId = 'local') {
  return invalidateServerQueries(qc, serverId, [
    ['server', 'remote-access'],
    ['activity'],
  ]);
}
