'use client';

import type { consoleFontSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateServerSettings } from '../../../invalidate-settings';

/** Console font. */
export function useSetConsoleFont() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof consoleFontSchema>) => withStepUp(() => api<{ ok: true }>('/server/system/locale/font', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateServerSettings(qc),
  });
}
