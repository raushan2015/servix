import type { QueryClient } from '@tanstack/react-query';

/** Shares, users, connections and the activity feed may all change after an SMB action. */
export function invalidateSmb(qc: QueryClient) {
  return Promise.all([
    qc.invalidateQueries({ queryKey: ['server', 'smb'] }),
    qc.invalidateQueries({ queryKey: ['activity'] }),
  ]);
}
