// Author: RAUSHAN KUMAR CHAUDHARY
import type { QueryClient } from '@tanstack/react-query';
import { qk } from '@/lib/query-keys';

export async function invalidateConnect(qc: QueryClient) {
  await Promise.all([
    qc.invalidateQueries({ queryKey: qk.connect.identity }),
    qc.invalidateQueries({ queryKey: qk.connect.peers }),
    qc.invalidateQueries({ queryKey: qk.connect.requests }),
    qc.invalidateQueries({ queryKey: qk.connect.permissionRequests }),
    qc.invalidateQueries({ queryKey: ['connect', 'operations'] }),
    qc.invalidateQueries({ queryKey: ['connect', 'events'] }),
  ]);
}
