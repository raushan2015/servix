// Author: RAUSHAN KUMAR CHAUDHARY
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { serverApi } from '@/lib/api';
import { qk } from '@/lib/query-keys';

export function useRestartService(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (key: string) =>
      serverApi<{ ok: true; container: string; self: boolean }>(
        serverId,
        `/systems/services/${key}/restart`,
        { method: 'POST' },
      ),
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk(serverId).systems.all }),
  });
}
