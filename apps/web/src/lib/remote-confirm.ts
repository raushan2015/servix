// Author: RAUSHAN KUMAR CHAUDHARY
import type { ConnectRoleLabel } from '@servix/types';

export interface RemoteTargetDescriptor {
  id: string;
  installationId: string;
  name: string;
  fingerprint: string | null;
  roleLabel: ConnectRoleLabel | null;
  customRoleLabel: string | null;
  supportsRemoteAdmin: boolean;
}

export interface RemoteConfirmRequest {
  serverId: string;
  serverName: string;
  installationId: string;
  fingerprint: string | null;
  roleLabel: ConnectRoleLabel | null;
  customRoleLabel: string | null;
  operationId: string;
  title: string;
  targetResource?: string;
  expectedDisconnect?: boolean;
}

type PendingConfirm = {
  request: RemoteConfirmRequest;
  resolve: () => void;
  reject: (err: Error) => void;
};

let confirmListener: ((pending: PendingConfirm) => void) | null = null;
const registeredTargets = new Map<string, RemoteTargetDescriptor>();

export function registerRemoteTargetDescriptor(target: RemoteTargetDescriptor): void {
  registeredTargets.set(target.id, target);
}

export function getRegisteredRemoteTarget(id: string): RemoteTargetDescriptor | undefined {
  return registeredTargets.get(id);
}

export function onRemoteConfirmRequest(fn: (pending: PendingConfirm) => void): () => void {
  confirmListener = fn;
  return () => {
    if (confirmListener === fn) confirmListener = null;
  };
}

export function requestRemoteConfirm(request: RemoteConfirmRequest): Promise<void> {
  return new Promise((resolve, reject) => {
    if (!confirmListener) {
      reject(new Error('Remote confirmation prompt is not mounted'));
      return;
    }
    confirmListener({ request, resolve, reject });
  });
}
