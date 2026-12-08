import type { QueryClient } from '@tanstack/react-query';

export function invalidateFiles(qc: QueryClient) {
  return Promise.all([
    qc.invalidateQueries({ queryKey: ['server', 'files'] }),
    qc.invalidateQueries({ queryKey: ['activity'] }),
  ]);
}
