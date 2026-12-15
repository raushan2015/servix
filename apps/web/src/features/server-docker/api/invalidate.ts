// Author: RAUSHAN KUMAR CHAUDHARY
import type { QueryClient } from '@tanstack/react-query';

/** Anything under Docker (and the server activity/dashboard) may change after an action. */
export function invalidateDocker(qc: QueryClient, serverId = 'local') {
  if (serverId !== 'local') {
    return qc.invalidateQueries({ queryKey: ['remote', serverId] });
  }
  return Promise.all([
    qc.invalidateQueries({ queryKey: ['server'] }),
    qc.invalidateQueries({ queryKey: ['activity'] }),
  ]);
}
