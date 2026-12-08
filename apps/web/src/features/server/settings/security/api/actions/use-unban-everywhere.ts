'use client';

import type { ipOnlySchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateSecurity } from '../invalidate';

/** Lift a ban in every jail. */
export function useUnbanEverywhere() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof ipOnlySchema>) => api<{ ok: true }>('/server/security/fail2ban/unban', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateSecurity(qc),
  });
}
