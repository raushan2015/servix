'use client';

import type { PruneKind, PruneResult } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateDocker } from '../invalidate';

/** Delete what nothing uses (stopped containers, unused images, volumes, networks, build cache). */
export function usePrune() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { kind: PruneKind }) => withStepUp(() => api<PruneResult>('/server/docker/prune', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateDocker(qc),
  });
}
