'use client';

import type { ConfigFile } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateServerSettings } from '../../../invalidate-settings';

/** Change a file's permissions, owner or group. */
export function useSetConfigMode() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { path: string; mode?: string; owner?: string; group?: string }) => withStepUp(() => api<ConfigFile>('/server/config-files/mode', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateServerSettings(qc),
  });
}
