import type {
  ComputeAggregatePoolView,
  ComputeCapacityBreakdown,
  ComputeContributionPolicyView,
  ComputeDiagnosticRunView,
  ComputeProtectionEventView,
  ComputeProtectionStatusView,
  ComputeReservationView,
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
