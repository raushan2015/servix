'use client';

import type { ntpEnabledSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateServerSettings } from '../../../invalidate-settings';

/** NTP synchronization on or off. */
export function useSetNtpEnabled() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof ntpEnabledSchema>) => withStepUp(() => api<{ ok: true }>('/server/time/ntp', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateServerSettings(qc),
  });
}
