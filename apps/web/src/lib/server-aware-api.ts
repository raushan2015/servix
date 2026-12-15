// Author: RAUSHAN KUMAR CHAUDHARY
import {
  matchRemoteOperation,
  type ConnectOperationDispatchResponse,
  type RemoteCapabilityName,
} from '@servix/types';
import { api } from './api';
import { qs } from './query-keys';
import {
  getRegisteredRemoteTarget,
  requestRemoteConfirm,
  type RemoteTargetDescriptor,
} from './remote-confirm';
import { withStepUp } from './step-up';

export interface Phase1RemoteCapabilityRef {
  capability: RemoteCapabilityName;
  window?: string;
  limit?: number;
}

export interface ServerAwareRequestInit extends RequestInit {
  /** Fallback Phase 1 v1.0 peer capability for legacy read-only peers */
  remoteCapability?: Phase1RemoteCapabilityRef;
  /** Human-readable action description shown on target confirmation prompt */
  remoteActionLabel?: string;
  targetResource?: string;
  /** Stable operation UUID for safe idempotent retries */
  operationUuid?: string;
  /** Optional explicit descriptor overriding registered target metadata */
  targetServer?: RemoteTargetDescriptor;
  /** Skip confirmation dialog only if caller already ran a target-bound confirmation */
  skipRemoteConfirm?: boolean;
  /** Wrap local call in password step-up (remote calls always respect backend stepUp) */
  requiresStepUp?: boolean;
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
 * Server-aware request router (frontend Web).
 * - 'local' executes directly against `localPath` with zero overhead.
 * - Any remote peer ID dispatches either via Phase 2 `POST /connect/peers/:id/operations/:operationId`
 *   (strictly allowlisted via `REMOTE_OPERATIONS`, with step-up + target-bound destructive confirmation)
 *   or via Phase 1 `/connect/peers/:id/remote` when targeting a v1.0 read-only peer.
 * Never falls back to local execution when a remote request fails or is unsupported.
 */
export async function serverAwareApi<T>(
  activeServerId: string,
  localPath: string,
  remoteOrInit?: Phase1RemoteCapabilityRef | ServerAwareRequestInit,
): Promise<T> {
  const isPhase1Ref = Boolean(remoteOrInit && 'capability' in remoteOrInit);
  const init: ServerAwareRequestInit | undefined = isPhase1Ref
    ? undefined
    : (remoteOrInit as ServerAwareRequestInit | undefined);
  const phase1Ref: Phase1RemoteCapabilityRef | undefined = isPhase1Ref
    ? (remoteOrInit as Phase1RemoteCapabilityRef)
    : init?.remoteCapability;

  if (activeServerId === 'local') {
    return init?.requiresStepUp ? withStepUp(() => api<T>(localPath, init)) : api<T>(localPath, init);
  }

  const method = (init?.method ?? 'GET').toUpperCase();
  const target = init?.targetServer ?? getRegisteredRemoteTarget(activeServerId);

  // Legacy v1.0 peer fallback only for Phase 1 read capabilities
  if (phase1Ref && target && !target.supportsRemoteAdmin && method === 'GET') {
    const query = qs({
      capability: phase1Ref.capability,
      window: phase1Ref.window,
      limit: phase1Ref.limit,
    });
    return api<T>(`/connect/peers/${encodeURIComponent(activeServerId)}/remote${query}`);
  }

  const matched = matchRemoteOperation(method, localPath);
  if (!matched) {
    if (phase1Ref && method === 'GET') {
      const query = qs({
        capability: phase1Ref.capability,
        window: phase1Ref.window,
        limit: phase1Ref.limit,
      });
      return api<T>(`/connect/peers/${encodeURIComponent(activeServerId)}/remote${query}`);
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
    await requestRemoteConfirm({
      serverId: activeServerId,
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

  const dispatchPath = `/connect/peers/${encodeURIComponent(activeServerId)}/operations/${encodeURIComponent(spec.operationId)}`;
  const res = await withStepUp(() =>
    api<ConnectOperationDispatchResponse>(dispatchPath, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  );

  return res.data as unknown as T;
}
