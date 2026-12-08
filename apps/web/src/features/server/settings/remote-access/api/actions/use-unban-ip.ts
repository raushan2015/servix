'use client';

import type { unbanSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateRemoteAccess } from '../invalidate';

/** Lift a Fail2ban ban. */
export function useUnbanIp() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof unbanSchema>) => api<{ ok: true }>('/server/remote-access/fail2ban/unban', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateRemoteAccess(qc),
  });
}
