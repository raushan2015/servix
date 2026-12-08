'use client';

import type { interfaceConfigSchema } from '@servix/validation';
import type { z } from 'zod';
import type { NetPending } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateNetwork } from '../invalidate';

/** Save and apply an interface's IP settings (rolled back unless confirmed). */
export function useSetInterfaceConfig() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof interfaceConfigSchema>) => withStepUp(() => api<NetPending>('/server/network/config', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateNetwork(qc),
  });
}
