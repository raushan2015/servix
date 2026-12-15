// Author: RAUSHAN KUMAR CHAUDHARY
import type { ComputeWorkloadView } from '@servix/types';
import type { SubmitComputeWorkloadInput } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useActiveServer } from '@/features/connect/active-server-context';
import { useServerApi } from '@/lib/use-server-api';
import { invalidateCompute } from '../invalidate';

export function useSubmitComputeWorkload() {
  const qc = useQueryClient();
  const { activeId } = useActiveServer();
  const { api: sApi } = useServerApi();
  return useMutation({
    mutationFn: (input: SubmitComputeWorkloadInput) =>
      sApi<ComputeWorkloadView>('/compute/workloads', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: () => invalidateCompute(qc, activeId),
  });
}
