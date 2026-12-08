import type { QueryClient } from '@tanstack/react-query';

/** Anything under Docker (and the server activity/dashboard) may change after an action. */
export function invalidateDocker(qc: QueryClient) {
  return Promise.all([
    qc.invalidateQueries({ queryKey: ['server'] }),
    qc.invalidateQueries({ queryKey: ['activity'] }),
  ]);
}
