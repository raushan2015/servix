'use client';

import type { addVmNicSchema } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { z } from 'zod';
import { api } from '@/lib/api';
import { invalidateVms } from '../invalidate';

/** Add a network card to a VM. */
export function useAddVmNic() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof addVmNicSchema>) =>
      api<{ mac: string | null; live: boolean }>('/server/vms/nics', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateVms(qc),
  });
}
