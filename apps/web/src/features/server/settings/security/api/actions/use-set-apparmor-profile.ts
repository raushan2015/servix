'use client';

import type { MacStatus } from '@servix/types';
import type { apparmorModeSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateSecurity } from '../invalidate';

/** AppArmor profile mode. */
export function useSetApparmorProfile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof apparmorModeSchema>) => withStepUp(() => api<MacStatus>('/server/security/apparmor/profile', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateSecurity(qc),
  });
}
