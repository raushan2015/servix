'use client';

import type { VmTask } from '@servix/types';
import type { z } from 'zod';
import type { downloadIsoSchema } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateVms } from '../invalidate';

/** Download an ISO into a pool in the background. */
export function useDownloadIso() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof downloadIsoSchema>) =>
      withStepUp(() =>
        api<VmTask>('/server/vms/isos/download', { method: 'POST', body: JSON.stringify(input) }),
      ),
    onSuccess: () => invalidateVms(qc),
  });
}
