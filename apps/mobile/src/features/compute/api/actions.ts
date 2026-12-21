// Author: RAUSHAN KUMAR CHAUDHARY
import type {
  ComputeContributionPolicyView,
  ComputeDiagnosticRunView,
  ComputeMigrationView,
  ComputeRegisteredServiceView,
  ComputeReservationView,
  ComputeSchedulerConfigView,
  ComputeWorkloadPlanView,
  ComputeWorkloadView,
} from '@servix/types';
import type {
  LogicalWorkloadSpecInput,
  PlanComputeMigrationInput,
  RunComputeDiagnosticInput,
  ScaleComputeServiceInput,
  SubmitComputeWorkloadInput,
  ToggleResourceSharingInput,
  UpdateComputePolicyInput,
  UpdateComputeSchedulerConfigInput,
} from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { qk } from '@/lib/query-keys';
import { useMobileServerApi } from '@/lib/use-server-api';

export function useMobileUpdateComputePolicy(serverId: string) {
  const qc = useQueryClient();
  const { scopeId, api } = useMobileServerApi(serverId);
  return useMutation({
    mutationFn: (body: UpdateComputePolicyInput) =>
      api<ComputeContributionPolicyView>('/compute/policy', {
        requiresStepUp: true,
        method: 'PUT',
        body: JSON.stringify(body),
        remoteActionLabel: 'Update Compute Contribution Policy',
      }),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: qk(serverId).compute.pool }),
        qc.invalidateQueries({ queryKey: qk(scopeId).compute.all }),
      ]);
    },
  });
}

export function useMobileEmergencyStopCompute(serverId: string) {
  const qc = useQueryClient();
  const { scopeId, api } = useMobileServerApi(serverId);
  return useMutation({
    mutationFn: (reason: string) =>
      api<{ policy: ComputeContributionPolicyView; terminatedCount: number }>('/compute/emergency-stop', {
        method: 'POST',
        body: JSON.stringify({ reason }),
        remoteActionLabel: 'Activate Compute Emergency Stop',
      }),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: qk(serverId).compute.pool }),
        qc.invalidateQueries({ queryKey: qk(scopeId).compute.all }),
      ]);
    },
  });
}

export function useMobileClearEmergencyStopCompute(serverId: string) {
  const qc = useQueryClient();
  const { scopeId, api } = useMobileServerApi(serverId);
  return useMutation({
    mutationFn: () =>
      api<ComputeContributionPolicyView>('/compute/emergency-stop/clear', {
        method: 'POST',
        body: '{}',
        remoteActionLabel: 'Clear Compute Emergency Stop',
      }),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: qk(serverId).compute.pool }),
        qc.invalidateQueries({ queryKey: qk(scopeId).compute.all }),
      ]);
    },
  });
}

export function useMobileReleaseComputeReservation(serverId: string) {
  const qc = useQueryClient();
  const { scopeId, api } = useMobileServerApi(serverId);
  return useMutation({
    mutationFn: (id: string) =>
      api<ComputeReservationView>(`/compute/reservations/${encodeURIComponent(id)}/release`, {
        method: 'POST',
        body: '{}',
        remoteActionLabel: 'Release Compute Reservation',
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk(scopeId).compute.all }),
  });
}

export function useMobileRunComputeDiagnostic(serverId: string) {
  const qc = useQueryClient();
  const { scopeId, api } = useMobileServerApi(serverId);
  return useMutation({
    mutationFn: (body: RunComputeDiagnosticInput) =>
      api<ComputeDiagnosticRunView>('/compute/diagnostics/run', {
        method: 'POST',
        body: JSON.stringify(body),
        remoteActionLabel: `Run Compute Diagnostic (${body.template})`,
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk(scopeId).compute.all }),
  });
}

export function useMobileSubmitComputeWorkload(serverId: string) {
  const qc = useQueryClient();
  const { scopeId, api } = useMobileServerApi(serverId);
  return useMutation({
    mutationFn: (body: SubmitComputeWorkloadInput) =>
      api<ComputeWorkloadView>('/compute/workloads', {
        method: 'POST',
        body: JSON.stringify(body),
        remoteActionLabel: `Submit Compute Workload (${body.name})`,
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk(scopeId).compute.all }),
  });
}

export function useMobileCancelComputeWorkload(serverId: string) {
  const qc = useQueryClient();
  const { scopeId, api } = useMobileServerApi(serverId);
  return useMutation({
    mutationFn: (id: string) =>
      api<ComputeWorkloadView>(`/compute/workloads/${encodeURIComponent(id)}/cancel`, {
        method: 'POST',
        body: '{}',
        remoteActionLabel: 'Cancel Compute Workload',
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk(scopeId).compute.all }),
  });
}

export function useMobileUpdateComputeScheduler(serverId: string) {
  const qc = useQueryClient();
  const { scopeId, api } = useMobileServerApi(serverId);
  return useMutation({
    mutationFn: (body: UpdateComputeSchedulerConfigInput) =>
      api<ComputeSchedulerConfigView>('/compute/scheduler', {
        method: 'PUT',
        body: JSON.stringify(body),
        remoteActionLabel: 'Update Compute Scheduler Config',
      }),
    onSettled: () => qc.invalidateQueries({ queryKey: qk(scopeId).compute.all }),
  });
}

export function useMobileRebalanceCompute(serverId: string) {
  const qc = useQueryClient();
  const { scopeId, api } = useMobileServerApi(serverId);
  return useMutation({
    mutationFn: () =>
      api<{ dispatchedLocal: number; dispatchedRemote: number; deferred: number }>('/compute/scheduler/rebalance', {
        method: 'POST',
        body: '{}',
        remoteActionLabel: 'Rebalance Compute Queue',
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk(scopeId).compute.all }),
  });
}

export function useMobileToggleResourceSharing(serverId: string) {
  const qc = useQueryClient();
  const { scopeId, api } = useMobileServerApi(serverId);
  return useMutation({
    mutationFn: (body: ToggleResourceSharingInput) =>
      api<ComputeSchedulerConfigView>('/compute/sharing', {
        requiresStepUp: true,
        method: 'PUT',
        body: JSON.stringify(body),
        remoteActionLabel: body.resourceSharingEnabled ? 'Enable Compute Resource Sharing' : 'Disable Compute Resource Sharing',
      }),
    onSettled: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: qk(serverId).compute.pool }),
        qc.invalidateQueries({ queryKey: qk(scopeId).compute.all }),
      ]);
    },
  });
}

export function useMobileSubmitLogicalPlan(serverId: string) {
  const qc = useQueryClient();
  const { scopeId, api } = useMobileServerApi(serverId);
  return useMutation({
    mutationFn: (body: LogicalWorkloadSpecInput) =>
      api<ComputeWorkloadPlanView>('/compute/plans', {
        method: 'POST',
        body: JSON.stringify(body),
        remoteActionLabel: `Plan & Split Workload (${body.name})`,
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk(scopeId).compute.all }),
  });
}

export function useMobileScaleComputeService(serverId: string) {
  const qc = useQueryClient();
  const { scopeId, api } = useMobileServerApi(serverId);
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: ScaleComputeServiceInput }) =>
      api<ComputeRegisteredServiceView>(`/compute/services/${encodeURIComponent(id)}/scale`, {
        requiresStepUp: true,
        method: 'POST',
        body: JSON.stringify(input),
        remoteActionLabel: 'Scale Replicated Service',
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk(scopeId).compute.all }),
  });
}

export function useMobileCancelLogicalPlan(serverId: string) {
  const qc = useQueryClient();
  const { scopeId, api } = useMobileServerApi(serverId);
  return useMutation({
    mutationFn: (id: string) =>
      api<ComputeWorkloadPlanView>(`/compute/plans/${encodeURIComponent(id)}/cancel`, {
        method: 'POST',
        body: '{}',
        remoteActionLabel: 'Cancel Logical Workload Plan',
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk(scopeId).compute.all }),
  });
}

export function useMobileExecuteMigration(serverId: string) {
  const qc = useQueryClient();
  const { scopeId, api } = useMobileServerApi(serverId);
  return useMutation({
    mutationFn: (input: PlanComputeMigrationInput) =>
      api<ComputeMigrationView>('/compute/migrations', {
        requiresStepUp: true,
        method: 'POST',
        body: JSON.stringify(input),
        remoteActionLabel: 'Migrate Supported Workload',
      }),
    onSuccess: async (_, input) => {
      if (input.targetKind === 'container') await qc.invalidateQueries({ queryKey: qk(scopeId).docker.containers });
      await qc.invalidateQueries({ queryKey: qk(scopeId).compute.all });
    },
  });
}

export function useMobileCancelMigration(serverId: string) {
  const qc = useQueryClient();
  const { scopeId, api } = useMobileServerApi(serverId);
  return useMutation({
    mutationFn: (id: string) =>
      api<ComputeMigrationView>(`/compute/migrations/${encodeURIComponent(id)}/cancel`, {
        method: 'POST',
        body: '{}',
        remoteActionLabel: 'Cancel Workload Migration',
      }),
    onSuccess: () => qc.invalidateQueries({ queryKey: qk(scopeId).compute.all }),
  });
}
