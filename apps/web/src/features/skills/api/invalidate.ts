// Author: RAUSHAN KUMAR CHAUDHARY
import type { QueryClient } from '@tanstack/react-query';
import { invalidateServerQueries } from '@/lib/use-server-api';

/** Everything that shows which skills are in use (library, details, agents). */
export function invalidateSkills(qc: QueryClient, serverId = 'local') {
  return invalidateServerQueries(qc, serverId, [['skills'], ['agents']]);
}
