// Author: RAUSHAN KUMAR CHAUDHARY
import type { CiUpdate, CiView } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { qk } from '@/lib/query-keys';
import { useMobileServerApi } from '@/lib/use-server-api';

export function useSaveBuilds(serverId: string) {
  const qc = useQueryClient();
  const { api } = useMobileServerApi(serverId);
  return useMutation({
    mutationFn: (policy: CiUpdate) => api<CiView>('/compute/github-builds', {
      method: 'POST', body: JSON.stringify(policy), requiresStepUp: true,
    }),
    onSuccess: view => { qc.setQueryData(qk(serverId).compute.builds, view); },
    onSettled: () => qc.invalidateQueries({ queryKey: qk(serverId).compute.builds }),
  });
}
