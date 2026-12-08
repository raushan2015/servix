'use client';

import type { removeVmNicSchema } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { z } from 'zod';
import { api } from '@/lib/api';
import { invalidateVms } from '../invalidate';

/** Remove a network card from a VM. */
export function useRemoveVmNic() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof removeVmNicSchema>) =>
      api<{ live: boolean }>('/server/vms/nics/remove', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateVms(qc),
  });
}
