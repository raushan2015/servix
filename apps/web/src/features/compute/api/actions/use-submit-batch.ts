// Author: RAUSHAN KUMAR CHAUDHARY
import type { SubmitComputeBatchInput } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useActiveServer } from '@/features/connect/active-server-context';
import { useServerApi } from '@/lib/use-server-api';
import { invalidateCompute } from '../invalidate';

export function useSubmitComputeBatch() {
  const qc = useQueryClient();
  const { activeId } = useActiveServer();
  const { api: sApi } = useServerApi();
  return useMutation({
    mutationFn: (input: SubmitComputeBatchInput) =>
      sApi<{ batchId: string; workloadIds: string[]; totalTasks: number }>('/compute/batches', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: () => invalidateCompute(qc, activeId),
  });
}
