'use client';

import type { dnsSettingsSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateNetwork } from '../invalidate';

/** System-wide DNS servers, search domains and resolver options. */
export function useSetDns() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof dnsSettingsSchema>) => withStepUp(() => api<{ ok: true }>('/server/network/dns', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateNetwork(qc),
  });
}
