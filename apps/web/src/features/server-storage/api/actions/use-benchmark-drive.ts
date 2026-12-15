// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { BenchmarkResult } from '@servix/types';
import type { storageDiskSchema } from '@servix/validation';
import type { z } from 'zod';
import { serverAwareApi } from '@/lib/server-aware-api';
import { useScopedMutation } from '@/lib/use-scoped-mutation';
import { invalidateStorage } from '../invalidate';

/** Sequential read/write speed test. */
export function useBenchmarkDrive() {
  return useScopedMutation<z.input<typeof storageDiskSchema>, BenchmarkResult>(
    (serverId, input) =>
      serverAwareApi<BenchmarkResult>(serverId, '/server/storage/benchmark', {
        method: 'POST',
        body: JSON.stringify(input),
        targetResource: input.disk,
        remoteActionLabel: `Benchmark drive ${input.disk}`,
      }),
    (qc, serverId) => invalidateStorage(qc, serverId),
  );
}
