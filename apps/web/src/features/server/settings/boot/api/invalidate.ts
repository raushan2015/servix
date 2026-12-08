import type { QueryClient } from '@tanstack/react-query';

/** Boot entries, kernels and the UEFI order may all change after a boot action. */
export function invalidateBoot(qc: QueryClient) {
  return Promise.all([
    qc.invalidateQueries({ queryKey: ['server', 'boot'] }),
    qc.invalidateQueries({ queryKey: ['activity'] }),
  ]);
}
