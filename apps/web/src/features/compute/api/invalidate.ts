// Author: RAUSHAN KUMAR CHAUDHARY
import type { QueryClient } from '@tanstack/react-query';
import { qk } from '@/lib/query-keys';

export function invalidateCompute(qc: QueryClient, serverId: string): Promise<void> {
  return Promise.all([
    qc.invalidateQueries({ queryKey: qk.compute.pool }),
    qc.invalidateQueries({ queryKey: qk.scoped(serverId, ['compute']) }),
  ]).then(() => undefined);
}
