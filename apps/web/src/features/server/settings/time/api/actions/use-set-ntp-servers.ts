'use client';

import type { ntpServersSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { withStepUp } from '@/lib/step-up';
import { invalidateServerSettings } from '../../../invalidate-settings';

/** NTP servers (checked = used). */
export function useSetNtpServers() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof ntpServersSchema>) => withStepUp(() => api<{ ok: true }>('/server/time/servers', { method: 'POST', body: JSON.stringify(input) })),
    onSuccess: () => invalidateServerSettings(qc),
  });
}
