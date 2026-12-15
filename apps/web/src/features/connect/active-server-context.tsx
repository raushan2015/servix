// Author: RAUSHAN KUMAR CHAUDHARY
'use client';

import {
  CONNECT_PROTOCOL_VERSION,
  type ConnectAccessLevel,
  type ConnectAvailabilityStatus,
  type ConnectPeerView,
  type ConnectRoleLabel,
  type ConnectScope,
} from '@servix/types';
import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useMe } from '@/features/profile/api/queries';
import { registerRemoteTargetDescriptor } from '@/lib/remote-confirm';
import { useConnectIdentity, useConnectPeers } from './api/queries';
import { AddServerModal } from './components/add-server-modal';

const STORAGE_KEY = 'servix.connect.activeServerId';

const listeners = new Set<() => void>();
function subscribeActiveId(cb: () => void) {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
}
function readSessionActiveId(): string {
  if (typeof window === 'undefined') return 'local';
  try {
    return window.sessionStorage.getItem(STORAGE_KEY) || 'local';
  } catch {
    return 'local';
  }
}
function writeSessionActiveId(id: string) {
  if (typeof window !== 'undefined') {
    try {
      if (id === 'local') window.sessionStorage.removeItem(STORAGE_KEY);
      else window.sessionStorage.setItem(STORAGE_KEY, id);
    } catch {
      /* ignore storage restrictions */
    }
  }
  for (const fn of listeners) fn();
}

export interface ActiveServerDescriptor {
  id: string;
  installationId: string;
  fingerprint: string | null;
  name: string;
  address: string;
  roleLabel: ConnectRoleLabel | null;
  customRoleLabel: string | null;
  isRemote: boolean;
  online: boolean;
  status: ConnectAvailabilityStatus | 'online';
  compatible: boolean;
  supportsRemoteAdmin: boolean;
  protocolVersion: string;
  accessLevel: ConnectAccessLevel;
  permissions: string[];
  lastSeenAt: string | null;
  latencyMs: number | null;
  lastError: string | null;
}

interface ActiveServerContextValue {
  activeId: string;
  isRemote: boolean;
  canConnectRead: boolean;
  canConnectRequest: boolean;
  canConnectApprove: boolean;
  canConnectManage: boolean;
  canViewRemote: boolean;
  activeServer: ActiveServerDescriptor;
  localServer: ActiveServerDescriptor;
  peers: ConnectPeerView[];
  trustedPeers: ConnectPeerView[];
  hasScope: (scope: ConnectScope) => boolean;
  selectServer: (id: string) => void;
  clearPeerCache: (peerId: string) => void;
  openAddServer: (prefill?: { address?: string; port?: number }) => void;
}

const DEFAULT_LOCAL: ActiveServerDescriptor = {
  id: 'local',
  installationId: 'local',
  fingerprint: null,
  name: 'Local server',
  address: 'This installation',
  roleLabel: null,
  customRoleLabel: null,
  isRemote: false,
  online: true,
  status: 'online',
  compatible: true,
  supportsRemoteAdmin: true,
  protocolVersion: CONNECT_PROTOCOL_VERSION,
  accessLevel: 'full_admin',
  permissions: ['monitoring:read', 'systems:read', 'docker:summary', 'vms:summary', 'services:read'],
  lastSeenAt: null,
  latencyMs: null,
  lastError: null,
};

const ActiveServerCtx = createContext<ActiveServerContextValue>({
  activeId: 'local',
  isRemote: false,
  canConnectRead: false,
  canConnectRequest: false,
  canConnectApprove: false,
  canConnectManage: false,
  canViewRemote: false,
  activeServer: DEFAULT_LOCAL,
  localServer: DEFAULT_LOCAL,
  peers: [],
  trustedPeers: [],
  hasScope: () => true,
  selectServer: () => undefined,
  clearPeerCache: () => undefined,
  openAddServer: () => undefined,
});

export function ActiveServerProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const me = useMe().data;
  const perms = me?.permissions ?? [];
  const canConnectRead = perms.includes('connect:read');
  const canConnectRequest = perms.includes('connect:request');
  const canConnectApprove = perms.includes('connect:approve');
  const canConnectManage = perms.includes('connect:manage');
  const canViewRemote = perms.includes('connect:view_remote') || canConnectRead || perms.includes('server:read');
  const canFetchPeers = canConnectRead || perms.includes('server:read');

  const identityQ = useConnectIdentity(canConnectRead);
  const peersQ = useConnectPeers(canFetchPeers);

  const rawActiveId = useSyncExternalStore(subscribeActiveId, readSessionActiveId, () => 'local');
  const [addModal, setAddModal] = useState<{ open: boolean; address?: string; port?: number }>({ open: false });

  const peers = useMemo(() => peersQ.data ?? [], [peersQ.data]);
  const trustedPeers = useMemo(() => peers.filter((p) => p.trustStatus === 'trusted'), [peers]);

  const localServer = useMemo<ActiveServerDescriptor>(() => {
    const id = identityQ.data;
    if (!id) return DEFAULT_LOCAL;
    return {
      id: 'local',
      installationId: id.installationId,
      fingerprint: id.fingerprint,
      name: id.displayName,
      address: id.advertisedAddresses[0] ?? 'This installation',
      roleLabel: id.roleLabel,
      customRoleLabel: id.customRoleLabel,
      isRemote: false,
      online: true,
      status: 'online',
      compatible: true,
      supportsRemoteAdmin: true,
      protocolVersion: id.protocolVersion,
      accessLevel: 'full_admin',
      permissions: id.capabilities,
      lastSeenAt: null,
      latencyMs: null,
      lastError: null,
    };
  }, [identityQ.data]);

  const anyPeerMatch = useMemo(
    () => (rawActiveId === 'local' ? undefined : peers.find((p) => p.id === rawActiveId)),
    [rawActiveId, peers],
  );
  const activePeer = useMemo(
    () => (rawActiveId === 'local' ? undefined : trustedPeers.find((p) => p.id === rawActiveId)),
    [rawActiveId, trustedPeers],
  );

  // Never silently revert to the local server if peers haven't loaded, failed to load, or the selected peer disappeared.
  const activeId = rawActiveId;

  const activeServer = useMemo<ActiveServerDescriptor>(() => {
    if (activeId === 'local') return localServer;
    if (!activePeer) {
      return {
        ...DEFAULT_LOCAL,
        id: activeId,
        installationId: anyPeerMatch?.peerInstallationId ?? activeId,
        fingerprint: anyPeerMatch?.fingerprint ?? null,
        name: anyPeerMatch?.displayName ?? 'Remote server',
        address: anyPeerMatch?.primaryAddress ?? 'Unavailable',
        roleLabel: anyPeerMatch?.roleLabel ?? null,
        customRoleLabel: anyPeerMatch?.customRoleLabel ?? null,
        isRemote: true,
        online: false,
        supportsRemoteAdmin: anyPeerMatch ? anyPeerMatch.supportsRemoteAdmin : false,
        accessLevel: anyPeerMatch?.outboundAccessLevel ?? 'read_only',
        permissions: [],
        status: peersQ.isLoading ? 'reconnecting' : peersQ.isError ? 'error' : 'offline',
        lastError: peersQ.isError
          ? 'Could not verify connected server list'
          : anyPeerMatch?.trustStatus === 'revoked'
            ? 'Trust for this connected server has been revoked'
            : anyPeerMatch
              ? anyPeerMatch.lastError
              : peersQ.isFetched
                ? 'Selected connected server is unavailable or no longer permitted'
                : null,
      };
    }
    return {
      id: activePeer.id,
      installationId: activePeer.peerInstallationId,
      fingerprint: activePeer.fingerprint,
      name: activePeer.displayName,
      address: activePeer.primaryAddress,
      roleLabel: activePeer.roleLabel,
      customRoleLabel: activePeer.customRoleLabel,
      isRemote: true,
      online: activePeer.availabilityStatus === 'online',
      status: activePeer.availabilityStatus,
      compatible: activePeer.compatible,
      supportsRemoteAdmin: activePeer.supportsRemoteAdmin,
      protocolVersion: activePeer.protocolVersion,
      accessLevel: activePeer.outboundAccessLevel,
      permissions: activePeer.outboundPermissions,
      lastSeenAt: activePeer.lastSeenAt,
      latencyMs: activePeer.lastLatencyMs,
      lastError: activePeer.lastError,
    };
  }, [activeId, activePeer, anyPeerMatch, localServer, peersQ.isError, peersQ.isFetched, peersQ.isLoading]);

  useEffect(() => {
    if (!activeServer.isRemote) return;
    registerRemoteTargetDescriptor({
      id: activeServer.id,
      installationId: activeServer.installationId,
      name: activeServer.name,
      fingerprint: activeServer.fingerprint,
      roleLabel: activeServer.roleLabel,
      customRoleLabel: activeServer.customRoleLabel,
      supportsRemoteAdmin: activeServer.supportsRemoteAdmin,
    });
  }, [activeServer]);

  const hasScope = useCallback(
    (scope: ConnectScope) => {
      if (activeId === 'local') return true;
      if (!activePeer || !activeServer.online) return false;
      if (!activeServer.supportsRemoteAdmin && !scope.endsWith(':read')) return false;
      return activeServer.permissions.includes(scope);
    },
    [activeId, activePeer, activeServer.online, activeServer.permissions, activeServer.supportsRemoteAdmin],
  );

  const selectServer = useCallback(
    (nextId: string) => {
      const prevId = readSessionActiveId();
      if (prevId !== nextId && prevId !== 'local') {
        void qc.cancelQueries({ queryKey: ['remote', prevId] });
      }
      writeSessionActiveId(nextId);
      if (nextId !== 'local') {
        void qc.invalidateQueries({ queryKey: ['remote', nextId] });
      }
    },
    [qc],
  );

  const clearPeerCache = useCallback(
    (peerId: string) => {
      qc.removeQueries({ queryKey: ['remote', peerId] });
      if (readSessionActiveId() === peerId) {
        writeSessionActiveId('local');
      }
    },
    [qc],
  );

  const openAddServer = useCallback((prefill?: { address?: string; port?: number }) => {
    setAddModal({ open: true, address: prefill?.address, port: prefill?.port });
  }, []);

  const value = useMemo<ActiveServerContextValue>(
    () => ({
      activeId,
      isRemote: activeId !== 'local',
      canConnectRead,
      canConnectRequest,
      canConnectApprove,
      canConnectManage,
      canViewRemote,
      activeServer,
      localServer,
      peers,
      trustedPeers,
      hasScope,
      selectServer,
      clearPeerCache,
      openAddServer,
    }),
    [
      activeId,
      canConnectRead,
      canConnectRequest,
      canConnectApprove,
      canConnectManage,
      canViewRemote,
      activeServer,
      localServer,
      peers,
      trustedPeers,
      hasScope,
      selectServer,
      clearPeerCache,
      openAddServer,
    ],
  );

  return (
    <ActiveServerCtx.Provider value={value}>
      {children}
      {addModal.open && (
        <AddServerModal
          initialAddress={addModal.address}
          initialPort={addModal.port}
          onClose={() => setAddModal({ open: false })}
        />
      )}
    </ActiveServerCtx.Provider>
  );
}

export const useActiveServer = () => useContext(ActiveServerCtx);
