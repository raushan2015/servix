// Author: RAUSHAN KUMAR CHAUDHARY
import type { ComputePeerGrantView } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { qk } from '@/lib/query-keys';
import { useMobileServerApi } from '@/lib/use-server-api';
import type { UpsertComputePeerGrantInput } from '@servix/validation';

export function useChangeAccess(serverId: string) {
  const qc = useQueryClient();
  const { scopeId, api } = useMobileServerApi(serverId);
  return useMutation({
    mutationFn: ({ peerId, body }: { peerId: string; body: UpsertComputePeerGrantInput }) => {
      return api<ComputePeerGrantView>(`/compute/peer-grants/${encodeURIComponent(peerId)}`, {
        method: 'PUT', body: JSON.stringify(body), requiresStepUp: true,
      });
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: qk(scopeId).compute.all }),
  });
}
