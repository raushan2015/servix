'use client';

import type { ConfigFile } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateServerSettings } from '../../../invalidate-settings';

/** Keep a copy of the file as it is now (<file>.servix-bak). */
export function useBackupConfigFile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { path: string }) => withStepUp(() => api<ConfigFile>('/server/config-files/backup', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateServerSettings(qc),
  });
}
