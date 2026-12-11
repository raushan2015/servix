import type {
  ComputeContributionPolicyView,
  ComputeDiagnosticRunView,
  ComputeReservationView,
} from '@servix/types';
import type { RunComputeDiagnosticInput, UpdateComputePolicyInput } from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { qk } from '@/lib/query-keys';
import { useMobileServerApi } from '@/lib/use-server-api';

export function useMobileUpdateComputePolicy(serverId: string) {
  const qc = useQueryClient();
  const { scopeId, api } = useMobileServerApi(serverId);
  return useMutation({
    mutationFn: (body: UpdateComputePolicyInput) =>
      api<ComputeContributionPolicyView>('/compute/policy', {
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
