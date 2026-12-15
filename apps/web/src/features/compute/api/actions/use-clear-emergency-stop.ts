// Author: RAUSHAN KUMAR CHAUDHARY
import type { ComputeContributionPolicyView } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useActiveServer } from '@/features/connect/active-server-context';
import { useServerApi } from '@/lib/use-server-api';
import { invalidateCompute } from '../invalidate';

export function useClearEmergencyStopCompute() {
  const qc = useQueryClient();
  const { activeId } = useActiveServer();
  const { api: sApi } = useServerApi();
  return useMutation({
    mutationFn: () =>
      sApi<ComputeContributionPolicyView>('/compute/emergency-stop/clear', {
        method: 'POST',
        body: JSON.stringify({}),
        requiresStepUp: true,
        remoteActionLabel: 'Clear Compute Emergency Stop',
      }),
    onSuccess: () => invalidateCompute(qc, activeId),
  });
}
