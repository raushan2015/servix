'use client';

import type { vmMediaSchema } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { z } from 'zod';
import { api } from '@/lib/api';
import { invalidateVms } from '../invalidate';

/** Put an ISO in the VM's CD drive, or eject it (isoPath null). */
export function useSetVmMedia() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof vmMediaSchema>) =>
      api<{ live: boolean }>('/server/vms/media', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateVms(qc),
  });
}
