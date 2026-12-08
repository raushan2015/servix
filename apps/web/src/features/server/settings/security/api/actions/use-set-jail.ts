'use client';

import type { jailToggleSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateSecurity } from '../invalidate';

/** Switch a Fail2ban jail on or off. */
export function useSetJail() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof jailToggleSchema>) => withStepUp(() => api<{ ok: true }>('/server/security/jails', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateSecurity(qc),
  });
}
