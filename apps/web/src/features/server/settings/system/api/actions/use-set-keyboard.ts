'use client';

import type { keyboardSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateServerSettings } from '../../../invalidate-settings';

/** Keyboard layout. */
export function useSetKeyboard() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof keyboardSchema>) => withStepUp(() => api<{ ok: true }>('/server/system/locale/keyboard', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateServerSettings(qc),
  });
}
