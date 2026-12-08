'use client';

import type { engineSettingsSchema } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { z } from 'zod';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateDocker } from '../invalidate';

export interface SaveEngineResult {
  result: 'applied' | 'restart' | 'unchanged';
  restartNeeded: string[];
}

/** Save the Docker engine settings: the form's fields, or the whole file. */
export function useSaveEngineSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof engineSettingsSchema>) => withStepUp(() => api<SaveEngineResult>('/server/docker/engine', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateDocker(qc),
  });
}
