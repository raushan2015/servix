import type { QueryClient } from '@tanstack/react-query';

/** Drives, partitions, filesystems and the activity feed may all change after a storage action. */
export function invalidateStorage(qc: QueryClient) {
  return Promise.all([
    qc.invalidateQueries({ queryKey: ['server'] }),
    qc.invalidateQueries({ queryKey: ['activity'] }),
  ]);
}
