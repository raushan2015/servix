// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import type { HealthCheckResult } from '@servix/types';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';

/** Health Check — probes the service and its dependencies now. */
export function useHealthCheck() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (key: string) => api<HealthCheckResult>(`/systems/services/${key}/health-check`, { method: 'POST' }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['systems'] }),
  });
}
