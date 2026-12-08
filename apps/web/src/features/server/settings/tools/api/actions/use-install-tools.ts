'use client';

import type { HostTask } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';

/** Install the ticked tools (one background task; the page follows its log). */
export function useInstallTools() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: { keys: string[] }) => withStepUp(() => api<HostTask>('/server/settings/tools/install', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['activity'] }),
  });
}
