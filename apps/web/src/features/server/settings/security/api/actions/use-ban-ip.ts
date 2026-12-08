'use client';

import type { banSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateSecurity } from '../invalidate';

/** Ban an address by hand. */
export function useBanIp() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof banSchema>) => withStepUp(() => api<{ ok: true }>('/server/security/fail2ban/ban', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateSecurity(qc),
  });
}
