'use client';

import type { z } from 'zod';
import type { vmNetworkActionSchema } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateVms } from '../invalidate';

/** Start / stop / autostart a network. */
export function useVmNetworkAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof vmNetworkActionSchema>) =>
      api<{ ok: true }>('/server/vms/networks/action', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: () => invalidateVms(qc),
  });
}
