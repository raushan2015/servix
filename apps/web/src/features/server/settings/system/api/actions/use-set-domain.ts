'use client';

import type { domainSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateServerSettings } from '../../../invalidate-settings';

/** Domain name (FQDN). */
export function useSetDomain() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof domainSchema>) => withStepUp(() => api<{ ok: true }>('/server/system/domain', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateServerSettings(qc),
  });
}
