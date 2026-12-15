// Author: RAUSHAN KUMAR CHAUDHARY
import type { ComputeContributionPolicyView } from '@servix/types';
import type { UpdateComputePolicyInput } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useActiveServer } from '@/features/connect/active-server-context';
import { useServerApi } from '@/lib/use-server-api';
import { invalidateCompute } from '../invalidate';

export function useUpdateComputePolicy() {
  const qc = useQueryClient();
  const { activeId } = useActiveServer();
  const { api: sApi } = useServerApi();
  return useMutation({
    mutationFn: (body: UpdateComputePolicyInput) =>
      sApi<ComputeContributionPolicyView>('/compute/policy', {
        method: 'PUT',
        body: JSON.stringify(body),
        requiresStepUp: true,
        remoteActionLabel: 'Update Compute Contribution Policy',
      }),
    onSuccess: () => invalidateCompute(qc, activeId),
  });
}
