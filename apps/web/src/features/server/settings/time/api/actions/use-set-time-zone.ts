'use client';

import type { timeZoneSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateServerSettings } from '../../../invalidate-settings';

/** Time zone. */
export function useSetTimeZone() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof timeZoneSchema>) => withStepUp(() => api<{ ok: true }>('/server/time/zone', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateServerSettings(qc),
  });
}
