'use client';

import type { ExecResult } from '@servix/types';
import type { smartTestSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateStorage } from '../invalidate';

/** Start a SMART self-test. */
export function useSmartSelfTest() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof smartTestSchema>) => api<ExecResult>('/server/storage/smart-test', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateStorage(qc),
  });
}
