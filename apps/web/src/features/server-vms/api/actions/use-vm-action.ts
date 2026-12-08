'use client';

import type { z } from 'zod';
import type { vmActionSchema } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateVms } from '../invalidate';

/** Start / shut down / reboot / pause / resume / autostart. */
export function useVmAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof vmActionSchema>) =>
      api<{ ok: true }>('/server/vms/action', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateVms(qc),
  });
}
