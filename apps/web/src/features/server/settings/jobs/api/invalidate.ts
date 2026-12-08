import type { QueryClient } from '@tanstack/react-query';

/** Jobs, runs and statistics change after a job action. */
export function invalidateJobs(qc: QueryClient) {
  return Promise.all([
    qc.invalidateQueries({ queryKey: ['server', 'jobs'] }),
    qc.invalidateQueries({ queryKey: ['activity'] }),
  ]);
}
