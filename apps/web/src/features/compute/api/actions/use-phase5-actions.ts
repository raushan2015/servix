// Author: RAUSHAN KUMAR CHAUDHARY
import type {
  ComputeBenchmarkRunView,
  ComputeMigrationDryRunView,
  ComputeMigrationView,
  ComputeRegisteredServiceView,
  ComputeWorkloadPlanView,
} from '@servix/types';
import type {
  LogicalWorkloadSpecInput,
  PlanComputeMigrationInput,
  RegisterComputeServiceInput,
  RunComputeBenchmarkInput,
  ScaleComputeServiceInput,
  UpdateComputeServiceInput,
} from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useActiveServer } from '@/features/connect/active-server-context';
import { qk } from '@/lib/query-keys';
import { useServerApi } from '@/lib/use-server-api';
import { invalidateCompute } from '../invalidate';

export function useDryRunLogicalPlan() {
  const { api: sApi } = useServerApi();
  return useMutation({
    mutationFn: (input: LogicalWorkloadSpecInput) =>
      sApi<ComputeWorkloadPlanView>('/compute/plans/dry-run', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
  });
}

export function useSubmitLogicalPlan() {
  const qc = useQueryClient();
  const { activeId } = useActiveServer();
  const { api: sApi } = useServerApi();
  return useMutation({
    mutationFn: (input: LogicalWorkloadSpecInput) =>
      sApi<ComputeWorkloadPlanView>('/compute/plans', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: () => invalidateCompute(qc, activeId),
  });
}

export function useReplanLogicalPlan() {
  const qc = useQueryClient();
  const { activeId } = useActiveServer();
  const { api: sApi } = useServerApi();
  return useMutation({
    mutationFn: (planId: string) =>
      sApi<{ reassignedCount: number; reason: string }>(`/compute/plans/${planId}/replan`, {
        method: 'POST',
        body: '{}',
      }),
    onSuccess: () => invalidateCompute(qc, activeId),
  });
}

export function useCancelLogicalPlan() {
  const qc = useQueryClient();
  const { activeId } = useActiveServer();
  const { api: sApi } = useServerApi();
  return useMutation({
    mutationFn: (planId: string) =>
      sApi<ComputeWorkloadPlanView>(`/compute/plans/${planId}/cancel`, {
        method: 'POST',
        body: '{}',
      }),
    onSuccess: () => invalidateCompute(qc, activeId),
  });
}

export function useRunComputeBenchmark() {
  const qc = useQueryClient();
  const { activeId } = useActiveServer();
  const { api: sApi } = useServerApi();
  return useMutation({
    mutationFn: (input: RunComputeBenchmarkInput) =>
      sApi<ComputeBenchmarkRunView>('/compute/benchmarks/run', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: () => invalidateCompute(qc, activeId),
  });
}

export function useRegisterComputeService() {
  const qc = useQueryClient();
  const { activeId } = useActiveServer();
  const { api: sApi } = useServerApi();
  return useMutation({
    mutationFn: (input: RegisterComputeServiceInput) =>
      sApi<ComputeRegisteredServiceView>('/compute/services', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: () => invalidateCompute(qc, activeId),
  });
}

export function useUpdateComputeService() {
  const qc = useQueryClient();
  const { activeId } = useActiveServer();
  const { api: sApi } = useServerApi();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateComputeServiceInput }) =>
      sApi<ComputeRegisteredServiceView>(`/compute/services/${id}`, {
        method: 'PUT',
        body: JSON.stringify(input),
      }),
    onSuccess: () => invalidateCompute(qc, activeId),
  });
}

export function useScaleComputeService() {
  const qc = useQueryClient();
  const { activeId } = useActiveServer();
  const { api: sApi } = useServerApi();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: ScaleComputeServiceInput }) =>
      sApi<ComputeRegisteredServiceView>(`/compute/services/${id}/scale`, {
        requiresStepUp: true,
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: () => invalidateCompute(qc, activeId),
  });
}

export function useRouteServiceTest() {
  const qc = useQueryClient();
  const { activeId } = useActiveServer();
  const { api: sApi } = useServerApi();
  return useMutation({
    mutationFn: ({ id, path = '/health' }: { id: string; path?: string }) =>
      sApi<{ routedReplicaId: string; installationId: string; isLocal: boolean; statusCode: number; latencyMs: number; body: unknown }>(
        `/compute/services/${id}/route-test`,
        {
          method: 'POST',
          body: JSON.stringify({ path, method: 'GET' }),
        },
      ),
    onSuccess: () => invalidateCompute(qc, activeId),
  });
}

export function useDryRunMigration() {
  const { api: sApi } = useServerApi();
  return useMutation({
    mutationFn: (input: PlanComputeMigrationInput) =>
      sApi<ComputeMigrationDryRunView>('/compute/migrations/dry-run', {
        method: 'POST',
        body: JSON.stringify(input),
      }),
  });
}

export function useExecuteMigration() {
  const qc = useQueryClient();
  const { activeId } = useActiveServer();
  const { api: sApi } = useServerApi();
  return useMutation({
    mutationFn: (input: PlanComputeMigrationInput) =>
      sApi<ComputeMigrationView>('/compute/migrations', {
        requiresStepUp: true,
        method: 'POST',
        body: JSON.stringify(input),
      }),
    onSuccess: async (_, input) => {
      if (input.targetKind === 'container') await qc.invalidateQueries({ queryKey: qk.scoped(activeId, qk.docker.containers) });
      await invalidateCompute(qc, activeId);
    },
  });
}

export function useCancelMigration() {
  const qc = useQueryClient();
  const { activeId } = useActiveServer();
  const { api: sApi } = useServerApi();
  return useMutation({
    mutationFn: (id: string) =>
      sApi<ComputeMigrationView>(`/compute/migrations/${id}/cancel`, {
        method: 'POST',
        body: '{}',
      }),
    onSuccess: () => invalidateCompute(qc, activeId),
  });
}
