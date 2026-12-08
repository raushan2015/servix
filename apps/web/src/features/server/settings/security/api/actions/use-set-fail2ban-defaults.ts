'use client';

import type { fail2banDefaultsSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateSecurity } from '../invalidate';

/** Fail2ban defaults for every jail. */
export function useSetFail2banDefaults() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof fail2banDefaultsSchema>) => withStepUp(() => api<{ ok: true }>('/server/security/fail2ban/defaults', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateSecurity(qc),
  });
}
