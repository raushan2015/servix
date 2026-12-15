// Author: RAUSHAN KUMAR CHAUDHARY
import type { ComputePeerGrantView } from '@servix/types';
import type { UpsertComputePeerGrantInput } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useActiveServer } from '@/features/connect/active-server-context';
import { useServerApi } from '@/lib/use-server-api';
import { invalidateCompute } from '../invalidate';

export function useUpsertComputePeerGrant() {
  const qc = useQueryClient();
  const { activeId } = useActiveServer();
  const { api: sApi } = useServerApi();
  return useMutation({
    mutationFn: ({ peerId, body }: { peerId: string; body: UpsertComputePeerGrantInput }) =>
      sApi<ComputePeerGrantView>(`/compute/peer-grants/${encodeURIComponent(peerId)}`, {
        method: 'PUT',
        body: JSON.stringify(body),
        requiresStepUp: true,
        remoteActionLabel: 'Update Peer Compute Authorization',
      }),
    onSuccess: () => invalidateCompute(qc, activeId),
  });
}
