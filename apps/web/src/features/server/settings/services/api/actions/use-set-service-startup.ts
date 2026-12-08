'use client';

import type { serviceStartupSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateServices } from '../invalidate';

/** Start a service at boot, not, or mask it (systemd). */
export function useSetServiceStartup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof serviceStartupSchema>) => api<{ ok: true }>('/server/services/startup', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateServices(qc),
  });
}
