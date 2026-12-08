'use client';

import type { SudoSettings } from '@servix/types';
import type { sudoSettingsSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateAccounts } from '../invalidate';

/** Sudo password prompt, timeout and log file. */
export function useSetSudoSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof sudoSettingsSchema>) => withStepUp(() => api<SudoSettings>('/server/accounts/sudo', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateAccounts(qc),
  });
}
