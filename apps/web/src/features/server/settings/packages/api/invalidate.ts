import type { QueryClient } from '@tanstack/react-query';

/** Any package change can move every number on the page (and the System page's update count). */
export function invalidatePackages(qc: QueryClient) {
  return Promise.all([
    qc.invalidateQueries({ queryKey: ['server', 'packages'] }),
    qc.invalidateQueries({ queryKey: ['server', 'system'] }),
    qc.invalidateQueries({ queryKey: ['activity'] }),
  ]);
}
