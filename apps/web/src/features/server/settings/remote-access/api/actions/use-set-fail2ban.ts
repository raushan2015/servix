'use client';

import type { Fail2banStatus } from '@servix/types';
import type { fail2banSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateRemoteAccess } from '../invalidate';

/** Fail2ban SSH jail on/off and its limits. */
export function useSetFail2ban() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof fail2banSchema>) => withStepUp(() => api<Fail2banStatus>('/server/remote-access/fail2ban', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateRemoteAccess(qc),
  });
}
