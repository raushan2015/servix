'use client';

import type { MacStatus } from '@servix/types';
import type { selinuxModeSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateSecurity } from '../invalidate';

/** SELinux enforcing or permissive. */
export function useSetSelinuxMode() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof selinuxModeSchema>) => withStepUp(() => api<MacStatus>('/server/security/selinux', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateSecurity(qc),
  });
}
