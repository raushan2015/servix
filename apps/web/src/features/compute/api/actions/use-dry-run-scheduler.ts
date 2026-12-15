// Author: RAUSHAN KUMAR CHAUDHARY
import type { ComputeSchedulingDryRunView } from '@servix/types';
import type { SubmitComputeWorkloadInput } from '@servix/validation';
import { useMutation } from '@tanstack/react-query';
import { useServerApi } from '@/lib/use-server-api';

export function useDryRunScheduler() {
  const { api: sApi } = useServerApi();
  return useMutation({
    mutationFn: (input: SubmitComputeWorkloadInput) =>
      sApi<ComputeSchedulingDryRunView>('/compute/scheduler/dry-run', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
  });
}
