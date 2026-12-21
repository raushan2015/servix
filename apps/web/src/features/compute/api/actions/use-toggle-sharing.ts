// Author: RAUSHAN KUMAR CHAUDHARY
import type { ComputeSchedulerConfigView } from '@servix/types';
import type { ToggleResourceSharingInput } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useActiveServer } from '@/features/connect/active-server-context';
import { useServerApi } from '@/lib/use-server-api';
import { invalidateCompute } from '../invalidate';

export function useToggleResourceSharing() {
  const qc = useQueryClient();
  const { activeId } = useActiveServer();
  const { api: sApi } = useServerApi();
  return useMutation({
    mutationFn: (input: ToggleResourceSharingInput) =>
      sApi<ComputeSchedulerConfigView>('/compute/sharing', {
        requiresStepUp: true,
        method: 'PUT',
        body: JSON.stringify(input),
      }),
    onSettled: () => invalidateCompute(qc, activeId),
  });
}
