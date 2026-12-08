'use client';

import type { BenchmarkResult } from '@servix/types';
import type { storageDiskSchema } from '@servix/validation';
import type { z } from 'zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateStorage } from '../invalidate';

/** Sequential read/write speed test. */
export function useBenchmarkDrive() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: z.input<typeof storageDiskSchema>) => api<BenchmarkResult>('/server/storage/benchmark', { method: 'POST', body: JSON.stringify(input) }),
    onSuccess: () => invalidateStorage(qc),
  });
}
