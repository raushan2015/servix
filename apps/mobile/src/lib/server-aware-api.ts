// Author: RAUSHAN KUMAR CHAUDHARY
import {
  matchRemoteOperation,
  type ConnectOperationDispatchResponse,
  type RemoteCapabilityName,
} from '@servix/types';
import { serverApi } from './api';
import { qs } from './query-keys';
import {
  getMobileRemoteTarget,
  requestMobileRemoteConfirm,
  type MobileRemoteTargetDescriptor,
} from './remote-confirm';
import { withStepUp } from './step-up';

export interface MobilePhase1RemoteCapabilityRef {
  capability: RemoteCapabilityName;
  window?: string;
  limit?: number;
}

export interface MobileServerAwareRequestInit extends RequestInit {
  remoteCapability?: MobilePhase1RemoteCapabilityRef;
  remoteActionLabel?: string;
  targetResource?: string;
  operationUuid?: string;
  targetServer?: MobileRemoteTargetDescriptor;
  skipRemoteConfirm?: boolean;
  requiresStepUp?: boolean;
}

export function scopedServerId(serverId: string, activePeerId: string | null): string {
  return activePeerId ? `${serverId}::peer:${activePeerId}` : serverId;
}

function createOperationUuid(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function parseJsonBody(raw: BodyInit | null | undefined): Record<string, unknown> | undefined {
  if (raw == null) return undefined;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return undefined;
    const parsed: unknown = JSON.parse(trimmed);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : { value: parsed };
  }
  return undefined;
}

/**
 * Routes requests either to the connected Servix server (`activePeerId === null`)
 * or through Servix Connect's Phase 2 allowlisted remote operation dispatcher (`activePeerId !== null`),
 * with Phase 1 read-only fallback for v1.0 peers.
 * Never falls back to local data when a remote peer is selected.
 */
export async function peerAwareServerApi<T>(
  serverId: string,
  activePeerId: string | null,
  localPath: string,
  remoteOrInit?: MobilePhase1RemoteCapabilityRef | MobileServerAwareRequestInit,
): Promise<T> {
  const isPhase1Ref = Boolean(remoteOrInit && 'capability' in remoteOrInit);
  const init: MobileServerAwareRequestInit | undefined = isPhase1Ref
    ? undefined
    : (remoteOrInit as MobileServerAwareRequestInit | undefined);
  const phase1Ref: MobilePhase1RemoteCapabilityRef | undefined = isPhase1Ref
    ? (remoteOrInit as MobilePhase1RemoteCapabilityRef)
    : init?.remoteCapability;

  if (!activePeerId) {
    return init?.requiresStepUp
      ? withStepUp(serverId, () => serverApi<T>(serverId, localPath, init))
      : serverApi<T>(serverId, localPath, init);
  }

  const method = (init?.method ?? 'GET').toUpperCase();
  const target = init?.targetServer ?? getMobileRemoteTarget(scopedServerId(serverId, activePeerId));

  if (phase1Ref && target && !target.supportsRemoteAdmin && method === 'GET') {
    const query = qs({
      capability: phase1Ref.capability,
      window: phase1Ref.window,
      limit: phase1Ref.limit,
    });
    return serverApi<T>(serverId, `/connect/peers/${encodeURIComponent(activePeerId)}/remote${query}`);
  }

  const matched = matchRemoteOperation(method, localPath);
  if (!matched) {
    if (phase1Ref && method === 'GET') {
      const query = qs({
        capability: phase1Ref.capability,
        window: phase1Ref.window,
        limit: phase1Ref.limit,
      });
      return serverApi<T>(serverId, `/connect/peers/${encodeURIComponent(activePeerId)}/remote${query}`);
    }
    return Promise.reject(new Error('This capability is not available for remote servers'));
  }

  const { spec, params, query } = matched;
  if (spec.streaming !== 'none') {
    return Promise.reject(new Error('Streaming operations require a peer stream channel'));
  }

  const targetResource = init?.targetResource ?? localPath.split('?')[0];

  const requiresConfirmation = spec.destructive || spec.expectedDisconnect;
  if (requiresConfirmation && !init?.skipRemoteConfirm) {
    if (!target) {
      return Promise.reject(new Error('Remote server identity could not be verified before destructive action'));
    }
    await requestMobileRemoteConfirm({
      serverId: activePeerId,
      serverName: target.name,
      installationId: target.installationId,
      fingerprint: target.fingerprint,
      roleLabel: target.roleLabel,
      customRoleLabel: target.customRoleLabel,
      operationId: spec.operationId,
      title: init?.remoteActionLabel ?? `${spec.method} ${spec.path}`,
      targetResource,
      expectedDisconnect: spec.expectedDisconnect,
    });
  }

  const operationUuid = init?.operationUuid ?? createOperationUuid();
  const parsedBody = parseJsonBody(init?.body);
  const payload = {
    operationUuid,
    ...(Object.keys(params).length > 0 ? { params } : {}),
    ...(Object.keys(query).length > 0 ? { query } : {}),
    ...(parsedBody ? { body: parsedBody } : {}),
    ...(targetResource ? { targetResource } : {}),
    ...(requiresConfirmation && target
      ? {
          confirmation: {
            installationId: target.installationId,
            displayName: target.name,
            targetResource,
          },
        }
      : {}),
  };

  const dispatchPath = `/connect/peers/${encodeURIComponent(activePeerId)}/operations/${encodeURIComponent(spec.operationId)}`;
  const res = await withStepUp(serverId, () =>
    serverApi<ConnectOperationDispatchResponse>(serverId, dispatchPath, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  );

  return res.data as unknown as T;
}
