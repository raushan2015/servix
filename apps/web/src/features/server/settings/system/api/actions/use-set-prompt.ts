'use client';

import type { promptSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateServerSettings } from '../../../invalidate-settings';

/** Show or hide the hostname in shell prompts. */
export function useSetPrompt() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof promptSchema>) => withStepUp(() => api<{ ok: true }>('/server/system/prompt', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateServerSettings(qc),
  });
}
