import type { QueryClient } from '@tanstack/react-query';

/** Security changes can show on Remote Access, Users & Groups and Network too. */
export function invalidateSecurity(qc: QueryClient) {
  return Promise.all([
    ...['security', 'remote-access', 'accounts', 'network'].map((k) => qc.invalidateQueries({ queryKey: ['server', k] })),
    qc.invalidateQueries({ queryKey: ['activity'] }),
  ]);
}
