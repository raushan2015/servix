import type { QueryClient } from '@tanstack/react-query';

/** A system change can show up in any of the System page's panels (and the activity feed). */
export function invalidateServerSettings(qc: QueryClient) {
  return Promise.all([
    ...['system', 'time', 'config-files', 'boot'].map((k) => qc.invalidateQueries({ queryKey: ['server', k] })),
    qc.invalidateQueries({ queryKey: ['activity'] }),
  ]);
}
