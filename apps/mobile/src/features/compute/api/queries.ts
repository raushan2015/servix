// Author: RAUSHAN KUMAR CHAUDHARY
import type {
  ComputeAggregatePoolView,
  ComputeCapacityBreakdown,
  ComputeContributionPolicyView,
  ComputeCooperationSummaryView,
  ComputeDiagnosticRunView,
  ComputeImagePullStatusView,
  ComputeMigrationView,
  ComputePeerGrantView,
  ComputePerformanceComparisonView,
  ComputeProtectionEventView,
  ComputeProtectionStatusView,
  ComputeRegisteredServiceView,
  ComputeReservationView,
  ComputeSchedulerConfigView,
  ComputeWorkloadBatchView,
  ComputeWorkloadPlanView,
  ComputeWorkloadView,
} from '@servix/types';
import { useQuery } from '@tanstack/react-query';
import { serverApi } from '@/lib/api';
import { LIVE, qk } from '@/lib/query-keys';
import { useMobileServerApi } from '@/lib/use-server-api';

export function useMobileComputePool(serverId: string, enabled = true) {
  return useQuery({
    queryKey: qk(serverId).compute.pool,
    queryFn: () => serverApi<ComputeAggregatePoolView>(serverId, '/compute/pool'),
    enabled: Boolean(serverId) && enabled,
    refetchInterval: LIVE,
  });
}

export function useMobileComputePolicy(serverId: string, enabled = true) {
  const { scopeId, api, can } = useMobileServerApi(serverId);
  return useQuery({
    queryKey: qk(scopeId).compute.policy,
    queryFn: () =>
      api<{ policy: ComputeContributionPolicyView; capacity: ComputeCapacityBreakdown }>('/compute/policy'),
    enabled: Boolean(serverId) && enabled && can('compute:policy:read'),
    refetchInterval: LIVE,
  });
}

export function useMobileComputeProtection(serverId: string, enabled = true) {
  const { scopeId, api, can } = useMobileServerApi(serverId);
  return useQuery({
    queryKey: qk(scopeId).compute.protection,
    queryFn: () => api<ComputeProtectionStatusView>('/compute/protection'),
    enabled: Boolean(serverId) && enabled && can('compute:protection:read'),
    refetchInterval: 10_000,
  });
}

export function useMobileComputeProtectionEvents(serverId: string, limit = 50, enabled = true) {
  const { scopeId, api, can } = useMobileServerApi(serverId);
  return useQuery({
    queryKey: qk(scopeId).compute.protectionEvents(limit),
    queryFn: () => api<ComputeProtectionEventView[]>(`/compute/protection/events?limit=${limit}`),
    enabled: Boolean(serverId) && enabled && can('compute:protection:read'),
    refetchInterval: LIVE,
  });
}

export function useMobileComputeReservations(serverId: string, limit = 50, enabled = true) {
  const { scopeId, api, can } = useMobileServerApi(serverId);
  return useQuery({
    queryKey: qk(scopeId).compute.reservations(limit),
    queryFn: () => api<ComputeReservationView[]>(`/compute/reservations?limit=${limit}`),
    enabled: Boolean(serverId) && enabled && can('compute:reservations:read'),
    refetchInterval: 10_000,
  });
}

export function useMobileComputeDiagnostics(serverId: string, limit = 50, enabled = true) {
  const { scopeId, api, can } = useMobileServerApi(serverId);
  return useQuery({
    queryKey: qk(scopeId).compute.diagnostics(limit),
    queryFn: () => api<ComputeDiagnosticRunView[]>(`/compute/diagnostics?limit=${limit}`),
    enabled: Boolean(serverId) && enabled && can('compute:diagnostics:run'),
    refetchInterval: 10_000,
  });
}

export function useMobileComputeWorkloads(serverId: string, limit = 50, enabled = true) {
  const { scopeId, api, can } = useMobileServerApi(serverId);
  return useQuery({
    queryKey: qk(scopeId).compute.workloads(limit),
    queryFn: () => api<ComputeWorkloadView[]>(`/compute/workloads?limit=${limit}`),
    enabled: Boolean(serverId) && enabled && can('compute:workloads:read'),
    refetchInterval: 5_000,
  });
}

export function useMobileComputeBatches(serverId: string, limit = 20, enabled = true) {
  const { scopeId, api, can } = useMobileServerApi(serverId);
  return useQuery({
    queryKey: qk(scopeId).compute.batches(limit),
    queryFn: () => api<ComputeWorkloadBatchView[]>(`/compute/batches?limit=${limit}`),
    enabled: Boolean(serverId) && enabled && can('compute:workloads:read'),
    refetchInterval: 10_000,
  });
}

export function useMobileComputeScheduler(serverId: string, enabled = true) {
  const { scopeId, api, can } = useMobileServerApi(serverId);
  return useQuery({
    queryKey: qk(scopeId).compute.scheduler,
    queryFn: () => api<ComputeSchedulerConfigView>('/compute/scheduler'),
    enabled: Boolean(serverId) && enabled && can('compute:assistance:monitor'),
    refetchInterval: LIVE,
  });
}

export function useMobileComputeCooperation(serverId: string, enabled = true) {
  const { scopeId, api, can } = useMobileServerApi(serverId);
  return useQuery({
    queryKey: qk(scopeId).compute.cooperation,
    queryFn: () => api<ComputeCooperationSummaryView>('/compute/cooperation'),
    enabled: Boolean(serverId) && enabled && can('compute:assistance:monitor'),
    refetchInterval: 10_000,
  });
}

export function useMobileComputeImagePulls(serverId: string, enabled = true) {
  const { scopeId, api, can } = useMobileServerApi(serverId);
  return useQuery({
    queryKey: qk(scopeId).compute.imagePulls,
    queryFn: () => api<{ pulls: ComputeImagePullStatusView[] }>('/compute/images/pulls'),
    enabled: Boolean(serverId) && enabled && can('compute:workloads:read'),
    refetchInterval: 3_000,
  });
}

export function useMobileComputePlans(serverId: string, limit = 20, enabled = true) {
  const { scopeId, api, can } = useMobileServerApi(serverId);
  return useQuery({
    queryKey: qk(scopeId).compute.plans(limit),
    queryFn: () => api<ComputeWorkloadPlanView[]>(`/compute/plans?limit=${limit}`),
    enabled: Boolean(serverId) && enabled && can('compute:workloads:read'),
    refetchInterval: 5_000,
  });
}

export function useMobileComputeComparison(serverId: string, enabled = true) {
  const { scopeId, api, can } = useMobileServerApi(serverId);
  return useQuery({
    queryKey: qk(scopeId).compute.comparison,
    queryFn: () => api<ComputePerformanceComparisonView>('/compute/comparison'),
    enabled: Boolean(serverId) && enabled && can('compute:assistance:monitor'),
    refetchInterval: 10_000,
  });
}

export function useMobileComputeServices(serverId: string, enabled = true) {
  const { scopeId, api, can } = useMobileServerApi(serverId);
  return useQuery({
    queryKey: qk(scopeId).compute.services,
    queryFn: () => api<ComputeRegisteredServiceView[]>('/compute/services'),
    enabled: Boolean(serverId) && enabled && can('compute:workloads:read'),
    refetchInterval: 5_000,
  });
}

export function useMobileComputeMigrations(serverId: string, limit = 20, enabled = true) {
  const { scopeId, api, can } = useMobileServerApi(serverId);
  return useQuery({
    queryKey: qk(scopeId).compute.migrations(limit),
    queryFn: () => api<ComputeMigrationView[]>(`/compute/migrations?limit=${limit}`),
    enabled: Boolean(serverId) && enabled && can('compute:migrations:read'),
    refetchInterval: 5_000,
  });
}

export function useMobileComputeGrants(serverId: string, enabled: boolean) {
  const { scopeId, api } = useMobileServerApi(serverId);
  return useQuery({
    queryKey: qk(scopeId).compute.peerGrants,
    queryFn: () => api<ComputePeerGrantView[]>('/compute/peer-grants'),
    enabled,
  });
}
