// Author: RAUSHAN KUMAR CHAUDHARY
import type { ResourcePolicy } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { qk } from '@/lib/query-keys';
import { useServerApi } from '@/lib/use-server-api';

export function useSaveResourcePolicy() {
  const qc = useQueryClient();
  const { api } = useServerApi();
  return useMutation({
    mutationFn: (policy: ResourcePolicy) => api<ResourcePolicy>('/server/resource-manager', {
      method: 'POST', body: JSON.stringify(policy), requiresStepUp: true,
    }),
    onSettled: () => qc.invalidateQueries({ queryKey: qk.compute.resources }),
  });
}
