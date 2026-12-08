import type { QueryClient } from '@tanstack/react-query';

/** Sources, counts and entries change after a log action. */
export function invalidateLogs(qc: QueryClient) {
  return Promise.all([
    qc.invalidateQueries({ queryKey: ['server', 'logs'] }),
    qc.invalidateQueries({ queryKey: ['activity'] }),
  ]);
}
