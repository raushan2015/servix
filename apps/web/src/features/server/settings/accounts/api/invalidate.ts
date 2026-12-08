import type { QueryClient } from '@tanstack/react-query';

/** Accounts also show on Remote Access (SSH users) and in the activity feed. */
export function invalidateAccounts(qc: QueryClient) {
  return Promise.all([
    ...['accounts', 'remote-access'].map((k) => qc.invalidateQueries({ queryKey: ['server', k] })),
    qc.invalidateQueries({ queryKey: ['activity'] }),
  ]);
}
