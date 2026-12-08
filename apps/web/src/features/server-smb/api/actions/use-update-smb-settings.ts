'use client';

import type { SmbGlobalSettings } from '@servix/types';
import type { smbSettingsSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateSmb } from '../invalidate';

/** Server-wide Samba settings. */
export function useUpdateSmbSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof smbSettingsSchema>) => withStepUp(() => api<SmbGlobalSettings>('/server/smb/settings', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateSmb(qc),
  });
}
