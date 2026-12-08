'use client';

import type { hostnameSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateServerSettings } from '../../../invalidate-settings';

/** Rename the server. */
export function useSetHostname() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof hostnameSchema>) => withStepUp(() => api<{ ok: true }>('/server/system/hostname', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateServerSettings(qc),
  });
}
