import type { QueryClient } from '@tanstack/react-query';

/** Anything under My Server (VMs, pools, activity) may change after an action. */
export function invalidateVms(qc: QueryClient) {
  return Promise.all([
    qc.invalidateQueries({ queryKey: ['server'] }),
    qc.invalidateQueries({ queryKey: ['activity'] }),
  ]);
}
