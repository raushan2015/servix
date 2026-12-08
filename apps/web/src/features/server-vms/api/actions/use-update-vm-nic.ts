'use client';

import type { updateVmNicSchema } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { z } from 'zod';
import { api } from '@/lib/api';
import { invalidateVms } from '../invalidate';

/** Move a VM's network card to another network, change its type, or plug / unplug its cable. */
export function useUpdateVmNic() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof updateVmNicSchema>) =>
      api<{ live: boolean }>('/server/vms/nics/update', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateVms(qc),
  });
}
