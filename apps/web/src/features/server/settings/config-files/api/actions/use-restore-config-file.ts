'use client';

import type { ConfigFile } from '@servix/types';
import type { configPathQuery } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateServerSettings } from '../../../invalidate-settings';

/** Bring back the version before the last save. */
export function useRestoreConfigFile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof configPathQuery>) => withStepUp(() => api<ConfigFile>('/server/config-files/restore', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateServerSettings(qc),
  });
}
