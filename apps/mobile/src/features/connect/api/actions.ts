// Author: RAUSHAN KUMAR CHAUDHARY
import type {
  ConnectDiscoveryResult,
  ConnectIdentityView,
  ConnectPairingCodeView,
  ConnectPeerView,
  ConnectPermissionRequestView,
  ConnectProbeResult,
  ConnectRequestView,
} from '@servix/types';
import type {
  AcceptConnectionRequestInput,
  CreateConnectionRequestInput,
  CreatePermissionRequestInput,
  DecidePermissionRequestInput,
  ProbePeerInput,
  UpdateConnectIdentityInput,
  UpdateConnectPeerInput,
} from '@servix/validation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { serverApi } from '@/lib/api';
import { connectQk } from './queries';

async function invalidateConnect(qc: ReturnType<typeof useQueryClient>, serverId: string) {
  await qc.invalidateQueries({ queryKey: connectQk(serverId).all });
}

export function useUpdateConnectIdentity(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: UpdateConnectIdentityInput) =>
      serverApi<ConnectIdentityView>(serverId, '/connect/identity', {
        method: 'PATCH',
        body: JSON.stringify(body),
      }),
    onSuccess: () => invalidateConnect(qc, serverId),
  });
}

export function useRotateConnectIdentity(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () =>
      serverApi<ConnectIdentityView>(serverId, '/connect/identity/rotate', {
        method: 'POST',
        body: '{}',
      }),
    onSuccess: () => invalidateConnect(qc, serverId),
  });
}

export function useResetConnectIdentity(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () =>
      serverApi<ConnectIdentityView>(serverId, '/connect/identity/reset', {
        method: 'POST',
        body: '{}',
      }),
    onSuccess: () => invalidateConnect(qc, serverId),
  });
}

export function useCreatePairingCode(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () =>
      serverApi<ConnectPairingCodeView>(serverId, '/connect/pairing-code', {
        method: 'POST',
        body: '{}',
      }),
    onSuccess: () => invalidateConnect(qc, serverId),
  });
}

export function useDiscoverServers(serverId: string) {
  return useMutation({
    mutationFn: () =>
      serverApi<ConnectDiscoveryResult>(serverId, '/connect/discover', {
        method: 'POST',
        body: '{}',
      }),
  });
}

export function useProbePeer(serverId: string) {
  return useMutation({
    mutationFn: (body: ProbePeerInput) =>
      serverApi<ConnectProbeResult>(serverId, '/connect/probe', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
  });
}

export function useCreateConnectionRequest(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: CreateConnectionRequestInput) =>
      serverApi<ConnectRequestView>(serverId, '/connect/requests', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    onSuccess: () => invalidateConnect(qc, serverId),
  });
}

export function useCancelConnectionRequest(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      serverApi<ConnectRequestView>(serverId, `/connect/requests/${encodeURIComponent(id)}/cancel`, {
        method: 'POST',
        body: '{}',
      }),
    onSuccess: () => invalidateConnect(qc, serverId),
  });
}

export function useAcceptConnectionRequest(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: { id: string } & AcceptConnectionRequestInput) =>
      serverApi<ConnectPeerView>(serverId, `/connect/requests/${encodeURIComponent(id)}/accept`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    onSuccess: () => invalidateConnect(qc, serverId),
  });
}

export function useRejectConnectionRequest(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      serverApi<ConnectRequestView>(serverId, `/connect/requests/${encodeURIComponent(id)}/reject`, {
        method: 'POST',
        body: '{}',
      }),
    onSuccess: () => invalidateConnect(qc, serverId),
  });
}

export function useUpdateConnectPeer(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: { id: string } & UpdateConnectPeerInput) =>
      serverApi<ConnectPeerView>(serverId, `/connect/peers/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      }),
    onSuccess: () => invalidateConnect(qc, serverId),
  });
}

export function useReconnectConnectPeer(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      serverApi<ConnectPeerView>(serverId, `/connect/peers/${encodeURIComponent(id)}/reconnect`, {
        method: 'POST',
        body: '{}',
      }),
    onSuccess: () => invalidateConnect(qc, serverId),
  });
}

export function useRotatePeerCredentials(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      serverApi<ConnectPeerView>(
        serverId,
        `/connect/peers/${encodeURIComponent(id)}/rotate-credentials`,
        { method: 'POST', body: '{}' },
      ),
    onSuccess: () => invalidateConnect(qc, serverId),
  });
}

export function useRevokeConnectPeer(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      serverApi<ConnectPeerView>(serverId, `/connect/peers/${encodeURIComponent(id)}/revoke`, {
        method: 'POST',
        body: '{}',
      }),
    onSuccess: (_peer, id) => {
      qc.removeQueries({ queryKey: [`${serverId}::peer:${id}`] });
      return invalidateConnect(qc, serverId);
    },
  });
}

export function useCreatePermissionRequest(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ peerId, ...body }: { peerId: string } & CreatePermissionRequestInput) =>
      serverApi<ConnectPermissionRequestView>(
        serverId,
        `/connect/peers/${encodeURIComponent(peerId)}/permission-requests`,
        { method: 'POST', body: JSON.stringify(body) },
      ),
    onSuccess: () => invalidateConnect(qc, serverId),
  });
}

export function useCancelPermissionRequest(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) =>
      serverApi<ConnectPermissionRequestView>(
        serverId,
        `/connect/permission-requests/${encodeURIComponent(id)}/cancel`,
        { method: 'POST', body: '{}' },
      ),
    onSuccess: () => invalidateConnect(qc, serverId),
  });
}

export function useDecidePermissionRequest(serverId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, ...body }: { id: string } & DecidePermissionRequestInput) =>
      serverApi<ConnectPermissionRequestView>(
        serverId,
        `/connect/permission-requests/${encodeURIComponent(id)}/decide`,
        { method: 'POST', body: JSON.stringify(body) },
      ),
    onSuccess: () => invalidateConnect(qc, serverId),
  });
}
