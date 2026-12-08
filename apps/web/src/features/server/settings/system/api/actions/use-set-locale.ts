'use client';

import type { localeSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateServerSettings } from '../../../invalidate-settings';

/** System language / locale. */
export function useSetLocale() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof localeSchema>) => withStepUp(() => api<{ ok: true }>('/server/system/locale', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateServerSettings(qc),
  });
}
