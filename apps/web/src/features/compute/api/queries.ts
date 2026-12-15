// Author: RAUSHAN KUMAR CHAUDHARY
import type {
  ComputeAdapterCatalogItemView,
  ComputeAggregatePoolView,
  ComputeCapacityBreakdown,
  ComputeContributionPolicyView,
  ComputeCooperationSummaryView,
  ComputeDiagnosticRunView,
  ComputeImagePullStatusView,
  ComputeMigrationView,
  ComputeNodeHardwareInventory,
  ComputeOverloadStatusView,
  ComputePeerGrantView,
  ComputePerformanceComparisonView,
  ComputeProtectionEventView,
  ComputeProtectionStatusView,
  ComputeRegisteredServiceView,
  ComputeReservationView,
  ComputeSchedulerConfigView,
  ComputeStragglerAlertView,
  ComputeWorkloadBatchView,
  ComputeWorkloadPlanView,
  ComputeWorkloadView,
} from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { useActiveServer } from '@/features/connect/active-server-context';
import { api } from '@/lib/api';
import { LIVE, qk } from '@/lib/query-keys';
import { useServerApi } from '@/lib/use-server-api';

/** Aggregate resource pool visible to the local installation (always local-origin). */
export function useComputePool(enabled = true) {
  return useQuery({
    queryKey: qk.compute.pool,
    enabled,
    queryFn: () => api<ComputeAggregatePoolView>('/compute/pool'),
    refetchInterval: LIVE,
  });
}

export function useComputeInventory(enabled = true) {
  const { activeId } = useActiveServer();
  const { api: sApi } = useServerApi();
  return useQuery({
    queryKey: qk.scoped(activeId, qk.compute.inventory),
    queryFn: () => sApi<ComputeNodeHardwareInventory>('/compute/inventory'),
    enabled,
    refetchInterval: LIVE,
  });
}

export function useComputePolicy(enabled = true) {
  const { activeId } = useActiveServer();
  const { api: sApi } = useServerApi();
  return useQuery({
    queryKey: qk.scoped(activeId, qk.compute.policy),
    queryFn: () =>
      sApi<{ policy: ComputeContributionPolicyView; capacity: ComputeCapacityBreakdown }>('/compute/policy'),
    enabled,
    refetchInterval: LIVE,
  });
}

export function useComputePeerGrants(enabled = true) {
  const { activeId } = useActiveServer();
  const { api: sApi } = useServerApi();
  return useQuery({
    queryKey: qk.scoped(activeId, qk.compute.peerGrants),
    queryFn: () => sApi<ComputePeerGrantView[]>('/compute/peer-grants'),
    enabled,
  });
}

export function useComputeProtection(enabled = true) {
  const { activeId } = useActiveServer();
  const { api: sApi } = useServerApi();
  return useQuery({
    queryKey: qk.scoped(activeId, qk.compute.protection),
    queryFn: () => sApi<ComputeProtectionStatusView>('/compute/protection'),
    enabled,
    refetchInterval: 10_000,
  });
}

export function useComputeProtectionEvents(limit = 50, enabled = true) {
  const { activeId } = useActiveServer();
  const { api: sApi } = useServerApi();
  return useQuery({
    queryKey: qk.scoped(activeId, qk.compute.protectionEvents(limit)),
    queryFn: () => sApi<ComputeProtectionEventView[]>(`/compute/protection/events?limit=${limit}`),
    enabled,
    refetchInterval: LIVE,
  });
}

export function useComputeReservations(limit = 50, enabled = true) {
  const { activeId } = useActiveServer();
  const { api: sApi } = useServerApi();
  return useQuery({
    queryKey: qk.scoped(activeId, qk.compute.reservations(limit)),
    queryFn: () => sApi<ComputeReservationView[]>(`/compute/reservations?limit=${limit}`),
    enabled,
    refetchInterval: 10_000,
  });
}

export function useComputeDiagnostics(limit = 50, enabled = true) {
  const { activeId } = useActiveServer();
  const { api: sApi } = useServerApi();
  return useQuery({
    queryKey: qk.scoped(activeId, qk.compute.diagnostics(limit)),
    queryFn: () => sApi<ComputeDiagnosticRunView[]>(`/compute/diagnostics?limit=${limit}`),
    enabled,
    refetchInterval: 10_000,
  });
}

export function useComputeWorkloads(limit = 100, enabled = true) {
  const { activeId } = useActiveServer();
  const { api: sApi } = useServerApi();
  return useQuery({
    queryKey: qk.scoped(activeId, qk.compute.workloads(limit)),
    queryFn: () => sApi<ComputeWorkloadView[]>(`/compute/workloads?limit=${limit}`),
    enabled,
    refetchInterval: 5_000,
  });
}

export function useComputeWorkload(id: string | null) {
  const { activeId } = useActiveServer();
  const { api: sApi } = useServerApi();
  return useQuery({
    queryKey: qk.scoped(activeId, qk.compute.workload(id ?? '')),
    queryFn: () => sApi<ComputeWorkloadView>(`/compute/workloads/${id}`),
    enabled: Boolean(id),
    refetchInterval: 3_000,
  });
}

export function useComputeBatches(limit = 50, enabled = true) {
  const { activeId } = useActiveServer();
  const { api: sApi } = useServerApi();
  return useQuery({
    queryKey: qk.scoped(activeId, qk.compute.batches(limit)),
    queryFn: () => sApi<ComputeWorkloadBatchView[]>(`/compute/batches?limit=${limit}`),
    enabled,
    refetchInterval: 5_000,
  });
}

export function useComputeSchedulerConfig(enabled = true) {
  const { activeId } = useActiveServer();
  const { api: sApi } = useServerApi();
  return useQuery({
    queryKey: qk.scoped(activeId, qk.compute.scheduler),
    queryFn: () => sApi<ComputeSchedulerConfigView>('/compute/scheduler'),
    enabled,
    refetchInterval: LIVE,
  });
}

export function useComputeOverload(enabled = true) {
  const { activeId } = useActiveServer();
  const { api: sApi } = useServerApi();
  return useQuery({
    queryKey: qk.scoped(activeId, qk.compute.overload),
    queryFn: () => sApi<ComputeOverloadStatusView>('/compute/overload'),
    enabled,
    refetchInterval: 10_000,
  });
}

export function useComputeCooperation(enabled = true) {
  const { activeId } = useActiveServer();
  const { api: sApi } = useServerApi();
  return useQuery({
    queryKey: qk.scoped(activeId, qk.compute.cooperation),
    queryFn: () => sApi<ComputeCooperationSummaryView>('/compute/cooperation'),
    enabled,
    refetchInterval: 10_000,
  });
}

export function useComputeImagePulls(enabled = true) {
  const { activeId } = useActiveServer();
  const { api: sApi } = useServerApi();
  return useQuery({
    queryKey: qk.scoped(activeId, qk.compute.imagePulls),
    queryFn: () => sApi<{ pulls: ComputeImagePullStatusView[] }>('/compute/images/pulls'),
    enabled,
    refetchInterval: 3_000,
  });
}

export function useComputeAdapters(enabled = true) {
  const { activeId } = useActiveServer();
  const { api: sApi } = useServerApi();
  return useQuery({
    queryKey: qk.scoped(activeId, qk.compute.adapters),
    queryFn: () => sApi<ComputeAdapterCatalogItemView[]>('/compute/adapters'),
    enabled,
  });
}

export function useComputePlans(limit = 30, enabled = true) {
  const { activeId } = useActiveServer();
  const { api: sApi } = useServerApi();
  return useQuery({
    queryKey: qk.scoped(activeId, qk.compute.plans(limit)),
    queryFn: () => sApi<ComputeWorkloadPlanView[]>(`/compute/plans?limit=${limit}`),
    enabled,
    refetchInterval: 5_000,
  });
}

export function useComputeComparison(enabled = true) {
  const { activeId } = useActiveServer();
  const { api: sApi } = useServerApi();
  return useQuery({
    queryKey: qk.scoped(activeId, qk.compute.comparison),
    queryFn: () => sApi<ComputePerformanceComparisonView>('/compute/comparison'),
    enabled,
    refetchInterval: 10_000,
  });
}

export function useComputeStragglers(enabled = true) {
  const { activeId } = useActiveServer();
  const { api: sApi } = useServerApi();
  return useQuery({
    queryKey: qk.scoped(activeId, qk.compute.stragglers),
    queryFn: () => sApi<ComputeStragglerAlertView[]>('/compute/stragglers'),
    enabled,
    refetchInterval: 10_000,
  });
}

export function useComputeServices(enabled = true) {
  const { activeId } = useActiveServer();
  const { api: sApi } = useServerApi();
  return useQuery({
    queryKey: qk.scoped(activeId, qk.compute.services),
    queryFn: () => sApi<ComputeRegisteredServiceView[]>('/compute/services'),
    enabled,
    refetchInterval: 5_000,
  });
}

export function useComputeMigrations(limit = 50, enabled = true) {
  const { activeId } = useActiveServer();
  const { api: sApi } = useServerApi();
  return useQuery({
    queryKey: qk.scoped(activeId, [...qk.compute.migrations, limit]),
    queryFn: () => sApi<ComputeMigrationView[]>(`/compute/migrations?limit=${limit}`),
    enabled,
    refetchInterval: 5_000,
  });
}
