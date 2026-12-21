// Author: RAUSHAN KUMAR CHAUDHARY
import type { ComputeWorkloadPlanView } from '@servix/types';
import type { LogicalWorkloadSpecInput } from '@servix/validation';
import { useMutation } from '@tanstack/react-query';
import { useMobileServerApi } from '@/lib/use-server-api';

export function usePreviewPlan(serverId: string) {
  const { api } = useMobileServerApi(serverId);
  return useMutation({
    mutationFn: (body: LogicalWorkloadSpecInput) =>
      api<ComputeWorkloadPlanView>('/compute/plans/dry-run', { method: 'POST', body: JSON.stringify(body) }),
  });
}
