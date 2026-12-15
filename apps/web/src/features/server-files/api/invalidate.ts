// Author: RAUSHAN KUMAR CHAUDHARY
import type { QueryClient } from '@tanstack/react-query';

export function invalidateFiles(qc: QueryClient, serverId = 'local') {
  if (serverId !== 'local') {
    return qc.invalidateQueries({ queryKey: ['remote', serverId] });
  }
  return Promise.all([
    qc.invalidateQueries({ queryKey: ['server', 'files'] }),
    qc.invalidateQueries({ queryKey: ['activity'] }),
  ]);
}
