'use client';

import type { environmentSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateServerSettings } from '../../../invalidate-settings';

/** Replace /etc/environment variables. */
export function useSetEnvironment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof environmentSchema>) => withStepUp(() => api<{ ok: true }>('/server/system/environment', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateServerSettings(qc),
  });
}
