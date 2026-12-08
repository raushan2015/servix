import type { QueryClient } from '@tanstack/react-query';

/** The process list and the selected process change after a signal. */
export function invalidateProcesses(qc: QueryClient) {
  return Promise.all([
    qc.invalidateQueries({ queryKey: ['server', 'processes'] }),
    qc.invalidateQueries({ queryKey: ['activity'] }),
  ]);
}
