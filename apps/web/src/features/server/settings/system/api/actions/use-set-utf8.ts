'use client';

import type { utf8Schema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateServerSettings } from '../../../invalidate-settings';

/** UTF-8 encoding on or off. */
export function useSetUtf8() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof utf8Schema>) => withStepUp(() => api<{ ok: true }>('/server/system/locale/utf8', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateServerSettings(qc),
  });
}
