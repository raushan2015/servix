// Author: RAUSHAN KUMAR CHAUDHARY
import type { ComputeSchedulerConfigView } from '@servix/types';
import type { UpdateComputeSchedulerConfigInput } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useActiveServer } from '@/features/connect/active-server-context';
import { useServerApi } from '@/lib/use-server-api';
import { invalidateCompute } from '../invalidate';

export function useUpdateComputeScheduler() {
  const qc = useQueryClient();
  const { activeId } = useActiveServer();
  const { api: sApi } = useServerApi();
  return useMutation({
    mutationFn: (input: UpdateComputeSchedulerConfigInput) =>
      sApi<ComputeSchedulerConfigView>('/compute/scheduler', {
        method: 'PUT',
        body: JSON.stringify(input),
      }),
    onSettled: () => invalidateCompute(qc, activeId),
  });
}
