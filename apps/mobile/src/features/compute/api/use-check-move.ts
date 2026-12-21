// Author: RAUSHAN KUMAR CHAUDHARY
import type { ComputeMigrationDryRunView } from '@servix/types';
import type { PlanComputeMigrationInput } from '@servix/validation';
import { useMutation } from '@tanstack/react-query';
import { useMobileServerApi } from '@/lib/use-server-api';

export function useCheckMove(serverId: string) {
  const { api } = useMobileServerApi(serverId);
  return useMutation({
    mutationFn: (body: PlanComputeMigrationInput) =>
      api<ComputeMigrationDryRunView>('/compute/migrations/dry-run', { method: 'POST', body: JSON.stringify(body) }),
  });
}
