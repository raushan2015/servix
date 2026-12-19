// Author: RAUSHAN KUMAR CHAUDHARY
import type { CiUpdate, CiView } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { qk } from '@/lib/query-keys';
import { useServerApi } from '@/lib/use-server-api';

export function useSaveBuilds() {
  const qc = useQueryClient();
  const { api } = useServerApi();
  return useMutation({
    mutationFn: (policy: CiUpdate) => api<CiView>('/compute/github-builds', {
      method: 'POST', body: JSON.stringify(policy), requiresStepUp: true,
    }),
    onSuccess: view => { qc.setQueryData(qk.compute.builds, view); },
    onSettled: () => qc.invalidateQueries({ queryKey: qk.compute.builds }),
  });
}
