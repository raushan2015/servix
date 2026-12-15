// Author: RAUSHAN KUMAR CHAUDHARY
import type { ConnectPeerView, ConnectScope } from '@servix/types';
import { useQueryClient } from '@tanstack/react-query';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { RemoteConfirmSheet } from '@/features/connect/components/remote-confirm-sheet';
import { useConnectPeers } from '@/features/connect/api/queries';
import { hasPermission, useMe } from '@/features/profile/api/queries';
import { registerMobileRemoteTarget } from '@/lib/remote-confirm';
import { scopedServerId } from '@/lib/server-aware-api';
import type { SavedServer } from '@/lib/servers';

interface ServerContextValue {
  serverId: string;
  server: SavedServer;
  activePeerId: string | null;
  activePeer: ConnectPeerView | null;
  peerLookupError: boolean;
  peerStatusLabel: string | null;
  isRemotePeer: boolean;
  effectiveServerKey: string;
  trustedPeers: ConnectPeerView[];
  hasScope: (scope: ConnectScope) => boolean;
  setActivePeerId: (peerId: string | null) => void;
  clearPeerCache: (peerId: string) => void;
}

const ServerContext = createContext<ServerContextValue | null>(null);

export function ServerProvider({
  server,
  children,
}: {
  server: SavedServer;
  children: ReactNode;
}) {
  const qc = useQueryClient();
  const [activePeerId, setRawPeerId] = useState<string | null>(null);
  const meQuery = useMe(server.id);
  const canFetchPeers =
    hasPermission(meQuery.data, 'connect:read') || hasPermission(meQuery.data, 'server:read');
  const peersQuery = useConnectPeers(server.id, canFetchPeers);

  const allPeers = peersQuery.data ?? [];
  const trustedPeers = useMemo(
    () => allPeers.filter((p) => p.trustStatus === 'trusted'),
    [allPeers],
  );

  const anyPeerMatch = useMemo(
    () => (activePeerId ? allPeers.find((p) => p.id === activePeerId) ?? null : null),
    [activePeerId, allPeers],
  );

  const activePeer = useMemo(
    () => (activePeerId ? trustedPeers.find((p) => p.id === activePeerId) ?? null : null),
    [activePeerId, trustedPeers],
  );

  // Never silently revert an active peer back to the local server on lookup error or missing list entry.
  const resolvedPeerId = activePeerId;

  const peerStatusLabel = useMemo(() => {
    if (!resolvedPeerId || activePeer) return activePeer?.availabilityStatus ?? null;
    if (peersQuery.isLoading) return 'reconnecting';
    if (peersQuery.isError) return 'error';
    if (anyPeerMatch?.trustStatus === 'revoked') return 'revoked';
    return 'offline';
  }, [activePeer, anyPeerMatch, peersQuery.isError, peersQuery.isLoading, resolvedPeerId]);

  const setActivePeerId = useCallback(
    (nextPeerId: string | null) => {
      if (activePeerId && activePeerId !== nextPeerId) {
        void qc.cancelQueries({ queryKey: [scopedServerId(server.id, activePeerId)] });
      }
      setRawPeerId(nextPeerId);
      if (nextPeerId) {
        void qc.invalidateQueries({ queryKey: [scopedServerId(server.id, nextPeerId)] });
      }
    },
    [activePeerId, qc, server.id],
  );

  const clearPeerCache = useCallback(
    (peerId: string) => {
      qc.removeQueries({ queryKey: [scopedServerId(server.id, peerId)] });
      if (activePeerId === peerId) setRawPeerId(null);
    },
    [activePeerId, qc, server.id],
  );

  const hasScope = useCallback(
    (scope: ConnectScope) => {
      if (!resolvedPeerId) return true;
      if (!activePeer || activePeer.availabilityStatus !== 'online') return false;
      if (!activePeer.supportsRemoteAdmin && !scope.endsWith(':read')) return false;
      return activePeer.outboundPermissions.includes(scope);
    },
    [activePeer, resolvedPeerId],
  );

  const value = useMemo<ServerContextValue>(
    () => ({
      serverId: server.id,
      server,
      activePeerId: resolvedPeerId,
      activePeer,
      peerLookupError: peersQuery.isError,
      peerStatusLabel,
      isRemotePeer: Boolean(resolvedPeerId),
      effectiveServerKey: scopedServerId(server.id, resolvedPeerId),
      trustedPeers,
      hasScope,
      setActivePeerId,
      clearPeerCache,
    }),
    [
      server,
      resolvedPeerId,
      activePeer,
      peersQuery.isError,
      peerStatusLabel,
      trustedPeers,
      hasScope,
      setActivePeerId,
      clearPeerCache,
    ],
  );

  useEffect(() => {
    if (!resolvedPeerId || !activePeer) return;
    registerMobileRemoteTarget(scopedServerId(server.id, resolvedPeerId), {
      id: activePeer.id,
      installationId: activePeer.peerInstallationId,
      name: activePeer.displayName,
      fingerprint: activePeer.fingerprint,
      roleLabel: activePeer.roleLabel,
      customRoleLabel: activePeer.customRoleLabel,
      supportsRemoteAdmin: activePeer.supportsRemoteAdmin,
    });
  }, [activePeer, resolvedPeerId, server.id]);

  return (
    <ServerContext.Provider value={value}>
      {children}
      <RemoteConfirmSheet />
    </ServerContext.Provider>
  );
}

export function useOptionalCurrentServer(): ServerContextValue | null {
  return useContext(ServerContext);
}

export function useCurrentServer(): ServerContextValue {
  const ctx = useContext(ServerContext);
  if (!ctx) {
    throw new Error('useCurrentServer must be used within a ServerProvider');
  }
  return ctx;
}
