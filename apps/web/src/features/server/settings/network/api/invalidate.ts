import type { QueryClient } from '@tanstack/react-query';

/** Any network change can show up in every panel of the page (and the activity feed). */
export function invalidateNetwork(qc: QueryClient) {
  return Promise.all([
    qc.invalidateQueries({ queryKey: ['server', 'network'] }),
    qc.invalidateQueries({ queryKey: ['activity'] }),
  ]);
}
