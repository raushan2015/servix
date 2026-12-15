// Author: RAUSHAN KUMAR CHAUDHARY
import type { ComputeContributionPolicyView } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useActiveServer } from '@/features/connect/active-server-context';
import { useServerApi } from '@/lib/use-server-api';
import { invalidateCompute } from '../invalidate';

export function useEmergencyStopCompute() {
  const qc = useQueryClient();
  const { activeId } = useActiveServer();
  const { api: sApi } = useServerApi();
  return useMutation({
    mutationFn: (reason: string) =>
      sApi<{ policy: ComputeContributionPolicyView; terminatedCount: number }>('/compute/emergency-stop', {
        method: 'POST',
        body: JSON.stringify({ reason }),
        remoteActionLabel: 'Activate Compute Emergency Stop',
      }),
    onSuccess: () => invalidateCompute(qc, activeId),
  });
}
