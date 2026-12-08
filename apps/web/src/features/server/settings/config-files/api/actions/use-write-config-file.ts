'use client';

import type { ConfigFile } from '@servix/types';
import type { configWriteSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateServerSettings } from '../../../invalidate-settings';

/** Save a file under /etc. */
export function useWriteConfigFile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof configWriteSchema>) => withStepUp(() => api<ConfigFile>('/server/config-files', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateServerSettings(qc),
  });
}
