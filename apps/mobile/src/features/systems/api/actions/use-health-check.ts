// Author: RAUSHAN KUMAR CHAUDHARY
import type { HealthCheckResult } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { serverApi } from '@/lib/api';
import { qk } from '@/lib/query-keys';

export function useHealthCheck(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (key: string) =>
      serverApi<HealthCheckResult>(serverId, `/systems/services/${key}/health-check`, {
        method: 'POST',
      }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: qk(serverId).systems.all }),
  });
}
