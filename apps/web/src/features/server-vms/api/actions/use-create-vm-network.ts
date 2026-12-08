'use client';

import type { z } from 'zod';
import type { vmNetworkSchema } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateVms } from '../invalidate';

/** Add a NAT network with DHCP. */
export function useCreateVmNetwork() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof vmNetworkSchema>) =>
      withStepUp(() =>
        api<{ ok: true }>('/server/vms/networks', { method: 'POST', body: JSON.stringify(input) }),
      ),
    onSuccess: () => invalidateVms(qc),
  });
}
