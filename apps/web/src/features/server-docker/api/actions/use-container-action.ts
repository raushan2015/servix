'use client';

import type { z } from 'zod';
import type { containerActionSchema } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateDocker } from '../invalidate';

/** Start / stop / restart / pause / unpause / kill. */
export function useContainerAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.infer<typeof containerActionSchema>) => api<{ ok: true }>('/server/docker/containers/action', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateDocker(qc),
  });
}
