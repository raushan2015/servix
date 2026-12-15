// Author: RAUSHAN KUMAR CHAUDHARY
import type { QueryClient } from '@tanstack/react-query';

/** Anything under VMs (pools, snapshots, activity) may change after an action. */
export function invalidateVms(qc: QueryClient, serverId = 'local') {
  if (serverId !== 'local') {
    return qc.invalidateQueries({ queryKey: ['remote', serverId] });
  }
  return Promise.all([
    qc.invalidateQueries({ queryKey: ['server'] }),
    qc.invalidateQueries({ queryKey: ['activity'] }),
  ]);
}
